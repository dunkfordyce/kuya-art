import { MeiliSearch } from 'meilisearch'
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
  MeiliSearchIndexSettings
} from '@kuya-art/types'

export class MeiliSearchBackend implements SearchBackendInterface {
  private client: MeiliSearch
  private backend: SearchBackend = 'meilisearch'

  constructor(config: {
    host: string
    apiKey: string
  }) {
    this.client = new MeiliSearch({
      host: config.host,
      apiKey: config.apiKey,
    })
  }

  async upsert(index: string, documents: SearchDocument[]): Promise<void> {
    try {
      await this.client.index(index).addDocuments(documents)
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
      // Convert chunks to documents for MeiliSearch
      const documents = chunks.map(chunk => ({
        id: chunk.id,
        documentId: chunk.documentId,
        content: chunk.content,
        ...chunk.metadata
      }))
      await this.client.index(index).addDocuments(documents)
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
      await this.client.index(index).deleteDocument(id)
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
      await this.client.index(index).deleteDocuments(ids)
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
      const searchParams = this.buildSearchParams(query)
      const response = await this.client.index(index).search(query.q || '', searchParams)

      return {
        hits: response.hits as T[],
        total: response.estimatedTotalHits || 0,
        page: query.pagination?.page || 1,
        limit: query.pagination?.limit || 20,
        pages: Math.ceil((response.estimatedTotalHits || 0) / (query.pagination?.limit || 20)),
        highlights: this.extractHighlights(response.hits),
        aggregations: response.facetDistribution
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

  async createIndex(index: string, settings?: MeiliSearchIndexSettings): Promise<void> {
    try {
      await this.client.createIndex(index)
      
      if (settings) {
        await this.client.index(index).updateSettings(settings)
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
      await this.client.deleteIndex(index)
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
      const health = await this.client.health()
      return health.status === 'available'
    } catch (error) {
      return false
    }
  }

  private buildSearchParams(query: SearchQuery): any {
    const params: any = {}

    // Pagination
    if (query.pagination) {
      params.offset = (query.pagination.page - 1) * query.pagination.limit
      params.limit = query.pagination.limit
    }

    // Filters
    if (query.filters) {
      params.filter = this.buildFilters(query.filters)
    }

    // ACL filtering
    if (query.aclFilter) {
      const aclFilters = this.buildAclFilters(query.aclFilter)
      if (aclFilters) {
        params.filter = params.filter ? `${params.filter} AND ${aclFilters}` : aclFilters
      }
    }

    // Sorting
    if (query.sort && query.sort.length > 0) {
      params.sort = query.sort.map(s => `${s.field}:${s.order}`)
    }

    // Field weights (MeiliSearch uses ranking rules)
    if (query.fieldWeights && query.fieldWeights.length > 0) {
      // Note: MeiliSearch doesn't support dynamic field weights in search
      // This would need to be configured at index level
      console.warn('Field weights are not supported in MeiliSearch search queries. Configure at index level.')
    }

    // Highlights
    if (query.highlights && query.highlights.length > 0) {
      params.attributesToHighlight = query.highlights.map(h => h.field)
      params.highlightPreTag = query.highlights[0]?.preTags || '<em>'
      params.highlightPostTag = query.highlights[0]?.postTags || '</em>'
    }

    return params
  }

  private buildFilters(filters: SearchFilters): string {
    const filterParts: string[] = []

    for (const [key, value] of Object.entries(filters)) {
      if (value === null || value === undefined) continue

      if (Array.isArray(value)) {
        if (value.length > 0) {
          filterParts.push(`${key} IN [${value.map(v => `"${v}"`).join(', ')}]`)
        }
      } else if (typeof value === 'boolean') {
        filterParts.push(`${key} = ${value}`)
      } else if (typeof value === 'number') {
        filterParts.push(`${key} = ${value}`)
      } else {
        filterParts.push(`${key} = "${value}"`)
      }
    }

    return filterParts.join(' AND ')
  }

  private buildAclFilters(aclFilter: NonNullable<SearchQuery['aclFilter']>): string | null {
    const aclParts: string[] = []

    if (aclFilter.userId) {
      aclParts.push(`owner_id = "${aclFilter.userId}"`)
    }

    if (aclFilter.visibility && aclFilter.visibility.length > 0) {
      aclParts.push(`visibility IN [${aclFilter.visibility.map(v => `"${v}"`).join(', ')}]`)
    }

    if (aclFilter.ownerIds && aclFilter.ownerIds.length > 0) {
      aclParts.push(`owner_id IN [${aclFilter.ownerIds.map(id => `"${id}"`).join(', ')}]`)
    }

    return aclParts.length > 0 ? aclParts.join(' OR ') : null
  }

  private extractHighlights(hits: any[]): Record<string, string[]> | undefined {
    const highlights: Record<string, string[]> = {}

    hits.forEach((hit, index) => {
      if (hit._formatted) {
        Object.entries(hit._formatted).forEach(([field, value]) => {
          if (typeof value === 'string' && value.includes('<em>')) {
            if (!highlights[field]) {
              highlights[field] = []
            }
            highlights[field][index] = value
          }
        })
      }
    })

    return Object.keys(highlights).length > 0 ? highlights : undefined
  }

  // Helper method to configure index settings with field weights
  async configureIndexWithFieldWeights(
    index: string, 
    fieldWeights: FieldWeight[]
  ): Promise<void> {
    try {
      // MeiliSearch uses ranking rules instead of field weights
      // Convert field weights to ranking rules
      const rankingRules = fieldWeights
        .sort((a, b) => b.weight - a.weight)
        .map(fw => `words:${fw.field}`)

      await this.client.index(index).updateRankingRules(rankingRules)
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
  async getIndexSettings(index: string): Promise<MeiliSearchIndexSettings> {
    try {
      const settings = await this.client.index(index).getSettings()
      return settings as MeiliSearchIndexSettings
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
