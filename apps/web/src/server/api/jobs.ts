import { Queue } from 'bullmq'
import { CreateIndexingJob, IndexingJobType } from '@kuya-art/types'

// Redis connection configuration
const redisConnection = {
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
}

// Create indexing queue
const indexingQueue = new Queue('indexing', {
  connection: redisConnection,
})

/**
 * Publish an indexing job to BullMQ
 */
export async function publishIndexingJob(
  type: IndexingJobType,
  entityId: string,
  entityType: string,
  action: 'CREATE' | 'UPDATE' | 'DELETE',
  data?: Record<string, any>
): Promise<void> {
  try {
    await indexingQueue.add(
      'index-entity',
      {
        type,
        entityId,
        entityType,
        action,
        data,
        createdAt: new Date(),
      },
      {
        // Retry failed jobs up to 3 times
        attempts: 3,
        // Delay between retries
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        // Remove completed jobs after 24 hours
        removeOnComplete: 100,
        removeOnFail: 50,
      }
    )
  } catch (error) {
    console.error('Failed to publish indexing job:', error)
    // Don't throw - indexing failures shouldn't break the main operation
  }
}

/**
 * Publish multiple indexing jobs in batch
 */
export async function publishIndexingJobs(
  jobs: Array<{
    type: IndexingJobType
    entityId: string
    entityType: string
    action: 'CREATE' | 'UPDATE' | 'DELETE'
    data?: Record<string, any>
  }>
): Promise<void> {
  try {
    const jobData = jobs.map(job => ({
      name: 'index-entity',
      data: {
        ...job,
        createdAt: new Date(),
      },
      opts: {
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000,
        },
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    }))

    await indexingQueue.addBulk(jobData)
  } catch (error) {
    console.error('Failed to publish indexing jobs:', error)
  }
}

/**
 * Helper functions for common indexing scenarios
 */
export const indexingHelpers = {
  // Object indexing
  async indexObject(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', data?: any) {
    return publishIndexingJob('OBJECT_INDEX', entityId, 'object', action, data)
  },

  // Relation indexing
  async indexRelation(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', data?: any) {
    return publishIndexingJob('RELATION_INDEX', entityId, 'relation', action, data)
  },

  // Media asset indexing
  async indexMediaAsset(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', data?: any) {
    return publishIndexingJob('MEDIA_INDEX', entityId, 'media', action, data)
  },

  // Comment indexing
  async indexComment(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', data?: any) {
    return publishIndexingJob('COMMENT_INDEX', entityId, 'comment', action, data)
  },

  // Suggestion indexing
  async indexSuggestion(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', data?: any) {
    return publishIndexingJob('SUGGESTION_INDEX', entityId, 'suggestion', action, data)
  },

  // Version indexing
  async indexVersion(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', data?: any) {
    return publishIndexingJob('VERSION_INDEX', entityId, 'version', action, data)
  },

  // Tag indexing
  async indexTag(entityId: string, action: 'CREATE' | 'UPDATE' | 'DELETE', data?: any) {
    return publishIndexingJob('TAG_INDEX', entityId, 'tag', action, data)
  },

  // Search index update
  async updateSearchIndex(entityId: string, entityType: string, action: 'CREATE' | 'UPDATE' | 'DELETE', data?: any) {
    return publishIndexingJob('SEARCH_INDEX', entityId, entityType, action, data)
  },
}

/**
 * Clean up queue connections
 */
export async function closeQueues(): Promise<void> {
  await indexingQueue.close()
}
