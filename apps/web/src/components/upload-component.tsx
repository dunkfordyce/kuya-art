'use client'

import { useState, useRef } from 'react'
import { useSession } from 'next-auth/react'

interface UploadResult {
  success: boolean
  mediaAsset?: any
  error?: string
}

export function UploadComponent({ objectId }: { objectId?: string }) {
  const { data: session } = useSession()
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [result, setResult] = useState<UploadResult | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return

    if (!session?.user?.id) {
      setResult({ success: false, error: 'Not authenticated' })
      return
    }

    setUploading(true)
    setProgress(0)
    setResult(null)

    try {
      // Step 1: Get presigned URL
      const presignedResponse = await fetch('/api/upload/presigned-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          fileName: file.name,
          fileSize: file.size,
          contentType: file.type,
          objectId,
        }),
      })

      if (!presignedResponse.ok) {
        throw new Error('Failed to get presigned URL')
      }

      const { presignedUrl, key } = await presignedResponse.json()

      // Step 2: Upload file to MinIO
      const uploadResponse = await fetch(presignedUrl, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type,
        },
      })

      if (!uploadResponse.ok) {
        throw new Error('Failed to upload file')
      }

      setProgress(50)

      // Step 3: Register the asset
      const registerResponse = await fetch('/api/upload/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          key,
          fileName: file.name,
          fileSize: file.size,
          contentType: file.type,
          objectId,
        }),
      })

      if (!registerResponse.ok) {
        throw new Error('Failed to register asset')
      }

      const { mediaAsset } = await registerResponse.json()
      setProgress(100)
      setResult({ success: true, mediaAsset })
    } catch (error) {
      console.error('Upload failed:', error)
      setResult({ 
        success: false, 
        error: error instanceof Error ? error.message : 'Upload failed' 
      })
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Upload Media File
        </label>
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleFileSelect}
          disabled={uploading}
          className="block w-full text-sm text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
        />
      </div>

      {uploading && (
        <div className="w-full bg-gray-200 rounded-full h-2.5">
          <div 
            className="bg-blue-600 h-2.5 rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          />
        </div>
      )}

      {result && (
        <div className={`p-4 rounded-md ${
          result.success 
            ? 'bg-green-50 border border-green-200' 
            : 'bg-red-50 border border-red-200'
        }`}>
          {result.success ? (
            <div>
              <h3 className="text-sm font-medium text-green-800">
                Upload Successful!
              </h3>
              <p className="text-sm text-green-700 mt-1">
                Media asset created: {result.mediaAsset?.id}
              </p>
              <p className="text-xs text-green-600 mt-1">
                Processing will begin automatically in the background.
              </p>
            </div>
          ) : (
            <div>
              <h3 className="text-sm font-medium text-red-800">
                Upload Failed
              </h3>
              <p className="text-sm text-red-700 mt-1">
                {result.error}
              </p>
            </div>
          )}
        </div>
      )}

      <div className="text-xs text-gray-500">
        <p>Supported formats:</p>
        <ul className="list-disc list-inside mt-1 space-y-1">
          <li>Images: JPEG, PNG, WebP, TIFF</li>
          <li>Documents: PDF, DOC, DOCX, TXT</li>
          <li>Audio: MP3, WAV, OGG, M4A</li>
          <li>Video: MP4, AVI, MOV</li>
        </ul>
        <p className="mt-2">
          Files will be automatically processed for thumbnails, metadata extraction, 
          OCR (for images), text extraction (for documents), and transcription (for audio/video).
        </p>
      </div>
    </div>
  )
}
