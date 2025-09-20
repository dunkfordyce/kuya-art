import sharp from 'sharp'
import { Job } from 'bullmq'
import { OptimizationJobData } from '../queues/optimization'
import { prisma } from '@kuya-art/db'

export async function processOptimization(job: Job<OptimizationJobData>) {
  const { artworkId, filePath, outputPath, quality, format } = job.data

  try {
    await job.updateProgress(10)

    let sharpInstance = sharp(filePath)

    // Apply optimization based on format
    switch (format) {
      case 'jpeg':
        sharpInstance = sharpInstance.jpeg({ quality })
        break
      case 'webp':
        sharpInstance = sharpInstance.webp({ quality })
        break
      case 'avif':
        sharpInstance = sharpInstance.avif({ quality })
        break
    }

    // Save optimized image
    await sharpInstance.toFile(outputPath)

    await job.updateProgress(80)

    // Get optimized image info
    const info = await sharp(outputPath).metadata()

    // Update artwork record with optimization info
    await prisma.artwork.update({
      where: { id: artworkId },
      data: {
        metadata: {
          optimized: {
            path: outputPath,
            format,
            quality,
            size: info.size,
            width: info.width,
            height: info.height,
            optimizedAt: new Date().toISOString(),
          },
        },
      },
    })

    await job.updateProgress(100)

    return { success: true, outputPath, info }
  } catch (error) {
    console.error('Image optimization failed:', error)
    throw error
  }
}
