import { Queue } from 'bullmq'
import { Redis } from 'ioredis'

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
})

export const metadataQueue = new Queue('metadata', {
  connection: redis,
  defaultJobOptions: {
    removeOnComplete: 10,
    removeOnFail: 5,
  },
})

export interface MetadataJobData {
  artworkId: string
  filePath: string
}

export async function addMetadataJob(data: MetadataJobData) {
  return metadataQueue.add('extract-metadata', data)
}
