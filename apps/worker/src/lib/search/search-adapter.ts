import {
  SearchBackendInterface,
  SearchBackend,
  SearchAdapterConfig,
  SearchDocument,
  SearchChunk,
  SearchQuery,
  SearchResult,
  SearchAdapterError
} from '@kuya-art/types'
import { MeiliSearchBackend } from './meilisearch-backend'
import { OpenSearchBackend } from './opensearch-backend'

export class SearchAdapter implements SearchBackendInterface {
  private backend: SearchBackendInterface
  private config: SearchAdapterConfig
  private currentBackend: SearchBackend

  constructor(config: SearchAdapterConfig) {
    this.config = config
    this.currentBackend = config.backend
    this.backend = this.createBackend(config.backend)
  }

  async upsert(index: string, documents: SearchDocument[]): Promise<void> {
    return this.backend.upsert(index, documents)
  }

  async upsertChunks(index: string, chunks: SearchChunk[]): Promise<void> {
    return this.backend.upsertChunks(index, chunks)
  }

  async delete(index: string, id: string): Promise<void> {
    return this.backend.delete(index, id)
  }

  async deleteMany(index: string, ids: string[]): Promise<void> {
    return this.backend.deleteMany(index, ids)
  }

  async query<T = SearchDocument>(index: string, query: SearchQuery): Promise<SearchResult<T>> {
    return this.backend.query<T>(index, query)
  }

  async createIndex(index: string, settings?: any): Promise<void> {
    return this.backend.createIndex(index, settings)
  }

  async deleteIndex(index: string): Promise<void> {
    return this.backend.deleteIndex(index)
  }

  async healthCheck(): Promise<boolean> {
    return this.backend.healthCheck()
  }

  // Runtime backend switching
  switchBackend(backend: SearchBackend): void {
    if (backend === this.currentBackend) {
      return
    }

    this.currentBackend = backend
    this.backend = this.createBackend(backend)
  }

  getCurrentBackend(): SearchBackend {
    return this.currentBackend
  }

  getConfig(): SearchAdapterConfig {
    return this.config
  }

  // Enhanced query with field weights and highlights
  async queryWithWeights<T = SearchDocument>(
    index: string, 
    query: SearchQuery
  ): Promise<SearchResult<T>> {
    // Apply field weights based on index type
    const indexType = this.getIndexType(index)
    const fieldWeights = this.config.fieldWeights[indexType] || []
    
    if (fieldWeights.length > 0 && !query.fieldWeights) {
      query.fieldWeights = fieldWeights
    }

    // Apply highlights if enabled
    if (this.config.highlights.enabled && !query.highlights) {
      query.highlights = this.getDefaultHighlights(indexType)
    }

    return this.query<T>(index, query)
  }

  // Initialize all indexes with proper settings
  async initializeIndexes(): Promise<void> {
    const indexes = Object.values(this.config.meilisearch?.indexes || this.config.opensearch?.indexes || {})
    
    for (const index of indexes) {
      try {
        const settings = this.getIndexSettings(index)
        await this.createIndex(index, settings)
        console.log(`Initialized search index: ${index}`)
      } catch (error) {
        console.error(`Failed to initialize index ${index}:`, error)
        throw error
      }
    }
  }

  // Get index settings based on backend and index type
  private getIndexSettings(index: string): any {
    const indexType = this.getIndexType(index)
    
    if (this.currentBackend === 'meilisearch') {
      return this.getMeiliSearchSettings(indexType)
    } else {
      return this.getOpenSearchSettings(indexType)
    }
  }

  private getIndexType(index: string): keyof SearchAdapterConfig['fieldWeights'] {
    if (index.includes('object')) return 'objects'
    if (index.includes('media')) return 'media'
    if (index.includes('comment')) return 'comments'
    if (index.includes('tag')) return 'tags'
    return 'objects' // default
  }

  private getMeiliSearchSettings(indexType: keyof SearchAdapterConfig['fieldWeights']): any {
    const baseSettings = {
      searchableAttributes: ['*'],
      filterableAttributes: ['*'],
      sortableAttributes: ['created_at', 'updated_at', 'title', 'year'],
      displayedAttributes: ['*'],
      rankingRules: [
        'words',
        'typo',
        'proximity',
        'attribute',
        'sort',
        'exactness'
      ]
    }

    switch (indexType) {
      case 'objects':
        return {
          ...baseSettings,
          searchableAttributes: [
            'title',
            'summary',
            'text_content',
            'tags',
            'type_category',
            'location',
            'medium',
            'style'
          ],
          filterableAttributes: [
            'type_category',
            'visibility',
            'year',
            'location',
            'medium',
            'style',
            'owner_id',
            'created_at',
            'updated_at'
          ]
        }
      case 'media':
        return {
          ...baseSettings,
          searchableAttributes: [
            'text_content',
            'kind',
            'language',
            'object_title',
            'object_type'
          ],
          filterableAttributes: [
            'kind',
            'language',
            'object_id',
            'object_type',
            'created_at',
            'updated_at'
          ]
        }
      case 'comments':
        return {
          ...baseSettings,
          searchableAttributes: [
            'body',
            'author_name',
            'object_title'
          ],
          filterableAttributes: [
            'author_id',
            'object_id',
            'relation_id',
            'created_at',
            'updated_at'
          ]
        }
      case 'tags':
        return {
          ...baseSettings,
          searchableAttributes: [
            'name',
            'description'
          ],
          filterableAttributes: [
            'name',
            'color',
            'created_at',
            'updated_at'
          ]
        }
      default:
        return baseSettings
    }
  }

  private getOpenSearchSettings(indexType: keyof SearchAdapterConfig['fieldWeights']): any {
    const baseMappings = {
      properties: {
        id: { type: 'keyword' },
        type: { type: 'keyword' },
        created_at: { type: 'date' },
        updated_at: { type: 'date' }
      }
    }

    const baseSettings = {
      number_of_shards: 1,
      number_of_replicas: 0,
      analysis: {
        analyzer: {
          text_analyzer: {
            type: 'custom',
            tokenizer: 'standard',
            filter: ['lowercase', 'stop', 'snowball']
          }
        }
      }
    }

    switch (indexType) {
      case 'objects':
        return {
          mappings: {
            ...baseMappings,
            properties: {
              ...baseMappings.properties,
              title: { type: 'text', analyzer: 'text_analyzer' },
              summary: { type: 'text', analyzer: 'text_analyzer' },
              text_content: { type: 'text', analyzer: 'text_analyzer' },
              type_category: { type: 'keyword' },
              visibility: { type: 'keyword' },
              year: { type: 'integer' },
              location: { type: 'text', analyzer: 'text_analyzer' },
              medium: { type: 'text', analyzer: 'text_analyzer' },
              style: { type: 'text', analyzer: 'text_analyzer' },
              owner_id: { type: 'keyword' },
              tags: { type: 'keyword' }
            }
          },
          settings: baseSettings
        }
      case 'media':
        return {
          mappings: {
            ...baseMappings,
            properties: {
              ...baseMappings.properties,
              text_content: { type: 'text', analyzer: 'text_analyzer' },
              kind: { type: 'keyword' },
              language: { type: 'keyword' },
              object_title: { type: 'text', analyzer: 'text_analyzer' },
              object_type: { type: 'keyword' },
              object_id: { type: 'keyword' }
            }
          },
          settings: baseSettings
        }
      case 'comments':
        return {
          mappings: {
            ...baseMappings,
            properties: {
              ...baseMappings.properties,
              body: { type: 'text', analyzer: 'text_analyzer' },
              author_id: { type: 'keyword' },
              author_name: { type: 'text', analyzer: 'text_analyzer' },
              object_id: { type: 'keyword' },
              relation_id: { type: 'keyword' },
              object_title: { type: 'text', analyzer: 'text_analyzer' }
            }
          },
          settings: baseSettings
        }
      case 'tags':
        return {
          mappings: {
            ...baseMappings,
            properties: {
              ...baseMappings.properties,
              name: { type: 'text', analyzer: 'text_analyzer' },
              description: { type: 'text', analyzer: 'text_analyzer' },
              color: { type: 'keyword' }
            }
          },
          settings: baseSettings
        }
      default:
        return {
          mappings: baseMappings,
          settings: baseSettings
        }
    }
  }

  private getDefaultHighlights(indexType: keyof SearchAdapterConfig['fieldWeights']): any[] {
    const highlights = []

    switch (indexType) {
      case 'objects':
        highlights.push(
          { field: 'title' },
          { field: 'summary' },
          { field: 'text_content' }
        )
        break
      case 'media':
        highlights.push(
          { field: 'text_content' },
          { field: 'object_title' }
        )
        break
      case 'comments':
        highlights.push(
          { field: 'body' }
        )
        break
      case 'tags':
        highlights.push(
          { field: 'name' },
          { field: 'description' }
        )
        break
    }

    return highlights.map(h => ({
      ...h,
      fragmentSize: this.config.highlights.fragmentSize,
      numberOfFragments: this.config.highlights.numberOfFragments,
      preTags: this.config.highlights.preTags,
      postTags: this.config.highlights.postTags
    }))
  }

  private createBackend(backend: SearchBackend): SearchBackendInterface {
    switch (backend) {
      case 'meilisearch':
        if (!this.config.meilisearch) {
          throw new SearchAdapterError(
            'MeiliSearch configuration is required',
            'meilisearch',
            'init'
          )
        }
        return new MeiliSearchBackend({
          host: this.config.meilisearch.host,
          apiKey: this.config.meilisearch.apiKey
        })

      case 'opensearch':
        if (!this.config.opensearch) {
          throw new SearchAdapterError(
            'OpenSearch configuration is required',
            'opensearch',
            'init'
          )
        }
        return new OpenSearchBackend({
          host: this.config.opensearch.host,
          username: this.config.opensearch.username,
          password: this.config.opensearch.password
        })

      default:
        throw new SearchAdapterError(
          `Unsupported search backend: ${backend}`,
          backend as SearchBackend,
          'init'
        )
    }
  }
}

// Factory function to create search adapter from environment variables
export function createSearchAdapter(): SearchAdapter {
  const backend = (process.env.SEARCH_BACKEND as SearchBackend) || 'meilisearch'
  
  const config: SearchAdapterConfig = {
    backend,
    meilisearch: backend === 'meilisearch' ? {
      host: process.env.MEILISEARCH_URL || 'http://localhost:7700',
      apiKey: process.env.MEILISEARCH_KEY || 'masterKey',
      indexes: {
        objects: process.env.MEILISEARCH_OBJECTS_INDEX || 'objects',
        media: process.env.MEILISEARCH_MEDIA_INDEX || 'media',
        comments: process.env.MEILISEARCH_COMMENTS_INDEX || 'comments',
        tags: process.env.MEILISEARCH_TAGS_INDEX || 'tags'
      }
    } : undefined,
    opensearch: backend === 'opensearch' ? {
      host: process.env.OPENSEARCH_URL || 'http://localhost:9200',
      username: process.env.OPENSEARCH_USERNAME,
      password: process.env.OPENSEARCH_PASSWORD,
      indexes: {
        objects: process.env.OPENSEARCH_OBJECTS_INDEX || 'objects',
        media: process.env.OPENSEARCH_MEDIA_INDEX || 'media',
        comments: process.env.OPENSEARCH_COMMENTS_INDEX || 'comments',
        tags: process.env.OPENSEARCH_TAGS_INDEX || 'tags'
      }
    } : undefined,
    fieldWeights: {
      objects: [
        { field: 'title', weight: 10 },
        { field: 'summary', weight: 8 },
        { field: 'text_content', weight: 6 },
        { field: 'tags', weight: 5 },
        { field: 'location', weight: 3 },
        { field: 'medium', weight: 3 },
        { field: 'style', weight: 3 }
      ],
      media: [
        { field: 'text_content', weight: 10 },
        { field: 'object_title', weight: 8 },
        { field: 'kind', weight: 5 }
      ],
      comments: [
        { field: 'body', weight: 10 },
        { field: 'author_name', weight: 3 }
      ],
      tags: [
        { field: 'name', weight: 10 },
        { field: 'description', weight: 5 }
      ]
    },
    highlights: {
      enabled: true,
      fragmentSize: 150,
      numberOfFragments: 3,
      preTags: '<em>',
      postTags: '</em>'
    }
  }

  return new SearchAdapter(config)
}
