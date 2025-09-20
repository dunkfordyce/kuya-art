'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/trpc'
import { Search, Filter, Grid, List, Map } from 'lucide-react'
import { cn } from '@/lib/utils'

export default function SearchPage() {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedType, setSelectedType] = useState<string>('')
  const [selectedVisibility, setSelectedVisibility] = useState<string>('')
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'graph'>('grid')
  const [page, setPage] = useState(1)
  const [sortBy, setSortBy] = useState<'createdAt' | 'updatedAt' | 'title' | 'year'>('createdAt')
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc')

  // Search objects
  const { data: searchResults, isLoading } = api.search.objects.useQuery({
    q: searchQuery,
    type: selectedType || undefined,
    visibility: selectedVisibility as any || undefined,
    sortBy,
    sortOrder,
    page,
    limit: 20,
  })

  // Get unique types for filter
  const { data: allObjects } = api.objects.getAll.useQuery({
    page: 1,
    limit: 1000,
  })

  const objectTypes = useMemo(() => {
    if (!allObjects?.objects) return []
    const types = new Set(allObjects.objects.map(obj => obj.type))
    return Array.from(types).sort()
  }, [allObjects])

  const handleObjectClick = (objectId: string) => {
    router.push(`/objects/${objectId}`)
  }

  const handleObjectDoubleClick = (objectId: string) => {
    router.push(`/objects/${objectId}/edit`)
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-4">Search Objects</h1>
        
        {/* Search Bar */}
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
          <input
            type="text"
            placeholder="Search objects, titles, descriptions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {/* Filters */}
        <div className="flex flex-wrap gap-4 mb-6">
          <div className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-gray-500" />
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">All Types</option>
              {objectTypes.map(type => (
                <option key={type} value={type}>
                  {type.charAt(0).toUpperCase() + type.slice(1)}
                </option>
              ))}
            </select>
          </div>

          <select
            value={selectedVisibility}
            onChange={(e) => setSelectedVisibility(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">All Visibility</option>
            <option value="PUBLIC">Public</option>
            <option value="UNLISTED">Unlisted</option>
            <option value="PRIVATE">Private</option>
          </select>

          <select
            value={`${sortBy}-${sortOrder}`}
            onChange={(e) => {
              const [newSortBy, newSortOrder] = e.target.value.split('-')
              setSortBy(newSortBy as any)
              setSortOrder(newSortOrder as any)
            }}
            className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="createdAt-desc">Newest First</option>
            <option value="createdAt-asc">Oldest First</option>
            <option value="updatedAt-desc">Recently Updated</option>
            <option value="title-asc">Title A-Z</option>
            <option value="title-desc">Title Z-A</option>
            <option value="year-desc">Year (Newest)</option>
            <option value="year-asc">Year (Oldest)</option>
          </select>
        </div>

        {/* View Mode Toggle */}
        <div className="flex items-center gap-2 mb-6">
          <span className="text-sm text-gray-600">View:</span>
          <div className="flex border border-gray-300 rounded-md">
            <button
              onClick={() => setViewMode('grid')}
              className={cn(
                "px-3 py-2 text-sm flex items-center gap-1",
                viewMode === 'grid' 
                  ? "bg-blue-500 text-white" 
                  : "bg-white text-gray-700 hover:bg-gray-50"
              )}
            >
              <Grid className="h-4 w-4" />
              Grid
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={cn(
                "px-3 py-2 text-sm flex items-center gap-1 border-l border-gray-300",
                viewMode === 'list' 
                  ? "bg-blue-500 text-white" 
                  : "bg-white text-gray-700 hover:bg-gray-50"
              )}
            >
              <List className="h-4 w-4" />
              List
            </button>
            <button
              onClick={() => setViewMode('graph')}
              className={cn(
                "px-3 py-2 text-sm flex items-center gap-1 border-l border-gray-300",
                viewMode === 'graph' 
                  ? "bg-blue-500 text-white" 
                  : "bg-white text-gray-700 hover:bg-gray-50"
              )}
            >
              <Map className="h-4 w-4" />
              Graph
            </button>
          </div>
        </div>
      </div>

      {/* Results */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-2 text-gray-600">Searching...</span>
        </div>
      ) : (
        <>
          {searchResults?.results && searchResults.results.length > 0 ? (
            <>
              <div className="mb-4 text-sm text-gray-600">
                Found {searchResults.pagination.total} objects
                {searchQuery && ` for "${searchQuery}"`}
              </div>

              {viewMode === 'grid' && (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                  {searchResults.results.map((object) => (
                    <div
                      key={object.id}
                      onClick={() => handleObjectClick(object.id)}
                      onDoubleClick={() => handleObjectDoubleClick(object.id)}
                      className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer"
                    >
                      {object.mediaAssets && object.mediaAssets.length > 0 && (
                        <div className="aspect-square bg-gray-100 rounded-md mb-3 overflow-hidden">
                          <img
                            src={object.mediaAssets[0].storageKey}
                            alt={object.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <h3 className="font-semibold text-lg mb-1 truncate">{object.title}</h3>
                      <p className="text-sm text-gray-600 mb-2">{object.type}</p>
                      {object.summary && (
                        <p className="text-sm text-gray-500 line-clamp-2">{object.summary}</p>
                      )}
                      <div className="flex items-center justify-between mt-3 text-xs text-gray-400">
                        <span>{object.owner.name || object.owner.email}</span>
                        <span>{new Date(object.createdAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {viewMode === 'list' && (
                <div className="space-y-4">
                  {searchResults.results.map((object) => (
                    <div
                      key={object.id}
                      onClick={() => handleObjectClick(object.id)}
                      onDoubleClick={() => handleObjectDoubleClick(object.id)}
                      className="bg-white border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow cursor-pointer flex items-center gap-4"
                    >
                      {object.mediaAssets && object.mediaAssets.length > 0 && (
                        <div className="w-16 h-16 bg-gray-100 rounded-md overflow-hidden flex-shrink-0">
                          <img
                            src={object.mediaAssets[0].storageKey}
                            alt={object.title}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-lg mb-1">{object.title}</h3>
                        <p className="text-sm text-gray-600 mb-1">{object.type}</p>
                        {object.summary && (
                          <p className="text-sm text-gray-500 line-clamp-1">{object.summary}</p>
                        )}
                      </div>
                      <div className="text-right text-sm text-gray-400">
                        <div>{object.owner.name || object.owner.email}</div>
                        <div>{new Date(object.createdAt).toLocaleDateString()}</div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {viewMode === 'graph' && (
                <div className="bg-white border border-gray-200 rounded-lg p-4">
                  <div className="text-sm text-gray-600 mb-4">
                    Graph view showing relationships between objects
                  </div>
                  {/* Graph view would be implemented here */}
                  <div className="h-96 bg-gray-50 rounded-md flex items-center justify-center text-gray-500">
                    Graph visualization coming soon
                  </div>
                </div>
              )}

              {/* Pagination */}
              {searchResults.pagination.pages > 1 && (
                <div className="flex items-center justify-center gap-2 mt-8">
                  <button
                    onClick={() => setPage(Math.max(1, page - 1))}
                    disabled={page === 1}
                    className="px-3 py-2 border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                  >
                    Previous
                  </button>
                  <span className="px-3 py-2 text-sm text-gray-600">
                    Page {page} of {searchResults.pagination.pages}
                  </span>
                  <button
                    onClick={() => setPage(Math.min(searchResults.pagination.pages, page + 1))}
                    disabled={page === searchResults.pagination.pages}
                    className="px-3 py-2 border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="text-center py-12">
              <div className="text-gray-400 mb-4">
                <Search className="h-12 w-12 mx-auto" />
              </div>
              <h3 className="text-lg font-semibold text-gray-600 mb-2">No objects found</h3>
              <p className="text-gray-500">
                {searchQuery 
                  ? `No objects match your search for "${searchQuery}"`
                  : "Try adjusting your search criteria or create a new object"
                }
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
