'use client'

import { trpc } from '@/lib/trpc'

export function ArtworkGrid() {
  const { data: artworks, isLoading } = trpc.artwork.getAll.useQuery()

  if (isLoading) {
    return <div className="text-center py-8">Loading artworks...</div>
  }

  if (!artworks || artworks.length === 0) {
    return (
      <div className="text-center py-8">
        <p className="text-gray-500">No artworks found. Upload your first artwork!</p>
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
      {artworks.map((artwork) => (
        <div key={artwork.id} className="bg-white rounded-lg shadow-md overflow-hidden">
          <div className="aspect-square bg-gray-200 flex items-center justify-center">
            <span className="text-gray-500">Image Preview</span>
          </div>
          <div className="p-4">
            <h3 className="font-semibold text-lg">{artwork.title}</h3>
            {artwork.description && (
              <p className="text-gray-600 text-sm mt-1">{artwork.description}</p>
            )}
            <div className="flex flex-wrap gap-1 mt-2">
              {artwork.tags.map((tag) => (
                <span
                  key={tag}
                  className="px-2 py-1 bg-gray-100 text-gray-700 text-xs rounded"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>
        </div>
      ))}
    </div>
  )
}
