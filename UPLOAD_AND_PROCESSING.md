# Upload and Media Processing Implementation

This document describes the implementation of the upload API routes and background worker jobs for the Kuya Art platform.

## Overview

The system provides:
- **Presigned URL generation** for secure direct uploads to MinIO
- **Asset registration** with automatic background processing
- **Media processing pipeline** with thumbnails, metadata extraction, OCR, document extraction, and transcription
- **Search indexing** with Meilisearch integration
- **Retry/backoff mechanisms** and idempotency for reliability

## API Routes

### 1. Presigned URL Generation
**Endpoint:** `POST /api/upload/presigned-url`

Generates a presigned PUT URL for direct upload to MinIO storage.

**Request Body:**
```json
{
  "fileName": "example.jpg",
  "fileSize": 1024000,
  "contentType": "image/jpeg",
  "objectId": "optional-object-id"
}
```

**Response:**
```json
{
  "presignedUrl": "https://minio.example.com/bucket/key?signature=...",
  "key": "uploads/user-id/timestamp-randomid.jpg",
  "bucket": "kuya-art",
  "expiresIn": 3600
}
```

### 2. Asset Registration
**Endpoint:** `POST /api/upload/register`

Registers an uploaded asset and triggers background processing.

**Request Body:**
```json
{
  "key": "uploads/user-id/timestamp-randomid.jpg",
  "fileName": "example.jpg",
  "fileSize": 1024000,
  "contentType": "image/jpeg",
  "objectId": "optional-object-id"
}
```

**Response:**
```json
{
  "mediaAsset": {
    "id": "media-asset-id",
    "kind": "IMAGE",
    "storageKey": "uploads/user-id/timestamp-randomid.jpg",
    "metadata": { ... },
    "object": { ... }
  },
  "message": "Asset registered successfully"
}
```

## Background Worker Jobs

### 1. MEDIA_PROCESS
**Queue:** `media-process`

Processes uploaded media files:
- **Images:** Generates WebP thumbnails (small, medium, large) using Sharp
- **Metadata:** Extracts EXIF data using exiftool-vendored
- **Text Detection:** Basic heuristic to detect if image contains text
- **Queueing:** Automatically queues OCR_IMAGE for text-containing images

**Job Data:**
```json
{
  "mediaAssetId": "media-asset-id",
  "storageKey": "uploads/user-id/file.jpg",
  "contentType": "image/jpeg",
  "fileName": "file.jpg"
}
```

### 2. OCR_IMAGE
**Queue:** `ocr`

Extracts text from images using Tesseract:
- **Preprocessing:** Converts to grayscale, normalizes contrast, sharpens edges
- **OCR Engine:** Uses Tesseract.js or Tesseract API container
- **Language Detection:** Basic language detection based on common words
- **Confidence Scoring:** Provides OCR confidence scores

**Job Data:**
```json
{
  "mediaAssetId": "media-asset-id",
  "storageKey": "uploads/user-id/file.jpg",
  "contentType": "image/jpeg"
}
```

### 3. EXTRACT_DOC
**Queue:** `extract-doc`

Extracts text from documents using Apache Tika:
- **Document Types:** PDF, DOC, DOCX, TXT, and other supported formats
- **Metadata Extraction:** Extracts document metadata (author, creation date, etc.)
- **Language Detection:** Simple language detection based on common words
- **Text Processing:** Clean text extraction with formatting preservation

**Job Data:**
```json
{
  "mediaAssetId": "media-asset-id",
  "storageKey": "uploads/user-id/document.pdf",
  "contentType": "application/pdf"
}
```

### 4. TRANSCRIPT_AV (Optional)
**Queue:** `transcript`

Transcribes audio and video files using Whisper:
- **Audio Formats:** MP3, WAV, OGG, M4A
- **Video Formats:** MP4, AVI, MOV
- **Whisper Integration:** Uses Whisper.cpp CLI or API
- **Language Support:** Multiple languages with auto-detection
- **Confidence Scoring:** Provides transcription confidence scores

**Job Data:**
```json
{
  "mediaAssetId": "media-asset-id",
  "storageKey": "uploads/user-id/audio.mp3",
  "contentType": "audio/mpeg"
}
```

### 5. INDEX_OBJECT
**Queue:** `indexing`

Indexes objects and media assets for search:
- **Object Indexing:** Flattens object data with all related content
- **Media Indexing:** Indexes extracted text content from media assets
- **Meilisearch Integration:** Sends structured documents to search engine
- **Relationship Mapping:** Includes object relationships and tags

**Job Data:**
```json
{
  "type": "INDEX_OBJECT",
  "entityId": "object-or-media-id",
  "entityType": "object|media",
  "action": "UPDATE",
  "data": { "mediaAssetId": "...", "processed": true }
}
```

## Database Schema Updates

### MediaAsset Model
Added tracking fields:
```prisma
model MediaAsset {
  // ... existing fields
  lastExtractedAt DateTime?
  lastIndexedAt   DateTime?
  // ... rest of model
}
```

### Object Model
Added indexing tracking:
```prisma
model Object {
  // ... existing fields
  lastIndexedAt DateTime?
  // ... rest of model
}
```

## Configuration

### Environment Variables

**Web App:**
```env
MINIO_ENDPOINT=localhost
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=kuya-art
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=redis
```

**Worker:**
```env
MINIO_ENDPOINT=minio
MINIO_PORT=9000
MINIO_ACCESS_KEY=minioadmin
MINIO_SECRET_KEY=minioadmin
MINIO_BUCKET=kuya-art
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=redis
MEILISEARCH_URL=http://meilisearch:7700
MEILISEARCH_KEY=masterKey
TIKA_URL=http://tika:9998
TESSERACT_API_URL=http://tesseract:8080  # Optional
WHISPER_API_URL=http://whisper:8080      # Optional
```

## Usage Example

### Client-Side Upload
```typescript
import { UploadComponent } from '@/components/upload-component'

function MyPage() {
  return (
    <div>
      <h1>Upload Media</h1>
      <UploadComponent objectId="optional-object-id" />
    </div>
  )
}
```

### Programmatic Upload
```typescript
// 1. Get presigned URL
const presignedResponse = await fetch('/api/upload/presigned-url', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    fileName: file.name,
    fileSize: file.size,
    contentType: file.type,
    objectId: 'optional-object-id'
  })
})

const { presignedUrl, key } = await presignedResponse.json()

// 2. Upload to MinIO
await fetch(presignedUrl, {
  method: 'PUT',
  body: file,
  headers: { 'Content-Type': file.type }
})

// 3. Register asset
const registerResponse = await fetch('/api/upload/register', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    key,
    fileName: file.name,
    fileSize: file.size,
    contentType: file.type,
    objectId: 'optional-object-id'
  })
})

const { mediaAsset } = await registerResponse.json()
```

## Processing Pipeline

1. **Upload:** Client uploads file directly to MinIO using presigned URL
2. **Registration:** Asset is registered in database and MEDIA_PROCESS job is queued
3. **Media Processing:** Thumbnails generated, metadata extracted, text detection performed
4. **Content Extraction:** Based on file type:
   - Images with text → OCR_IMAGE job
   - Documents → EXTRACT_DOC job  
   - Audio/Video → TRANSCRIPT_AV job
5. **Indexing:** INDEX_OBJECT job updates search index with all extracted content
6. **Completion:** All processing complete, asset ready for use

## Error Handling

- **Retry Logic:** All jobs have exponential backoff retry (3 attempts)
- **Idempotency:** Jobs can be safely retried without side effects
- **Error Logging:** Comprehensive error logging for debugging
- **Graceful Degradation:** System continues working even if some services fail

## Monitoring

- **Job Status:** BullMQ provides job status tracking
- **Processing Times:** Timestamps track processing duration
- **Error Rates:** Failed jobs are logged and can be monitored
- **Queue Health:** Redis provides queue metrics

## Security

- **Presigned URLs:** Time-limited, secure upload URLs
- **Access Control:** User authentication required for all operations
- **File Validation:** Content type and size validation
- **Storage Isolation:** User-specific storage paths
