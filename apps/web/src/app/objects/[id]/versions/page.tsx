'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { api } from '@/lib/trpc'
import { 
  ArrowLeft, 
  User, 
  Calendar, 
  GitCommit, 
  RotateCcw,
  Eye,
  Download,
  MessageSquare
} from 'lucide-react'
import { cn } from '@/lib/utils'

export default function VersionHistoryPage() {
  const params = useParams()
  const router = useRouter()
  const objectId = params.id as string
  
  const [selectedVersion, setSelectedVersion] = useState<string | null>(null)
  const [page, setPage] = useState(1)

  // Fetch object details
  const { data: object } = api.objects.getById.useQuery(
    { id: objectId },
    { enabled: !!objectId }
  )

  // Fetch versions
  const { data: versionsData, isLoading } = api.versions.getByObject.useQuery(
    { 
      objectId,
      page,
      limit: 20
    },
    { enabled: !!objectId }
  )

  const handleVersionSelect = (versionId: string) => {
    setSelectedVersion(selectedVersion === versionId ? null : versionId)
  }

  const handleRestoreVersion = async (versionId: string) => {
    // TODO: Implement restore functionality
    console.log('Restore version:', versionId)
  }

  const renderDiff = (diff: any) => {
    if (!diff || typeof diff !== 'object') {
      return <pre className="text-sm">{JSON.stringify(diff, null, 2)}</pre>
    }

    return (
      <div className="space-y-4">
        {Object.entries(diff).map(([field, change]: [string, any]) => (
          <div key={field} className="border border-gray-200 rounded-lg p-4">
            <h4 className="font-medium mb-2 capitalize">
              {field.replace(/([A-Z])/g, ' $1').toLowerCase()}
            </h4>
            
            {change.op === 'replace' && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <h5 className="text-sm font-medium text-gray-700 mb-1">From</h5>
                  <div className="p-2 bg-red-50 border border-red-200 rounded text-sm">
                    {typeof change.from === 'string' ? (
                      <div dangerouslySetInnerHTML={{ __html: change.from }} />
                    ) : (
                      <pre>{JSON.stringify(change.from, null, 2)}</pre>
                    )}
                  </div>
                </div>
                <div>
                  <h5 className="text-sm font-medium text-gray-700 mb-1">To</h5>
                  <div className="p-2 bg-green-50 border border-green-200 rounded text-sm">
                    {typeof change.value === 'string' ? (
                      <div dangerouslySetInnerHTML={{ __html: change.value }} />
                    ) : (
                      <pre>{JSON.stringify(change.value, null, 2)}</pre>
                    )}
                  </div>
                </div>
              </div>
            )}

            {change.op === 'add' && (
              <div>
                <h5 className="text-sm font-medium text-gray-700 mb-1">Added</h5>
                <div className="p-2 bg-green-50 border border-green-200 rounded text-sm">
                  {typeof change.value === 'string' ? (
                    <div dangerouslySetInnerHTML={{ __html: change.value }} />
                  ) : (
                    <pre>{JSON.stringify(change.value, null, 2)}</pre>
                  )}
                </div>
              </div>
            )}

            {change.op === 'remove' && (
              <div>
                <h5 className="text-sm font-medium text-gray-700 mb-1">Removed</h5>
                <div className="p-2 bg-red-50 border border-red-200 rounded text-sm">
                  {typeof change.value === 'string' ? (
                    <div dangerouslySetInnerHTML={{ __html: change.value }} />
                  ) : (
                    <pre>{JSON.stringify(change.value, null, 2)}</pre>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-2 text-gray-600">Loading versions...</span>
        </div>
      </div>
    )
  }

  if (!object) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center py-12">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Object not found</h1>
          <p className="text-gray-600 mb-6">The object you're looking for doesn't exist or you don't have permission to view it.</p>
          <button
            onClick={() => router.back()}
            className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700"
          >
            Go Back
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-4 mb-4">
          <button
            onClick={() => router.push(`/objects/${objectId}`)}
            className="p-2 hover:bg-gray-100 rounded-md"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <h1 className="text-3xl font-bold">Version History</h1>
            <p className="text-gray-600 mt-1">{object.title}</p>
          </div>
        </div>
      </div>

      {/* Versions List */}
      <div className="space-y-4">
        {versionsData?.versions && versionsData.versions.length > 0 ? (
          versionsData.versions.map((version, index) => (
            <div
              key={version.id}
              className="border border-gray-200 rounded-lg overflow-hidden"
            >
              {/* Version Header */}
              <div
                className="p-4 cursor-pointer hover:bg-gray-50"
                onClick={() => handleVersionSelect(version.id)}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
                      <User className="h-4 w-4 text-gray-600" />
                    </div>
                    <div>
                      <div className="font-medium">{version.actor.name || version.actor.email}</div>
                      <div className="text-sm text-gray-600 flex items-center gap-2">
                        <Calendar className="h-3 w-3" />
                        {new Date(version.createdAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {version.message && (
                      <div className="flex items-center gap-1 text-sm text-gray-600">
                        <MessageSquare className="h-3 w-3" />
                        <span className="max-w-xs truncate">{version.message}</span>
                      </div>
                    )}
                    <div className="text-sm text-gray-500">
                      Version {versionsData.versions.length - index}
                    </div>
                    <div className={cn(
                      "w-2 h-2 rounded-full",
                      index === 0 ? "bg-green-500" : "bg-gray-400"
                    )} />
                  </div>
                </div>
              </div>

              {/* Version Details */}
              {selectedVersion === version.id && (
                <div className="border-t border-gray-200 p-4 bg-gray-50">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-semibold flex items-center gap-2">
                      <GitCommit className="h-4 w-4" />
                      Changes
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleRestoreVersion(version.id)}
                        className="flex items-center gap-1 px-3 py-1 text-sm bg-blue-600 text-white rounded hover:bg-blue-700"
                      >
                        <RotateCcw className="h-3 w-3" />
                        Restore
                      </button>
                      <button className="flex items-center gap-1 px-3 py-1 text-sm bg-gray-600 text-white rounded hover:bg-gray-700">
                        <Eye className="h-3 w-3" />
                        View
                      </button>
                      <button className="flex items-center gap-1 px-3 py-1 text-sm bg-gray-600 text-white rounded hover:bg-gray-700">
                        <Download className="h-3 w-3" />
                        Export
                      </button>
                    </div>
                  </div>
                  
                  {version.diff && (
                    <div className="max-h-96 overflow-y-auto">
                      {renderDiff(version.diff)}
                    </div>
                  )}

                  {version.snapshot && (
                    <div className="mt-4">
                      <h4 className="font-medium mb-2">Full Snapshot</h4>
                      <div className="bg-white border border-gray-200 rounded p-3 max-h-64 overflow-y-auto">
                        <pre className="text-sm">{JSON.stringify(version.snapshot, null, 2)}</pre>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        ) : (
          <div className="text-center py-12">
            <div className="text-gray-400 mb-4">
              <GitCommit className="h-12 w-12 mx-auto" />
            </div>
            <h3 className="text-lg font-semibold text-gray-600 mb-2">No version history</h3>
            <p className="text-gray-500">
              This object doesn't have any version history yet.
            </p>
          </div>
        )}
      </div>

      {/* Pagination */}
      {versionsData && versionsData.pagination.pages > 1 && (
        <div className="flex items-center justify-center gap-2 mt-8">
          <button
            onClick={() => setPage(Math.max(1, page - 1))}
            disabled={page === 1}
            className="px-3 py-2 border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            Previous
          </button>
          <span className="px-3 py-2 text-sm text-gray-600">
            Page {page} of {versionsData.pagination.pages}
          </span>
          <button
            onClick={() => setPage(Math.min(versionsData.pagination.pages, page + 1))}
            disabled={page === versionsData.pagination.pages}
            className="px-3 py-2 border border-gray-300 rounded-md disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-50"
          >
            Next
          </button>
        </div>
      )}
    </div>
  )
}
