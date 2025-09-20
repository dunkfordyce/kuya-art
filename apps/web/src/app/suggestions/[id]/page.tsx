'use client'

import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import { api } from '@/lib/trpc'
import { 
  ArrowLeft, 
  Check, 
  X, 
  MessageCircle, 
  User, 
  Calendar,
  FileText,
  GitCompare,
  ThumbsUp,
  ThumbsDown
} from 'lucide-react'
import { cn } from '@/lib/utils'

export default function SuggestionReviewPage() {
  const params = useParams()
  const router = useRouter()
  const suggestionId = params.id as string
  
  const [isProcessing, setIsProcessing] = useState(false)
  const [reviewComment, setReviewComment] = useState('')

  // Fetch suggestion details
  const { data: suggestion, isLoading, refetch } = api.suggestions.getById.useQuery(
    { id: suggestionId },
    { enabled: !!suggestionId }
  )

  // Approve suggestion mutation
  const approveSuggestionMutation = api.suggestions.approve.useMutation({
    onSuccess: () => {
      router.push(`/objects/${suggestion?.objectId}`)
    },
    onError: (error) => {
      console.error('Failed to approve suggestion:', error)
    }
  })

  // Reject suggestion mutation
  const rejectSuggestionMutation = api.suggestions.reject.useMutation({
    onSuccess: () => {
      router.push(`/objects/${suggestion?.objectId}`)
    },
    onError: (error) => {
      console.error('Failed to reject suggestion:', error)
    }
  })

  const handleApprove = async () => {
    if (!suggestion) return
    
    setIsProcessing(true)
    try {
      await approveSuggestionMutation.mutateAsync({
        id: suggestionId,
        comment: reviewComment,
      })
    } catch (error) {
      console.error('Error approving suggestion:', error)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleReject = async () => {
    if (!suggestion) return
    
    setIsProcessing(true)
    try {
      await rejectSuggestionMutation.mutateAsync({
        id: suggestionId,
        comment: reviewComment,
      })
    } catch (error) {
      console.error('Error rejecting suggestion:', error)
    } finally {
      setIsProcessing(false)
    }
  }

  const renderDiff = (field: string, original: any, suggested: any) => {
    if (field === 'summary' || field === 'title') {
      return (
        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Current</h4>
            <div className="p-3 bg-red-50 border border-red-200 rounded-md">
              <div className="text-sm" dangerouslySetInnerHTML={{ __html: original || 'No content' }} />
            </div>
          </div>
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Suggested</h4>
            <div className="p-3 bg-green-50 border border-green-200 rounded-md">
              <div className="text-sm" dangerouslySetInnerHTML={{ __html: suggested || 'No content' }} />
            </div>
          </div>
        </div>
      )
    }

    if (field === 'customFields') {
      return (
        <div className="space-y-4">
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Current</h4>
            <div className="p-3 bg-red-50 border border-red-200 rounded-md">
              <pre className="text-sm overflow-auto">
                {JSON.stringify(original, null, 2)}
              </pre>
            </div>
          </div>
          <div>
            <h4 className="text-sm font-medium text-gray-700 mb-2">Suggested</h4>
            <div className="p-3 bg-green-50 border border-green-200 rounded-md">
              <pre className="text-sm overflow-auto">
                {JSON.stringify(suggested, null, 2)}
              </pre>
            </div>
          </div>
        </div>
      )
    }

    return (
      <div className="grid grid-cols-2 gap-4">
        <div>
          <h4 className="text-sm font-medium text-gray-700 mb-2">Current</h4>
          <div className="p-3 bg-red-50 border border-red-200 rounded-md">
            <span className="text-sm">{original || 'No value'}</span>
          </div>
        </div>
        <div>
          <h4 className="text-sm font-medium text-gray-700 mb-2">Suggested</h4>
          <div className="p-3 bg-green-50 border border-green-200 rounded-md">
            <span className="text-sm">{suggested || 'No value'}</span>
          </div>
        </div>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
          <span className="ml-2 text-gray-600">Loading suggestion...</span>
        </div>
      </div>
    )
  }

  if (!suggestion) {
    return (
      <div className="container mx-auto px-4 py-8">
        <div className="text-center py-12">
          <h1 className="text-2xl font-bold text-gray-900 mb-4">Suggestion not found</h1>
          <p className="text-gray-600 mb-6">The suggestion you're looking for doesn't exist or you don't have permission to view it.</p>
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

  const changes = suggestion.changes as Record<string, { original: any; suggested: any }>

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
            <h1 className="text-3xl font-bold">Review Suggestion</h1>
            <div className="flex items-center gap-4 mt-2 text-sm text-gray-600">
              <span className="flex items-center gap-1">
                <User className="h-4 w-4" />
                {suggestion.author.name || suggestion.author.email}
              </span>
              <span className="flex items-center gap-1">
                <Calendar className="h-4 w-4" />
                {new Date(suggestion.createdAt).toLocaleDateString()}
              </span>
              <span className={cn(
                "px-2 py-1 rounded-full text-xs font-medium",
                suggestion.status === 'PENDING' && "bg-yellow-100 text-yellow-800",
                suggestion.status === 'APPROVED' && "bg-green-100 text-green-800",
                suggestion.status === 'REJECTED' && "bg-red-100 text-red-800"
              )}>
                {suggestion.status}
              </span>
            </div>
          </div>
        </div>

        {/* Object Context */}
        <div className="bg-gray-50 border border-gray-200 rounded-lg p-4 mb-6">
          <h3 className="font-semibold mb-2">Object: {suggestion.object.title}</h3>
          <p className="text-sm text-gray-600">{suggestion.object.type}</p>
        </div>

        {/* Suggestion Description */}
        {suggestion.description && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 mb-6">
            <h3 className="font-semibold mb-2 flex items-center gap-2">
              <MessageCircle className="h-4 w-4" />
              Description
            </h3>
            <p className="text-sm">{suggestion.description}</p>
          </div>
        )}
      </div>

      {/* Changes */}
      <div className="space-y-8">
        <h2 className="text-2xl font-semibold flex items-center gap-2">
          <GitCompare className="h-6 w-6" />
          Proposed Changes
        </h2>

        {Object.entries(changes).map(([field, change]) => (
          <div key={field} className="border border-gray-200 rounded-lg p-6">
            <h3 className="text-lg font-semibold mb-4 capitalize">
              {field.replace(/([A-Z])/g, ' $1').toLowerCase()}
            </h3>
            {renderDiff(field, change.original, change.suggested)}
          </div>
        ))}
      </div>

      {/* Review Actions */}
      {suggestion.status === 'PENDING' && (
        <div className="mt-8 border-t pt-8">
          <h3 className="text-lg font-semibold mb-4">Review Comment</h3>
          <textarea
            value={reviewComment}
            onChange={(e) => setReviewComment(e.target.value)}
            placeholder="Add a comment about your decision..."
            className="w-full p-3 border border-gray-300 rounded-md focus:ring-2 focus:ring-blue-500 focus:border-transparent mb-6"
            rows={3}
          />

          <div className="flex items-center gap-4">
            <button
              onClick={handleApprove}
              disabled={isProcessing}
              className={cn(
                "flex items-center gap-2 px-6 py-3 rounded-md font-medium",
                isProcessing
                  ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                  : "bg-green-600 text-white hover:bg-green-700"
              )}
            >
              {isProcessing ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Processing...
                </>
              ) : (
                <>
                  <Check className="h-4 w-4" />
                  Approve
                </>
              )}
            </button>

            <button
              onClick={handleReject}
              disabled={isProcessing}
              className={cn(
                "flex items-center gap-2 px-6 py-3 rounded-md font-medium",
                isProcessing
                  ? "bg-gray-300 text-gray-500 cursor-not-allowed"
                  : "bg-red-600 text-white hover:bg-red-700"
              )}
            >
              {isProcessing ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Processing...
                </>
              ) : (
                <>
                  <X className="h-4 w-4" />
                  Reject
                </>
              )}
            </button>
          </div>
        </div>
      )}

      {/* Review History */}
      {suggestion.reviewer && (
        <div className="mt-8 border-t pt-8">
          <h3 className="text-lg font-semibold mb-4">Review History</h3>
          <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
            <div className="flex items-center gap-2 mb-2">
              <User className="h-4 w-4 text-gray-500" />
              <span className="font-medium">{suggestion.reviewer.name || suggestion.reviewer.email}</span>
              <span className="text-sm text-gray-500">
                {new Date(suggestion.reviewedAt!).toLocaleDateString()}
              </span>
            </div>
            <div className="flex items-center gap-2 mb-2">
              {suggestion.status === 'APPROVED' ? (
                <ThumbsUp className="h-4 w-4 text-green-600" />
              ) : (
                <ThumbsDown className="h-4 w-4 text-red-600" />
              )}
              <span className={cn(
                "text-sm font-medium",
                suggestion.status === 'APPROVED' ? "text-green-600" : "text-red-600"
              )}>
                {suggestion.status}
              </span>
            </div>
            {suggestion.reviewComment && (
              <p className="text-sm text-gray-600 mt-2">{suggestion.reviewComment}</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
