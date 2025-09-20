import { z } from 'zod'

// ============================================================================
// SEARCH ADAPTER TYPES
// ============================================================================

export type SearchBackend = 'meilisearch' | 'opensearch'

export interface SearchDocument {
  id: string
  type: 'object' | 'media' | 'comment' | 'tag'
  // ACL fields for object-level permissions
  visibility?: 'PRIVATE' | 'UNLISTED' | 'PUBLIC'
  allowed_user_ids?: string[]
  allowed_group_ids?: string[]
  owner_id?: string
  [key: string]: any
}

export interface SearchChunk {
  id: string
  documentId: string
  content: string
  metadata?: Record<string, any>
}

export interface FieldWeight {
  field: string
  weight: number
}

export interface SearchFilters {
  [key: string]: string | string[] | number | boolean | null
}

export interface SearchPagination {
  page: number
  limit: number
  offset?: number
}

export interface SearchSort {
  field: string
  order: 'asc' | 'desc'
}

export interface SearchHighlight {
  field: string
  fragmentSize?: number
  numberOfFragments?: number
  preTags?: string
  postTags?: string
}

export interface SearchQuery {
  q?: string
  filters?: SearchFilters
  pagination?: SearchPagination
  sort?: SearchSort[]
  fieldWeights?: FieldWeight[]
  highlights?: SearchHighlight[]
  aclFilter?: {
    userId?: string
    userRoles?: string[]
    visibility?: string[]
    ownerIds?: string[]
    allowedUserIds?: string[]
    allowedGroupIds?: string[]
  }
}

export interface SearchResult<T = SearchDocument> {
  hits: T[]
  total: number
  page: number
  limit: number
  pages: number
  highlights?: Record<string, string[]>
  aggregations?: Record<string, any>
}

export interface SearchBackendInterface {
  upsert(index: string, documents: SearchDocument[]): Promise<void>
  upsertChunks(index: string, chunks: SearchChunk[]): Promise<void>
  delete(index: string, id: string): Promise<void>
  deleteMany(index: string, ids: string[]): Promise<void>
  query<T = SearchDocument>(index: string, query: SearchQuery): Promise<SearchResult<T>>
  createIndex(index: string, settings?: any): Promise<void>
  deleteIndex(index: string): Promise<void>
  healthCheck(): Promise<boolean>
}

// ============================================================================
// SEARCH ADAPTER CONFIGURATION
// ============================================================================

export interface SearchAdapterConfig {
  backend: SearchBackend
  meilisearch?: {
    host: string
    apiKey: string
    indexes: {
      objects: string
      media: string
      comments: string
      tags: string
    }
  }
  opensearch?: {
    host: string
    username?: string
    password?: string
    indexes: {
      objects: string
      media: string
      comments: string
      tags: string
    }
  }
  fieldWeights: {
    objects: FieldWeight[]
    media: FieldWeight[]
    comments: FieldWeight[]
    tags: FieldWeight[]
  }
  highlights: {
    enabled: boolean
    fragmentSize: number
    numberOfFragments: number
    preTags: string
    postTags: string
  }
}

// ============================================================================
// SEARCH SCHEMAS
// ============================================================================

export const FieldWeightSchema = z.object({
  field: z.string(),
  weight: z.number().min(0).max(10)
})

export const SearchFiltersSchema = z.record(z.union([
  z.string(),
  z.array(z.string()),
  z.number(),
  z.boolean(),
  z.null()
]))

export const SearchPaginationSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
  offset: z.number().int().min(0).optional()
})

export const SearchSortSchema = z.object({
  field: z.string(),
  order: z.enum(['asc', 'desc'])
})

export const SearchHighlightSchema = z.object({
  field: z.string(),
  fragmentSize: z.number().int().min(1).max(1000).optional(),
  numberOfFragments: z.number().int().min(1).max(10).optional(),
  preTags: z.string().optional(),
  postTags: z.string().optional()
})

export const SearchQuerySchema = z.object({
  q: z.string().optional(),
  filters: SearchFiltersSchema.optional(),
  pagination: SearchPaginationSchema.optional(),
  sort: z.array(SearchSortSchema).optional(),
  fieldWeights: z.array(FieldWeightSchema).optional(),
  highlights: z.array(SearchHighlightSchema).optional(),
  aclFilter: z.object({
    userId: z.string().optional(),
    userRoles: z.array(z.string()).optional(),
    visibility: z.array(z.string()).optional(),
    ownerIds: z.array(z.string()).optional(),
    allowedUserIds: z.array(z.string()).optional(),
    allowedGroupIds: z.array(z.string()).optional()
  }).optional()
})

export const SearchResultSchema = z.object({
  hits: z.array(z.any()),
  total: z.number().int().min(0),
  page: z.number().int().min(1),
  limit: z.number().int().min(1),
  pages: z.number().int().min(0),
  highlights: z.record(z.array(z.string())).optional(),
  aggregations: z.record(z.any()).optional()
})

// ============================================================================
// SEARCH INDEX SETTINGS
// ============================================================================

export interface MeiliSearchIndexSettings {
  searchableAttributes: string[]
  filterableAttributes: string[]
  sortableAttributes: string[]
  displayedAttributes: string[]
  rankingRules?: string[]
  stopWords?: string[]
  synonyms?: Record<string, string[]>
  typoTolerance?: {
    enabled: boolean
    minWordSizeForTypos?: {
      oneTypo: number
      twoTypos: number
    }
    disableOnWords?: string[]
    disableOnAttributes?: string[]
  }
}

export interface OpenSearchIndexSettings {
  mappings: {
    properties: Record<string, any>
  }
  settings: {
    number_of_shards: number
    number_of_replicas: number
    analysis?: {
      analyzer?: Record<string, any>
      filter?: Record<string, any>
      tokenizer?: Record<string, any>
    }
  }
}

// ============================================================================
// SEARCH ADAPTER ERRORS
// ============================================================================

export class SearchAdapterError extends Error {
  constructor(
    message: string,
    public backend: SearchBackend,
    public operation: string,
    public originalError?: Error
  ) {
    super(message)
    this.name = 'SearchAdapterError'
  }
}

export class SearchIndexError extends SearchAdapterError {
  constructor(
    message: string,
    backend: SearchBackend,
    public index: string,
    originalError?: Error
  ) {
    super(message, backend, 'index', originalError)
    this.name = 'SearchIndexError'
  }
}

export class SearchQueryError extends SearchAdapterError {
  constructor(
    message: string,
    backend: SearchBackend,
    public query: SearchQuery,
    originalError?: Error
  ) {
    super(message, backend, 'query', originalError)
    this.name = 'SearchQueryError'
  }
}
