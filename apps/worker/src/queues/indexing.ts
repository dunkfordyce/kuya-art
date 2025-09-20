import { Queue, Worker } from 'bullmq'
import { Redis } from 'ioredis'
import { prisma } from '@kuya-art/db'
import { IndexingJobType } from '@kuya-art/types'
import { meilisearchClient } from '../lib/meilisearch'
import { getSearchService } from '../lib/search/search-service'

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
})

export const indexingQueue = new Queue('indexing', {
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

export const indexingWorker = new Worker('indexing', async (job) => {
  const { type, entityId, entityType, action, data } = job.data
  
  console.log(`Processing indexing job: ${type} ${action} ${entityType} ${entityId}`)
  
  try {
    const searchService = getSearchService(prisma)
    
    switch (type) {
      case 'INDEX_OBJECT':
        await processIndexObject(entityId, entityType, action, data)
        break
      case 'OBJECT_INDEX':
        await processObjectIndexWithSearchService(searchService, entityId, action, data)
        break
      case 'RELATION_INDEX':
        await processRelationIndex(entityId, action, data)
        break
      case 'MEDIA_INDEX':
        await processMediaIndexWithSearchService(searchService, entityId, action, data)
        break
      case 'COMMENT_INDEX':
        await processCommentIndexWithSearchService(searchService, entityId, action, data)
        break
      case 'SUGGESTION_INDEX':
        await processSuggestionIndex(entityId, action, data)
        break
      case 'VERSION_INDEX':
        await processVersionIndex(entityId, action, data)
        break
      case 'TAG_INDEX':
        await processTagIndexWithSearchService(searchService, entityId, action, data)
        break
      case 'SEARCH_INDEX':
        await processSearchIndex(entityId, entityType, action, data)
        break
      default:
        console.warn(`Unknown indexing job type: ${type}`)
    }
    
    console.log(`Successfully processed indexing job: ${type} ${action} ${entityType} ${entityId}`)
  } catch (error) {
    console.error(`Failed to process indexing job: ${type} ${action} ${entityType} ${entityId}`, error)
    throw error
  }
}, { connection: redis })

// Indexing processors
async function processIndexObject(entityId: string, entityType: string, action: string, data: any) {
  console.log(`Indexing ${entityType} ${entityId} with action ${action}`)
  
  try {
    if (entityType === 'object') {
      await indexObject(entityId, action, data)
    } else if (entityType === 'media') {
      await indexMediaAsset(entityId, action, data)
    }
    
    // Update last indexed timestamp
    if (entityType === 'object') {
      await prisma.object.update({
        where: { id: entityId },
        data: { lastIndexedAt: new Date() }
      })
    } else if (entityType === 'media') {
      await prisma.mediaAsset.update({
        where: { id: entityId },
        data: { lastIndexedAt: new Date() }
      })
    }
  } catch (error) {
    console.error(`Failed to index ${entityType} ${entityId}:`, error)
    throw error
  }
}

async function indexObject(objectId: string, action: string, data: any) {
  // Get object with all related data
  const object = await prisma.object.findUnique({
    where: { id: objectId },
    include: {
      mediaAssets: true,
      comments: true,
      objectTags: {
        include: { tag: true }
      },
      outgoingRelations: {
        include: { toObject: true }
      },
      incomingRelations: {
        include: { fromObject: true }
      }
    }
  })

  if (!object) {
    throw new Error(`Object not found: ${objectId}`)
  }

  // Flatten object data for search indexing
  const searchDoc = {
    id: object.id,
    type: 'object',
    title: object.title,
    summary: object.summary,
    type_category: object.type,
    visibility: object.visibility,
    year: object.year,
    location: object.location,
    medium: object.medium,
    style: object.style,
    owner_id: object.ownerId,
    created_at: object.createdAt,
    updated_at: object.updatedAt,
    
    // Flattened text content
    text_content: [
      object.title,
      object.summary,
      ...object.mediaAssets.map(asset => [
        asset.extractedText,
        asset.ocrText,
        asset.transcriptText
      ].filter(Boolean)).flat(),
      ...object.comments.map(comment => comment.body),
      ...object.objectTags.map(ot => ot.tag.name),
    ].filter(Boolean).join(' '),
    
    // Related objects
    related_objects: [
      ...object.outgoingRelations.map(rel => ({
        id: rel.toObject.id,
        title: rel.toObject.title,
        type: rel.type
      })),
      ...object.incomingRelations.map(rel => ({
        id: rel.fromObject.id,
        title: rel.fromObject.title,
        type: rel.type
      }))
    ],
    
    // Media assets summary
    media_count: object.mediaAssets.length,
    media_types: [...new Set(object.mediaAssets.map(asset => asset.kind))],
    
    // Tags
    tags: object.objectTags.map(ot => ot.tag.name),
  }

  // Send to Meilisearch
  console.log(`Indexing object document:`, searchDoc)
  
  try {
    await meilisearchClient.index('objects').addDocuments([searchDoc])
    console.log(`Successfully indexed object ${objectId} in Meilisearch`)
  } catch (error) {
    console.error(`Failed to index object ${objectId} in Meilisearch:`, error)
    throw error
  }
}

async function indexMediaAsset(mediaAssetId: string, action: string, data: any) {
  const mediaAsset = await prisma.mediaAsset.findUnique({
    where: { id: mediaAssetId },
    include: { object: true }
  })

  if (!mediaAsset) {
    throw new Error(`Media asset not found: ${mediaAssetId}`)
  }

  const searchDoc = {
    id: mediaAsset.id,
    type: 'media',
    kind: mediaAsset.kind,
    storage_key: mediaAsset.storageKey,
    language: mediaAsset.language,
    created_at: mediaAsset.createdAt,
    updated_at: mediaAsset.updatedAt,
    
    // Text content
    text_content: [
      mediaAsset.extractedText,
      mediaAsset.ocrText,
      mediaAsset.transcriptText
    ].filter(Boolean).join(' '),
    
    // Object reference
    object_id: mediaAsset.objectId,
    object_title: mediaAsset.object?.title,
    object_type: mediaAsset.object?.type,
  }

  console.log(`Indexing media asset document:`, searchDoc)
  
  try {
    await meilisearchClient.index('media').addDocuments([searchDoc])
    console.log(`Successfully indexed media asset ${mediaAssetId} in Meilisearch`)
  } catch (error) {
    console.error(`Failed to index media asset ${mediaAssetId} in Meilisearch:`, error)
    throw error
  }
}

async function processObjectIndex(entityId: string, action: string, data: any) {
  // Legacy function for backward compatibility
  await processIndexObject(entityId, 'object', action, data)
}

async function processRelationIndex(entityId: string, action: string, data: any) {
  console.log(`Indexing relation ${entityId} with action ${action}`)
  
  // Example: Update relationship graph
  // await graphDatabase.updateRelation(entityId, action, data)
}

async function processMediaIndex(entityId: string, action: string, data: any) {
  console.log(`Indexing media asset ${entityId} with action ${action}`)
  
  // Example: Update media search index
  // await searchEngine.index('media', entityId, data)
}

async function processCommentIndex(entityId: string, action: string, data: any) {
  console.log(`Indexing comment ${entityId} with action ${action}`)
  
  // Example: Update comment search index
  // await searchEngine.index('comments', entityId, data)
}

async function processSuggestionIndex(entityId: string, action: string, data: any) {
  console.log(`Indexing suggestion ${entityId} with action ${action}`)
  
  // Example: Update suggestion index
  // await searchEngine.index('suggestions', entityId, data)
}

async function processVersionIndex(entityId: string, action: string, data: any) {
  console.log(`Indexing version ${entityId} with action ${action}`)
  
  // Example: Update version history index
  // await searchEngine.index('versions', entityId, data)
}

async function processTagIndex(entityId: string, action: string, data: any) {
  console.log(`Indexing tag ${entityId} with action ${action}`)
  
  // Example: Update tag index
  // await searchEngine.index('tags', entityId, data)
}

async function processSearchIndex(entityId: string, entityType: string, action: string, data: any) {
  console.log(`Updating search index for ${entityType} ${entityId} with action ${action}`)
  
  // Example: Update global search index
  // await searchEngine.index(entityType, entityId, data)
}

// New search service-based indexing functions
async function processObjectIndexWithSearchService(searchService: any, objectId: string, action: string, data: any) {
  console.log(`Processing object index with search service: ${action} ${objectId}`)
  
  try {
    if (action === 'DELETE') {
      await searchService.deleteObject(objectId)
    } else {
      await searchService.indexObject(objectId)
    }
    console.log(`Successfully processed object index: ${action} ${objectId}`)
  } catch (error) {
    console.error(`Failed to process object index: ${action} ${objectId}`, error)
    throw error
  }
}

async function processMediaIndexWithSearchService(searchService: any, mediaAssetId: string, action: string, data: any) {
  console.log(`Processing media index with search service: ${action} ${mediaAssetId}`)
  
  try {
    if (action === 'DELETE') {
      await searchService.deleteMediaAsset(mediaAssetId)
    } else {
      await searchService.indexMediaAsset(mediaAssetId)
    }
    console.log(`Successfully processed media index: ${action} ${mediaAssetId}`)
  } catch (error) {
    console.error(`Failed to process media index: ${action} ${mediaAssetId}`, error)
    throw error
  }
}

async function processCommentIndexWithSearchService(searchService: any, commentId: string, action: string, data: any) {
  console.log(`Processing comment index with search service: ${action} ${commentId}`)
  
  try {
    if (action === 'DELETE') {
      await searchService.deleteComment(commentId)
    } else {
      await searchService.indexComment(commentId)
    }
    console.log(`Successfully processed comment index: ${action} ${commentId}`)
  } catch (error) {
    console.error(`Failed to process comment index: ${action} ${commentId}`, error)
    throw error
  }
}

async function processTagIndexWithSearchService(searchService: any, tagId: string, action: string, data: any) {
  console.log(`Processing tag index with search service: ${action} ${tagId}`)
  
  try {
    if (action === 'DELETE') {
      await searchService.deleteTag(tagId)
    } else {
      await searchService.indexTag(tagId)
    }
    console.log(`Successfully processed tag index: ${action} ${tagId}`)
  } catch (error) {
    console.error(`Failed to process tag index: ${action} ${tagId}`, error)
    throw error
  }
}
