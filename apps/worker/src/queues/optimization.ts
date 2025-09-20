import { Queue } from 'bullmq'
import { Redis } from 'ioredis'

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
})

export const optimizationQueue = new Queue('optimization', {
  connection: redis,
  defaultJobOptions: {
    removeOnComplete: 10,
    removeOnFail: 5,
  },
})

export interface OptimizationJobData {
  artworkId: string
  filePath: string
  outputPath: string
  quality: number
  format: 'jpeg' | 'webp' | 'avif'
}

export async function addOptimizationJob(data: OptimizationJobData) {
  return optimizationQueue.add('optimize-image', data)
}
