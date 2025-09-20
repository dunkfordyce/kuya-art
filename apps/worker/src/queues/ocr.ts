import { Queue, Worker } from 'bullmq'
import { Redis } from 'ioredis'
import { prisma } from '@kuya-art/db'
import { minioClient, BUCKET_NAME } from '../lib/minio'
import { processOCR } from '../processors/ocr'

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
})

export const ocrQueue = new Queue('ocr', {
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

export const ocrWorker = new Worker('ocr', async (job) => {
  const { mediaAssetId, storageKey, contentType } = job.data
  
  console.log(`Processing OCR for media asset: ${mediaAssetId}`)
  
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

    // Process OCR
    const ocrResult = await processOCR(fileBuffer, contentType)

    // Update media asset with OCR results
    await prisma.mediaAsset.update({
      where: { id: mediaAssetId },
      data: {
        ocrText: ocrResult.text,
        language: ocrResult.language,
        lastExtractedAt: new Date(),
        metadata: {
          ...(mediaAsset.metadata as any || {}),
          ocr: {
            confidence: ocrResult.confidence,
            processedAt: new Date().toISOString(),
            method: ocrResult.method,
          },
        },
      },
    })

    console.log(`Successfully processed OCR for media asset: ${mediaAssetId}`)
  } catch (error) {
    console.error(`Failed to process OCR for media asset ${mediaAssetId}:`, error)
    throw error
  }
}, { connection: redis })