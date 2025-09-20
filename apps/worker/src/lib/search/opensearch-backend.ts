import { Client } from '@opensearch-project/opensearch'
import {
  SearchBackendInterface,
  SearchDocument,
  SearchChunk,
  SearchQuery,
  SearchResult,
  SearchBackend,
  SearchAdapterError,
  SearchIndexError,
  SearchQueryError,
  FieldWeight,
  SearchFilters,
  SearchPagination,
  SearchSort,
  SearchHighlight,
  OpenSearchIndexSettings
} from '@kuya-art/types'

export class OpenSearchBackend implements SearchBackendInterface {
  private client: Client
  private backend: SearchBackend = 'opensearch'

  constructor(config: {
    host: string
    username?: string
    password?: string
  }) {
    const clientConfig: any = {
      node: config.host,
    }

    if (config.username && config.password) {
      clientConfig.auth = {
        username: config.username,
        password: config.password,
      }
    }

    this.client = new Client(clientConfig)
  }

  async upsert(index: string, documents: SearchDocument[]): Promise<void> {
    try {
      const body = documents.flatMap(doc => [
        { index: { _index: index, _id: doc.id } },
        doc
      ])

      const response = await this.client.bulk({ body })
      
      if (response.body.errors) {
        const errorItems = response.body.items.filter((item: any) => item.index?.error)
        throw new Error(`Bulk upsert failed: ${JSON.stringify(errorItems)}`)
      }
    } catch (error) {
      throw new SearchIndexError(
        `Failed to upsert documents to index ${index}`,
        this.backend,
        index,
        error as Error
      )
    }
  }

  async upsertChunks(index: string, chunks: SearchChunk[]): Promise<void> {
    try {
      const documents = chunks.map(chunk => ({
        id: chunk.id,
        documentId: chunk.documentId,
        content: chunk.content,
        ...chunk.metadata
      }))
      
      await this.upsert(index, documents)
    } catch (error) {
      throw new SearchIndexError(
        `Failed to upsert chunks to index ${index}`,
        this.backend,
        index,
        error as Error
      )
    }
  }

  async delete(index: string, id: string): Promise<void> {
    try {
      await this.client.delete({
        index,
        id
      })
    } catch (error) {
      throw new SearchIndexError(
        `Failed to delete document ${id} from index ${index}`,
        this.backend,
        index,
        error as Error
      )
    }
  }

  async deleteMany(index: string, ids: string[]): Promise<void> {
    try {
      const body = ids.map(id => ({ delete: { _index: index, _id: id } }))
      
      const response = await this.client.bulk({ body })
      
      if (response.body.errors) {
        const errorItems = response.body.items.filter((item: any) => item.delete?.error)
        throw new Error(`Bulk delete failed: ${JSON.stringify(errorItems)}`)
      }
    } catch (error) {
      throw new SearchIndexError(
        `Failed to delete documents from index ${index}`,
        this.backend,
        index,
        error as Error
      )
    }
  }

  async query<T = SearchDocument>(index: string, query: SearchQuery): Promise<SearchResult<T>> {
    try {
      const searchBody = this.buildSearchBody(query)
      
      const response = await this.client.search({
        index,
        body: searchBody
      })

      const hits = response.body.hits.hits.map((hit: any) => ({
        ...hit._source,
        _id: hit._id,
        _score: hit._score
      }))

      const highlights = this.extractHighlights(response.body.hits.hits)

      return {
        hits: hits as T[],
        total: response.body.hits.total.value || response.body.hits.total,
        page: query.pagination?.page || 1,
        limit: query.pagination?.limit || 20,
        pages: Math.ceil((response.body.hits.total.value || response.body.hits.total) / (query.pagination?.limit || 20)),
        highlights,
        aggregations: response.body.aggregations
      }
    } catch (error) {
      throw new SearchQueryError(
        `Failed to query index ${index}`,
        this.backend,
        query,
        error as Error
      )
    }
  }

  async createIndex(index: string, settings?: OpenSearchIndexSettings): Promise<void> {
    try {
      const indexExists = await this.client.indices.exists({ index })
      
      if (!indexExists.body) {
        const body: any = {}
        
        if (settings) {
          if (settings.mappings) {
            body.mappings = settings.mappings
          }
          if (settings.settings) {
            body.settings = settings.settings
          }
        }

        await this.client.indices.create({
          index,
          body
        })
      }
    } catch (error) {
      throw new SearchIndexError(
        `Failed to create index ${index}`,
        this.backend,
        index,
        error as Error
      )
    }
  }

  async deleteIndex(index: string): Promise<void> {
    try {
      await this.client.indices.delete({ index })
    } catch (error) {
      throw new SearchIndexError(
        `Failed to delete index ${index}`,
        this.backend,
        index,
        error as Error
      )
    }
  }

  async healthCheck(): Promise<boolean> {
    try {
      const response = await this.client.cluster.health()
      return response.body.status === 'green' || response.body.status === 'yellow'
    } catch (error) {
      return false
    }
  }

  private buildSearchBody(query: SearchQuery): any {
    const body: any = {
      query: {
        bool: {
          must: [],
          filter: []
        }
      }
    }

    // Text search
    if (query.q) {
      body.query.bool.must.push({
        multi_match: {
          query: query.q,
          fields: this.getSearchFields(query.fieldWeights),
          type: 'best_fields',
          fuzziness: 'AUTO'
        }
      })
    } else {
      body.query.bool.must.push({ match_all: {} })
    }

    // Filters
    if (query.filters) {
      const filters = this.buildFilters(query.filters)
      body.query.bool.filter.push(...filters)
    }

    // ACL filtering
    if (query.aclFilter) {
      const aclFilters = this.buildAclFilters(query.aclFilter)
      if (aclFilters) {
        body.query.bool.filter.push(aclFilters)
      }
    }

    // Pagination
    if (query.pagination) {
      body.from = (query.pagination.page - 1) * query.pagination.limit
      body.size = query.pagination.limit
    }

    // Sorting
    if (query.sort && query.sort.length > 0) {
      body.sort = query.sort.map(s => ({
        [s.field]: { order: s.order }
      }))
    } else {
      body.sort = [{ _score: { order: 'desc' } }]
    }

    // Highlights
    if (query.highlights && query.highlights.length > 0) {
      body.highlight = this.buildHighlights(query.highlights)
    }

    return body
  }

  private getSearchFields(fieldWeights?: FieldWeight[]): string[] {
    if (!fieldWeights || fieldWeights.length === 0) {
      return ['*']
    }

    return fieldWeights.map(fw => {
      const weight = Math.max(1, Math.min(10, fw.weight))
      return `${fw.field}^${weight}`
    })
  }

  private buildFilters(filters: SearchFilters): any[] {
    const filterClauses: any[] = []

    for (const [key, value] of Object.entries(filters)) {
      if (value === null || value === undefined) continue

      if (Array.isArray(value)) {
        if (value.length > 0) {
          filterClauses.push({
            terms: { [key]: value }
          })
        }
      } else if (typeof value === 'boolean') {
        filterClauses.push({
          term: { [key]: value }
        })
      } else if (typeof value === 'number') {
        filterClauses.push({
          term: { [key]: value }
        })
      } else {
        filterClauses.push({
          term: { [key]: value }
        })
      }
    }

    return filterClauses
  }

  private buildAclFilters(aclFilter: NonNullable<SearchQuery['aclFilter']>): any | null {
    const aclClauses: any[] = []

    if (aclFilter.userId) {
      aclClauses.push({
        term: { owner_id: aclFilter.userId }
      })
    }

    if (aclFilter.visibility && aclFilter.visibility.length > 0) {
      aclClauses.push({
        terms: { visibility: aclFilter.visibility }
      })
    }

    if (aclFilter.ownerIds && aclFilter.ownerIds.length > 0) {
      aclClauses.push({
        terms: { owner_id: aclFilter.ownerIds }
      })
    }

    if (aclClauses.length === 0) {
      return null
    }

    if (aclClauses.length === 1) {
      return aclClauses[0]
    }

    return {
      bool: {
        should: aclClauses,
        minimum_should_match: 1
      }
    }
  }

  private buildHighlights(highlights: SearchHighlight[]): any {
    const highlightConfig: any = {
      fields: {}
    }

    highlights.forEach(highlight => {
      highlightConfig.fields[highlight.field] = {
        fragment_size: highlight.fragmentSize || 150,
        number_of_fragments: highlight.numberOfFragments || 3,
        pre_tags: [highlight.preTags || '<em>'],
        post_tags: [highlight.postTags || '</em>']
      }
    })

    return highlightConfig
  }

  private extractHighlights(hits: any[]): Record<string, string[]> | undefined {
    const highlights: Record<string, string[]> = {}

    hits.forEach((hit, index) => {
      if (hit.highlight) {
        Object.entries(hit.highlight).forEach(([field, fragments]) => {
          if (Array.isArray(fragments)) {
            if (!highlights[field]) {
              highlights[field] = []
            }
            highlights[field][index] = fragments.join(' ... ')
          }
        })
      }
    })

    return Object.keys(highlights).length > 0 ? highlights : undefined
  }

  // Helper method to configure index with field weights
  async configureIndexWithFieldWeights(
    index: string, 
    fieldWeights: FieldWeight[]
  ): Promise<void> {
    try {
      // OpenSearch uses field mappings and boost values
      const mappings: any = {
        properties: {}
      }

      fieldWeights.forEach(fw => {
        mappings.properties[fw.field] = {
          type: 'text',
          boost: fw.weight
        }
      })

      await this.client.indices.putMapping({
        index,
        body: mappings
      })
    } catch (error) {
      throw new SearchIndexError(
        `Failed to configure field weights for index ${index}`,
        this.backend,
        index,
        error as Error
      )
    }
  }

  // Helper method to get index settings
  async getIndexSettings(index: string): Promise<OpenSearchIndexSettings> {
    try {
      const response = await this.client.indices.get({
        index,
        include_defaults: true
      })

      const indexData = response.body[index]
      return {
        mappings: indexData.mappings,
        settings: indexData.settings
      }
    } catch (error) {
      throw new SearchIndexError(
        `Failed to get settings for index ${index}`,
        this.backend,
        index,
        error as Error
      )
    }
  }
}
