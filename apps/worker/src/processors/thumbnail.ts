import sharp from 'sharp'
import { Job } from 'bullmq'
import { ThumbnailJobData } from '../queues/thumbnail'
import { prisma } from '@kuya-art/db'

export async function processThumbnail(job: Job<ThumbnailJobData>) {
  const { artworkId, filePath, outputPath, width, height } = job.data

  try {
    await job.updateProgress(10)

    // Generate thumbnail using sharp
    await sharp(filePath)
      .resize(width, height, {
        fit: 'inside',
        withoutEnlargement: true,
      })
      .jpeg({ quality: 80 })
      .toFile(outputPath)

    await job.updateProgress(80)

    // Update artwork record with thumbnail info
    await prisma.artwork.update({
      where: { id: artworkId },
      data: {
        metadata: {
          thumbnail: {
            path: outputPath,
            width,
            height,
          },
        },
      },
    })

    await job.updateProgress(100)

    return { success: true, outputPath }
  } catch (error) {
    console.error('Thumbnail generation failed:', error)
    throw error
  }
}
