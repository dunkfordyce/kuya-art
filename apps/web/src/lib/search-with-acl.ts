import { SearchQuery, SearchResult, SearchDocument } from '@kuya-art/types'
import { UserWithRoles } from './middleware'
import { createACLFilter, addACLMetadata, filterResultsByACL } from './acl-utils'

/**
 * Example of how to use search with ACL filtering
 * This would typically be used in your search service or API routes
 */

export interface SearchWithACLOptions {
  user: UserWithRoles | null
  query: string
  filters?: Record<string, any>
  pagination?: {
    page: number
    limit: number
  }
  sort?: Array<{ field: string; order: 'asc' | 'desc' }>
}

export async function searchWithACL(
  searchBackend: any, // Your search backend implementation
  index: string,
  options: SearchWithACLOptions
): Promise<SearchResult<SearchDocument & { _acl: any }>> {
  const { user, query, filters = {}, pagination, sort } = options

  // Create ACL filter based on user permissions
  const aclFilter = createACLFilter(user)

  // Build search query with ACL filtering
  const searchQuery: SearchQuery = {
    q: query,
    filters: {
      ...filters,
      // Add ACL-specific filters
      ...(aclFilter?.visibility && { visibility: aclFilter.visibility }),
      ...(aclFilter?.allowedUserIds && { allowed_user_ids: aclFilter.allowedUserIds }),
      ...(aclFilter?.ownerIds && { owner_id: aclFilter.ownerIds })
    },
    pagination: pagination ? {
      page: pagination.page,
      limit: pagination.limit
    } : undefined,
    sort,
    aclFilter
  }

  // Execute search
  const results = await searchBackend.query<SearchDocument>(index, searchQuery)

  // Filter results based on ACL (additional client-side filtering)
  const filteredHits = filterResultsByACL(results.hits, user)

  // Add ACL metadata to each result
  const hitsWithACL = addACLMetadata(filteredHits, user)

  return {
    ...results,
    hits: hitsWithACL,
    total: filteredHits.length
  }
}

/**
 * Example usage in an API route
 */
export async function exampleSearchAPI(
  searchBackend: any,
  user: UserWithRoles | null,
  request: Request
) {
  const { searchParams } = new URL(request.url)
  const query = searchParams.get('q') || ''
  const page = parseInt(searchParams.get('page') || '1')
  const limit = parseInt(searchParams.get('limit') || '20')

  try {
    const results = await searchWithACL(searchBackend, 'objects', {
      user,
      query,
      pagination: { page, limit },
      filters: {
        type: 'artwork' // Example filter
      },
      sort: [{ field: 'createdAt', order: 'desc' }]
    })

    return Response.json(results)
  } catch (error) {
    console.error('Search error:', error)
    return Response.json(
      { error: 'Search failed' },
      { status: 500 }
    )
  }
}

/**
 * Helper function to transform database objects for search indexing
 * This ensures ACL fields are properly included in search documents
 */
export function transformObjectForSearch(object: any): SearchDocument {
  return {
    id: object.id,
    type: 'object',
    title: object.title,
    summary: object.summary,
    type: object.type,
    slug: object.slug,
    year: object.year,
    location: object.location,
    medium: object.medium,
    style: object.style,
    createdAt: object.createdAt,
    updatedAt: object.updatedAt,
    // ACL fields
    visibility: object.visibility,
    allowed_user_ids: object.allowedUserIds || [],
    allowed_group_ids: object.allowedGroupIds || [],
    owner_id: object.ownerId,
    // Include any custom fields
    ...object.customFields
  }
}
