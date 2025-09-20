import { Worker } from 'bullmq'
import { Redis } from 'ioredis'
import { mediaProcessWorker } from './queues/media-process'
import { ocrWorker } from './queues/ocr'
import { extractDocWorker } from './queues/extract-doc'
import { transcriptWorker } from './queues/transcript'
import { indexingWorker } from './queues/indexing'
import { initializeMeilisearchIndexes } from './lib/meilisearch'
import { getSearchService } from './lib/search/search-service'
import { prisma } from '@kuya-art/db'

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
})

// Create workers for each queue
const workers = [
  mediaProcessWorker,
  ocrWorker,
  extractDocWorker,
  transcriptWorker,
  indexingWorker,
]

// Initialize search service and indexes
async function initializeSearch() {
  try {
    // Initialize legacy MeiliSearch indexes for backward compatibility
    await initializeMeilisearchIndexes()
    
    // Initialize new search service
    const searchService = getSearchService(prisma)
    await searchService.initialize()
    
    console.log('Worker started successfully with queues:')
    console.log('- Media Processing (thumbnails, metadata)')
    console.log('- OCR (text extraction from images)')
    console.log('- Document Extraction (Tika integration)')
    console.log('- Transcription (Whisper integration)')
    console.log('- Indexing (Search adapter integration)')
    console.log(`- Search Backend: ${searchService.getCurrentBackend()}`)
  } catch (error) {
    console.error('Failed to initialize search service:', error)
    process.exit(1)
  }
}

initializeSearch()

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('Received SIGTERM, shutting down gracefully...')
  await Promise.all(workers.map(worker => worker.close()))
  await redis.quit()
  process.exit(0)
})

process.on('SIGINT', async () => {
  console.log('Received SIGINT, shutting down gracefully...')
  await Promise.all(workers.map(worker => worker.close()))
  await redis.quit()
  process.exit(0)
})
