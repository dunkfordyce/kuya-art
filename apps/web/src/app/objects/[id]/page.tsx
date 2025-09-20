'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { api } from '@/lib/trpc'
import { TiptapEditor } from '@/components/tiptap-editor'
import { GraphView } from '@/components/graph-view'
import { 
  ArrowLeft, 
  Edit, 
  Share, 
  Download, 
  Heart, 
  MessageCircle, 
  Link as LinkIcon,
  Eye,
  EyeOff,
  MoreHorizontal,
  Tag,
  Calendar,
  User,
  MapPin,
  Palette,
  Layers
} from 'lucide-react'
import { cn } from '@/lib/utils'

export default function ObjectDetailPage() {
  const params = useParams()
  const router = useRouter()
  const objectId = params.id as string
  
  const [activeTab, setActiveTab] = useState<'details' | 'relations' | 'graph' | 'comments' | 'versions'>('details')
  const [isEditing, setIsEditing] = useState(false)
  const [editedContent, setEditedContent] = useState('')

  // Fetch object details
  const { data: object, isLoading, refetch } = api.objects.getById.useQuery(
    { id: objectId },
    { enabled: !!objectId }
  )

  // Fetch relations
  const { data: relationsData } = api.relations.getByObject.useQuery(
    { 
      objectId, 
      direction: 'both',
      page: 1,
      limit: 50
    },
    { enabled: !!objectId }
  )

  // Fetch comments
  const { data: commentsData } = api.comments.getByObject.useQuery(
    { 
      objectId,
      page: 1,
      limit: 20
    },
    { enabled: !!objectId }
  )

  // Fetch versions
  const { data: versionsData } = api.versions.getByObject.useQuery(
    { 
      objectId,
      page: 1,
      limit: 20
    },
    { enabled: !!objectId }
  )

  const handleEdit = () => {
    if (object) {
      setEditedContent(object.summary || '')
      setIsEditing(true)
    }
  }

  const handleSave = async () => {
    // TODO: Implement save functionality
    setIsEditing(false)
    refetch()
  }

  const handleCancel = () => {
    setIsEditing(false)
    setEditedContent('')
  }

  const handleNodeClick = (nodeId: string) => {
    if (nodeId !== objectId) {
      router.push(`/objects/${nodeId}`)
    }
  }

  const handleNodeDoubleClick = (nodeId: string) => {
    router.push(`/objects/${nodeId}/edit`)
  }

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-2 text-gray-600">Loading object...</span>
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
            onClick={() => router.back()}
            className="p-2 hover:bg-gray-100 rounded-md"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <h1 className="text-3xl font-bold">{object.title}</h1>
            <div className="flex items-center gap-4 mt-2 text-sm text-gray-600">
              <span className="flex items-center gap-1">
                <Layers className="h-4 w-4" />
                {object.type}
              </span>
              <span className="flex items-center gap-1">
                <User className="h-4 w-4" />
                {object.owner.name || object.owner.email}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                {new Date(object.createdAt).toLocaleDateString()}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button className="p-2 hover:bg-gray-100 rounded-md">
              <Share className="h-5 w-5" />
            </button>
            <button className="p-2 hover:bg-gray-100 rounded-md">
              <Download className="h-5 w-5" />
            </button>
            <button className="p-2 hover:bg-gray-100 rounded-md">
              <Heart className="h-5 w-5" />
            </button>
            <button className="p-2 hover:bg-gray-100 rounded-md">
              <MoreHorizontal className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Media Assets */}
        {object.mediaAssets && object.mediaAssets.length > 0 && (
          <div className="mb-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {object.mediaAssets.map((asset, index) => (
                <div key={asset.id} className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
                  <img
                    src={asset.storageKey}
                    alt={`${object.title} - ${index + 1}`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tags */}
        {object.objectTags && object.objectTags.length > 0 && (
          <div className="mb-6">
            <div className="flex items-center gap-2 mb-2">
              <Tag className="h-4 w-4 text-gray-500" />
              <span className="text-sm font-medium text-gray-700">Tags</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {object.objectTags.map((objectTag) => (
                <span
                  key={objectTag.tag.id}
                  className="px-2 py-1 bg-blue-100 text-blue-800 text-sm rounded-md"
                >
                  {objectTag.tag.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Metadata */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {object.year && (
            <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-md">
              <Calendar className="h-4 w-4 text-gray-500" />
              <div>
                <div className="text-sm font-medium">Year</div>
                <div className="text-sm text-gray-600">{object.year}</div>
              </div>
            </div>
          )}
          {object.location && (
            <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-md">
              <MapPin className="h-4 w-4 text-gray-500" />
              <div>
                <div className="text-sm font-medium">Location</div>
                <div className="text-sm text-gray-600">{object.location}</div>
              </div>
            </div>
          )}
          {object.medium && (
            <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-md">
              <Palette className="h-4 w-4 text-gray-500" />
              <div>
                <div className="text-sm font-medium">Medium</div>
                <div className="text-sm text-gray-600">{object.medium}</div>
              </div>
            </div>
          )}
          {object.style && (
            <div className="flex items-center gap-2 p-3 bg-gray-50 rounded-md">
              <Layers className="h-4 w-4 text-gray-500" />
              <div>
                <div className="text-sm font-medium">Style</div>
                <div className="text-sm text-gray-600">{object.style}</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="border-b border-gray-200 mb-6">
        <nav className="flex space-x-8">
          {[
            { id: 'details', label: 'Details' },
            { id: 'relations', label: 'Relations' },
            { id: 'graph', label: 'Graph' },
            { id: 'comments', label: 'Comments' },
            { id: 'versions', label: 'Versions' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={cn(
                "py-2 px-1 border-b-2 font-medium text-sm",
                activeTab === tab.id
                  ? "border-blue-500 text-blue-600"
                  : "border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300"
              )}
            >
              {tab.label}
            </button>
          ))}
        </nav>
      </div>

      {/* Tab Content */}
      <div className="space-y-6">
        {activeTab === 'details' && (
          <div>
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-xl font-semibold">Description</h2>
              {!isEditing && (
                <button
                  onClick={handleEdit}
                  className="flex items-center gap-2 px-3 py-2 text-sm bg-blue-600 text-white rounded-md hover:bg-blue-700"
                >
                  <Edit className="h-4 w-4" />
                  Edit
                </button>
              )}
            </div>
            
            {isEditing ? (
              <div className="space-y-4">
                <TiptapEditor
                  content={editedContent}
                  onChange={setEditedContent}
                  placeholder="Describe this object..."
                  className="min-h-32"
                />
                <div className="flex gap-2">
                  <button
                    onClick={handleSave}
                    className="px-4 py-2 bg-green-600 text-white rounded-md hover:bg-green-700"
                  >
                    Save
                  </button>
                  <button
                    onClick={handleCancel}
                    className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <div className="prose max-w-none">
                {object.summary ? (
                  <div dangerouslySetInnerHTML={{ __html: object.summary }} />
                ) : (
                  <p className="text-gray-500 italic">No description available</p>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'relations' && (
          <div>
            <h2 className="text-xl font-semibold mb-4">Relations</h2>
            {relationsData?.relations && relationsData.relations.length > 0 ? (
              <div className="space-y-4">
                {relationsData.relations.map((relation) => (
                  <div key={relation.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium text-gray-600">
                        {relation.type.replace(/_/g, ' ').toUpperCase()}
                      </span>
                      <span className="text-xs text-gray-500">
                        {new Date(relation.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-4">
                      <div className="flex-1">
                        <div className="font-medium">{relation.fromObject.title}</div>
                        <div className="text-sm text-gray-600">{relation.fromObject.type}</div>
                      </div>
                      <div className="flex items-center gap-2">
                        <LinkIcon className="h-4 w-4 text-gray-400" />
                        <span className="text-sm text-gray-500">→</span>
                      </div>
                      <div className="flex-1">
                        <div className="font-medium">{relation.toObject.title}</div>
                        <div className="text-sm text-gray-600">{relation.toObject.type}</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 italic">No relations found</p>
            )}
          </div>
        )}

        {activeTab === 'graph' && (
          <div>
            <h2 className="text-xl font-semibold mb-4">Object Graph</h2>
            <GraphView
              objectId={objectId}
              height={600}
              onNodeClick={handleNodeClick}
              onNodeDoubleClick={handleNodeDoubleClick}
            />
          </div>
        )}

        {activeTab === 'comments' && (
          <div>
            <h2 className="text-xl font-semibold mb-4">Comments</h2>
            {commentsData?.comments && commentsData.comments.length > 0 ? (
              <div className="space-y-4">
                {commentsData.comments.map((comment) => (
                  <div key={comment.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
                        <User className="h-4 w-4 text-gray-600" />
                      </div>
                      <div>
                        <div className="font-medium">{comment.author.name || comment.author.email}</div>
                        <div className="text-sm text-gray-500">
                          {new Date(comment.createdAt).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                    <div className="prose max-w-none">
                      <div dangerouslySetInnerHTML={{ __html: comment.content }} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 italic">No comments yet</p>
            )}
          </div>
        )}

        {activeTab === 'versions' && (
          <div>
            <h2 className="text-xl font-semibold mb-4">Version History</h2>
            {versionsData?.versions && versionsData.versions.length > 0 ? (
              <div className="space-y-4">
                {versionsData.versions.map((version) => (
                  <div key={version.id} className="border border-gray-200 rounded-lg p-4">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 bg-gray-300 rounded-full flex items-center justify-center">
                          <User className="h-4 w-4 text-gray-600" />
                        </div>
                        <div>
                          <div className="font-medium">{version.actor.name || version.actor.email}</div>
                          <div className="text-sm text-gray-500">
                            {new Date(version.createdAt).toLocaleDateString()}
                          </div>
                        </div>
                      </div>
                      {version.message && (
                        <span className="text-sm text-gray-600 italic">"{version.message}"</span>
                      )}
                    </div>
                    {/* Version diff would be displayed here */}
                    <div className="text-sm text-gray-500">
                      Changes made to object properties
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 italic">No version history available</p>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
