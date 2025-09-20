'use client'

import { useState, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { api } from '@/lib/trpc'
import { 
  Search, 
  Link as LinkIcon, 
  Plus, 
  Minus, 
  Check, 
  X, 
  ArrowRight,
  Filter,
  Grid,
  List
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface SelectedObject {
  id: string
  title: string
  type: string
  slug: string
}

interface RelationToCreate {
  fromId: string
  toId: string
  type: string
}

export default function BulkLinkPage() {
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedObjects, setSelectedObjects] = useState<SelectedObject[]>([])
  const [relationType, setRelationType] = useState('related_to')
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [isCreating, setIsCreating] = useState(false)

  // Search objects
  const { data: searchResults, isLoading } = api.search.objects.useQuery({
    q: searchQuery,
    page: 1,
    limit: 50,
  })

  // Create relations mutation
  const createRelationsMutation = api.relations.createBulk.useMutation({
    onSuccess: () => {
      router.push('/search')
    },
    onError: (error) => {
      console.error('Failed to create relations:', error)
    }
  })

  const relationTypes = [
    { value: 'related_to', label: 'Related To' },
    { value: 'part_of', label: 'Part Of' },
    { value: 'inspired_by', label: 'Inspired By' },
    { value: 'contains', label: 'Contains' },
    { value: 'references', label: 'References' },
    { value: 'collaborates_with', label: 'Collaborates With' },
  ]

  const handleObjectSelect = (object: SelectedObject) => {
    setSelectedObjects(prev => {
      const exists = prev.find(obj => obj.id === object.id)
      if (exists) {
        return prev.filter(obj => obj.id !== object.id)
      } else {
        return [...prev, object]
      }
    })
  }

  const handleObjectRemove = (objectId: string) => {
    setSelectedObjects(prev => prev.filter(obj => obj.id !== objectId))
  }

  const handleCreateRelations = async () => {
    if (selectedObjects.length < 2) return

    setIsCreating(true)
    
    const relations: RelationToCreate[] = []
    
    // Create relations between all selected objects
    for (let i = 0; i < selectedObjects.length; i++) {
      for (let j = i + 1; j < selectedObjects.length; j++) {
        relations.push({
          fromId: selectedObjects[i].id,
          toId: selectedObjects[j].id,
          type: relationType,
        })
      }
    }

    try {
      await createRelationsMutation.mutateAsync({ relations })
    } catch (error) {
      console.error('Error creating relations:', error)
    } finally {
      setIsCreating(false)
    }
  }

  const canCreateRelations = selectedObjects.length >= 2 && !isCreating

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-4">Bulk Link Objects</h1>
        <p className="text-gray-600 mb-6">
          Select multiple objects and create relationships between them all at once.
        </p>

        {/* Search Bar */}
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 h-4 w-4" />
          <input
            type="text"
            placeholder="Search objects to link..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        {/* Relation Type Selector */}
        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Relation Type
          </label>
          <select
            value={relationType}
            onChange={(e) => setRelationType(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            {relationTypes.map(type => (
              <option key={type.value} value={type.value}>
                {type.label}
              </option>
            ))}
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
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Search Results */}
        <div className="lg:col-span-2">
          <h2 className="text-xl font-semibold mb-4">Search Results</h2>
          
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
                    Found {searchResults.results.length} objects
                    {searchQuery && ` for "${searchQuery}"`}
                  </div>

                  {viewMode === 'grid' && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {searchResults.results.map((object) => {
                        const isSelected = selectedObjects.some(obj => obj.id === object.id)
                        return (
                          <div
                            key={object.id}
                            onClick={() => handleObjectSelect({
                              id: object.id,
                              title: object.title,
                              type: object.type,
                              slug: object.slug,
                            })}
                            className={cn(
                              "border rounded-lg p-4 cursor-pointer transition-all",
                              isSelected
                                ? "border-blue-500 bg-blue-50"
                                : "border-gray-200 hover:border-gray-300 hover:shadow-md"
                            )}
                          >
                            <div className="flex items-center justify-between mb-2">
                              <h3 className="font-semibold truncate">{object.title}</h3>
                              {isSelected ? (
                                <Check className="h-5 w-5 text-blue-600" />
                              ) : (
                                <Plus className="h-5 w-5 text-gray-400" />
                              )}
                            </div>
                            <p className="text-sm text-gray-600 mb-2">{object.type}</p>
                            {object.summary && (
                              <p className="text-sm text-gray-500 line-clamp-2">{object.summary}</p>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {viewMode === 'list' && (
                    <div className="space-y-2">
                      {searchResults.results.map((object) => {
                        const isSelected = selectedObjects.some(obj => obj.id === object.id)
                        return (
                          <div
                            key={object.id}
                            onClick={() => handleObjectSelect({
                              id: object.id,
                              title: object.title,
                              type: object.type,
                              slug: object.slug,
                            })}
                            className={cn(
                              "border rounded-lg p-3 cursor-pointer transition-all flex items-center gap-3",
                              isSelected
                                ? "border-blue-500 bg-blue-50"
                                : "border-gray-200 hover:border-gray-300 hover:shadow-md"
                            )}
                          >
                            {isSelected ? (
                              <Check className="h-5 w-5 text-blue-600 flex-shrink-0" />
                            ) : (
                              <Plus className="h-5 w-5 text-gray-400 flex-shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                              <h3 className="font-semibold truncate">{object.title}</h3>
                              <p className="text-sm text-gray-600">{object.type}</p>
                            </div>
                          </div>
                        )
                      })}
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
                      : "Start typing to search for objects"
                    }
                  </p>
                </div>
              )}
            </>
          )}
        </div>

        {/* Selected Objects */}
        <div>
          <h2 className="text-xl font-semibold mb-4">Selected Objects</h2>
          
          {selectedObjects.length > 0 ? (
            <div className="space-y-4">
              <div className="space-y-2">
                {selectedObjects.map((object) => (
                  <div
                    key={object.id}
                    className="border border-gray-200 rounded-lg p-3 flex items-center gap-3"
                  >
                    <button
                      onClick={() => handleObjectRemove(object.id)}
                      className="p-1 hover:bg-gray-100 rounded"
                    >
                      <X className="h-4 w-4 text-gray-400" />
                    </button>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium truncate">{object.title}</h3>
                      <p className="text-sm text-gray-600">{object.type}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t pt-4">
                <div className="text-sm text-gray-600 mb-2">
                  {selectedObjects.length} objects selected
                </div>
                <div className="text-sm text-gray-500 mb-4">
                  This will create {selectedObjects.length * (selectedObjects.length - 1) / 2} relations
                </div>
                
                <button
                  onClick={handleCreateRelations}
                  disabled={!canCreateRelations}
                  className={cn(
                    "w-full flex items-center justify-center gap-2 px-4 py-3 rounded-md font-medium",
                    canCreateRelations
                      ? "bg-blue-600 text-white hover:bg-blue-700"
                      : "bg-gray-300 text-gray-500 cursor-not-allowed"
                  )}
                >
                  {isCreating ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                      Creating Relations...
                    </>
                  ) : (
                    <>
                      <LinkIcon className="h-4 w-4" />
                      Create Relations
                    </>
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="text-gray-400 mb-4">
                <LinkIcon className="h-12 w-12 mx-auto" />
              </div>
              <h3 className="text-lg font-semibold text-gray-600 mb-2">No objects selected</h3>
              <p className="text-gray-500">
                Select objects from the search results to create relationships between them.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
