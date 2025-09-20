import { PrismaClient } from '@kuya-art/db'
import {
  SearchAdapter,
  SearchDocument,
  SearchQuery,
  SearchResult,
  SearchBackend
} from '@kuya-art/types'
import { createSearchAdapter } from './search-adapter'

export class SearchService {
  private adapter: SearchAdapter
  private prisma: PrismaClient

  constructor(prisma: PrismaClient) {
    this.adapter = createSearchAdapter()
    this.prisma = prisma
  }

  // Initialize search indexes
  async initialize(): Promise<void> {
    try {
      await this.adapter.initializeIndexes()
      console.log('Search service initialized successfully')
    } catch (error) {
      console.error('Failed to initialize search service:', error)
      throw error
    }
  }

  // Health check
  async healthCheck(): Promise<boolean> {
    return this.adapter.healthCheck()
  }

  // Switch backend at runtime
  switchBackend(backend: SearchBackend): void {
    this.adapter.switchBackend(backend)
    console.log(`Switched search backend to: ${backend}`)
  }

  getCurrentBackend(): SearchBackend {
    return this.adapter.getCurrentBackend()
  }

  // Object search
  async searchObjects(query: SearchQuery): Promise<SearchResult> {
    const indexName = this.getIndexName('objects')
    
    // Add ACL filtering for objects
    if (!query.aclFilter) {
      query.aclFilter = {
        visibility: ['PUBLIC']
      }
    }

    return this.adapter.queryWithWeights(indexName, query)
  }

  // Media search
  async searchMedia(query: SearchQuery): Promise<SearchResult> {
    const indexName = this.getIndexName('media')
    
    // Add ACL filtering for media (through object access)
    if (!query.aclFilter) {
      query.aclFilter = {
        visibility: ['PUBLIC']
      }
    }

    return this.adapter.queryWithWeights(indexName, query)
  }

  // Comments search
  async searchComments(query: SearchQuery): Promise<SearchResult> {
    const indexName = this.getIndexName('comments')
    
    // Add ACL filtering for comments (through object access)
    if (!query.aclFilter) {
      query.aclFilter = {
        visibility: ['PUBLIC']
      }
    }

    return this.adapter.queryWithWeights(indexName, query)
  }

  // Tags search
  async searchTags(query: SearchQuery): Promise<SearchResult> {
    const indexName = this.getIndexName('tags')
    return this.adapter.queryWithWeights(indexName, query)
  }

  // Global search across all entities
  async globalSearch(query: SearchQuery): Promise<{
    objects: SearchResult
    media: SearchResult
    comments: SearchResult
    tags: SearchResult
  }> {
    const [objects, media, comments, tags] = await Promise.all([
      this.searchObjects(query),
      this.searchMedia(query),
      this.searchComments(query),
      this.searchTags(query)
    ])

    return { objects, media, comments, tags }
  }

  // Index operations
  async indexObject(objectId: string): Promise<void> {
    const object = await this.prisma.object.findUnique({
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

    const searchDoc: SearchDocument = {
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

    const indexName = this.getIndexName('objects')
    await this.adapter.upsert(indexName, [searchDoc])
  }

  async indexMediaAsset(mediaAssetId: string): Promise<void> {
    const mediaAsset = await this.prisma.mediaAsset.findUnique({
      where: { id: mediaAssetId },
      include: { object: true }
    })

    if (!mediaAsset) {
      throw new Error(`Media asset not found: ${mediaAssetId}`)
    }

    const searchDoc: SearchDocument = {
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
      owner_id: mediaAsset.object?.ownerId,
      visibility: mediaAsset.object?.visibility,
    }

    const indexName = this.getIndexName('media')
    await this.adapter.upsert(indexName, [searchDoc])
  }

  async indexComment(commentId: string): Promise<void> {
    const comment = await this.prisma.comment.findUnique({
      where: { id: commentId },
      include: {
        author: true,
        object: true,
        relation: true
      }
    })

    if (!comment) {
      throw new Error(`Comment not found: ${commentId}`)
    }

    const searchDoc: SearchDocument = {
      id: comment.id,
      type: 'comment',
      body: comment.body,
      author_id: comment.authorId,
      author_name: comment.author.name || comment.author.email,
      created_at: comment.createdAt,
      updated_at: comment.updatedAt,
      
      // Object/relation reference
      object_id: comment.objectId,
      relation_id: comment.relationId,
      object_title: comment.object?.title,
      owner_id: comment.object?.ownerId,
      visibility: comment.object?.visibility,
    }

    const indexName = this.getIndexName('comments')
    await this.adapter.upsert(indexName, [searchDoc])
  }

  async indexTag(tagId: string): Promise<void> {
    const tag = await this.prisma.tag.findUnique({
      where: { id: tagId }
    })

    if (!tag) {
      throw new Error(`Tag not found: ${tagId}`)
    }

    const searchDoc: SearchDocument = {
      id: tag.id,
      type: 'tag',
      name: tag.name,
      description: tag.description,
      color: tag.color,
      created_at: tag.createdAt,
      updated_at: tag.updatedAt,
    }

    const indexName = this.getIndexName('tags')
    await this.adapter.upsert(indexName, [searchDoc])
  }

  // Delete operations
  async deleteObject(objectId: string): Promise<void> {
    const indexName = this.getIndexName('objects')
    await this.adapter.delete(indexName, objectId)
  }

  async deleteMediaAsset(mediaAssetId: string): Promise<void> {
    const indexName = this.getIndexName('media')
    await this.adapter.delete(indexName, mediaAssetId)
  }

  async deleteComment(commentId: string): Promise<void> {
    const indexName = this.getIndexName('comments')
    await this.adapter.delete(indexName, commentId)
  }

  async deleteTag(tagId: string): Promise<void> {
    const indexName = this.getIndexName('tags')
    await this.adapter.delete(indexName, tagId)
  }

  // Bulk operations
  async reindexAll(): Promise<void> {
    console.log('Starting full reindex...')
    
    // Get all entities
    const [objects, mediaAssets, comments, tags] = await Promise.all([
      this.prisma.object.findMany(),
      this.prisma.mediaAsset.findMany(),
      this.prisma.comment.findMany(),
      this.prisma.tag.findMany()
    ])

    // Index in batches
    const batchSize = 100
    
    // Index objects
    for (let i = 0; i < objects.length; i += batchSize) {
      const batch = objects.slice(i, i + batchSize)
      await Promise.all(batch.map(obj => this.indexObject(obj.id)))
      console.log(`Indexed objects ${i + 1}-${Math.min(i + batchSize, objects.length)} of ${objects.length}`)
    }

    // Index media assets
    for (let i = 0; i < mediaAssets.length; i += batchSize) {
      const batch = mediaAssets.slice(i, i + batchSize)
      await Promise.all(batch.map(asset => this.indexMediaAsset(asset.id)))
      console.log(`Indexed media assets ${i + 1}-${Math.min(i + batchSize, mediaAssets.length)} of ${mediaAssets.length}`)
    }

    // Index comments
    for (let i = 0; i < comments.length; i += batchSize) {
      const batch = comments.slice(i, i + batchSize)
      await Promise.all(batch.map(comment => this.indexComment(comment.id)))
      console.log(`Indexed comments ${i + 1}-${Math.min(i + batchSize, comments.length)} of ${comments.length}`)
    }

    // Index tags
    for (let i = 0; i < tags.length; i += batchSize) {
      const batch = tags.slice(i, i + batchSize)
      await Promise.all(batch.map(tag => this.indexTag(tag.id)))
      console.log(`Indexed tags ${i + 1}-${Math.min(i + batchSize, tags.length)} of ${tags.length}`)
    }

    console.log('Full reindex completed')
  }

  private getIndexName(entityType: 'objects' | 'media' | 'comments' | 'tags'): string {
    const config = this.adapter.getConfig()
    const backend = this.adapter.getCurrentBackend()
    
    if (backend === 'meilisearch' && config.meilisearch) {
      return config.meilisearch.indexes[entityType]
    } else if (backend === 'opensearch' && config.opensearch) {
      return config.opensearch.indexes[entityType]
    }
    
    return entityType // fallback
  }
}

// Singleton instance
let searchServiceInstance: SearchService | null = null

export function getSearchService(prisma: PrismaClient): SearchService {
  if (!searchServiceInstance) {
    searchServiceInstance = new SearchService(prisma)
  }
  return searchServiceInstance
}
