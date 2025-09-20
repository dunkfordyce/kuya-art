import { exiftool } from 'exiftool-vendored'
import { Job } from 'bullmq'
import { MetadataJobData } from '../queues/metadata'
import { prisma } from '@kuya-art/db'

export async function processMetadata(job: Job<MetadataJobData>) {
  const { artworkId, filePath } = job.data

  try {
    await job.updateProgress(10)

    // Extract metadata using exiftool
    const metadata = await exiftool.read(filePath)

    await job.updateProgress(80)

    // Update artwork record with metadata
    await prisma.artwork.update({
      where: { id: artworkId },
      data: {
        metadata: {
          exif: metadata,
          extractedAt: new Date().toISOString(),
        },
      },
    })

    await job.updateProgress(100)

    return { success: true, metadata }
  } catch (error) {
    console.error('Metadata extraction failed:', error)
    throw error
  }
}
