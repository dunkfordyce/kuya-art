import { Queue } from 'bullmq'
import { Redis } from 'ioredis'

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
})

export const thumbnailQueue = new Queue('thumbnail', {
  connection: redis,
  defaultJobOptions: {
    removeOnComplete: 10,
    removeOnFail: 5,
  },
})

export interface ThumbnailJobData {
  artworkId: string
  filePath: string
  outputPath: string
  width: number
  height: number
}

export async function addThumbnailJob(data: ThumbnailJobData) {
  return thumbnailQueue.add('generate-thumbnail', data)
}
