import { Queue, Worker } from 'bullmq'
import { Redis } from 'ioredis'
import { prisma } from '@kuya-art/db'
import { minioClient, BUCKET_NAME } from '../lib/minio'
import { processDocumentExtraction } from '../processors/document-extractor'

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
})

export const extractDocQueue = new Queue('extract-doc', {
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

export const extractDocWorker = new Worker('extract-doc', async (job) => {
  const { mediaAssetId, storageKey, contentType } = job.data
  
  console.log(`Processing document extraction for media asset: ${mediaAssetId}`)
  
  try {
    // Get media asset from database
    const mediaAsset = await prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId }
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

    // Process document extraction
    const extractionResult = await processDocumentExtraction(fileBuffer, contentType)

    // Update media asset with extraction results
    await prisma.mediaAsset.update({
      where: { id: mediaAssetId },
      data: {
        extractedText: extractionResult.text,
        language: extractionResult.language,
        lastExtractedAt: new Date(),
        metadata: {
          ...(mediaAsset.metadata as any || {}),
          extraction: {
            method: extractionResult.method,
            processedAt: new Date().toISOString(),
            metadata: extractionResult.metadata,
          },
        },
      },
    })

    console.log(`Successfully processed document extraction for media asset: ${mediaAssetId}`)
  } catch (error) {
    console.error(`Failed to process document extraction for media asset ${mediaAssetId}:`, error)
    throw error
  }
}, { connection: redis })
