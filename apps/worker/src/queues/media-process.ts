import { Queue, Worker } from 'bullmq'
import { Redis } from 'ioredis'
import { prisma } from '@kuya-art/db'
import { minioClient, BUCKET_NAME } from '../lib/minio'
import { ocrQueue } from './ocr'
import { extractDocQueue } from './extract-doc'
import { transcriptQueue } from './transcript'
import { indexingQueue } from './indexing'
import { processMedia } from '../processors/media-processor'

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
})

export const mediaProcessQueue = new Queue('media-process', {
  connection: redis,
  defaultJobOptions: {
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
    removeOnComplete: 10,
    removeOnFail: 5,
  },
})

export const mediaProcessWorker = new Worker('media-process', async (job) => {
  const { mediaAssetId, storageKey, contentType, fileName } = job.data
  
  console.log(`Processing media asset: ${mediaAssetId}`)
  
  try {
    // Get media asset from database
    const mediaAsset = await prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId },
      include: { object: true }
    })

    if (!mediaAsset) {
      throw new Error(`Media asset not found: ${mediaAssetId}`)
    }

    // Download file from MinIO
    const fileStream = await minioClient.getObject(BUCKET_NAME, storageKey)
    const chunks: Buffer[] = []
    
    for await (const chunk of fileStream) {
      chunks.push(chunk)
    }
    
    const fileBuffer = Buffer.concat(chunks)

    // Process the media
    const result = await processMedia(fileBuffer, contentType, fileName)

    // Update media asset with results
    const updateData: any = {
      lastExtractedAt: new Date(),
    }

    if (result.metadata) {
      updateData.metadata = {
        ...(mediaAsset.metadata as any || {}),
        ...result.metadata,
        processedAt: new Date().toISOString(),
      }
    }

    if (result.thumbnails) {
      updateData.thumbUrls = result.thumbnails
    }

    await prisma.mediaAsset.update({
      where: { id: mediaAssetId },
      data: updateData,
    })

    // Queue additional processing jobs based on content type
    if (contentType.startsWith('image/')) {
      // Check if image looks like it contains text (basic heuristic)
      if (result.metadata?.hasText || await looksLikeTextImage(fileBuffer)) {
        await ocrQueue.add('ocr-image', {
          mediaAssetId,
          storageKey,
          contentType,
        })
      }
    } else if (contentType.includes('pdf') || contentType.includes('document')) {
      await extractDocQueue.add('extract-document', {
        mediaAssetId,
        storageKey,
        contentType,
      })
    } else if (contentType.startsWith('audio/') || contentType.startsWith('video/')) {
      await transcriptQueue.add('transcript-av', {
        mediaAssetId,
        storageKey,
        contentType,
      })
    }

    // Queue indexing job
    await indexingQueue.add('index-object', {
      type: 'INDEX_OBJECT',
      entityId: mediaAsset.objectId || mediaAssetId,
      entityType: mediaAsset.objectId ? 'object' : 'media',
      action: 'UPDATE',
      data: { mediaAssetId, processed: true },
    })

    console.log(`Successfully processed media asset: ${mediaAssetId}`)
  } catch (error) {
    console.error(`Failed to process media asset ${mediaAssetId}:`, error)
    throw error
  }
}, { connection: redis })

// Simple heuristic to detect if an image might contain text
async function looksLikeTextImage(buffer: Buffer): Promise<boolean> {
  // This is a basic heuristic - in production you might want to use
  // more sophisticated image analysis or ML models
  try {
    const sharp = require('sharp')
    const metadata = await sharp(buffer).metadata()
    
    // Check if image has high contrast (common in text images)
    // This is a very basic check - you might want to implement
    // more sophisticated text detection
    return metadata.width > 200 && metadata.height > 200
  } catch (error) {
    console.warn('Could not analyze image for text detection:', error)
    return false
  }
}
