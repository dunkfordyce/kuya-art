import sharp from 'sharp'
import exiftool from 'exiftool-vendored'
import { promises as fs } from 'fs'
import path from 'path'
import os from 'os'

export interface MediaProcessingResult {
  metadata?: any
  thumbnails?: {
    small: string
    medium: string
    large: string
  }
  hasText?: boolean
}

export async function processMedia(
  fileBuffer: Buffer,
  contentType: string,
  fileName: string
): Promise<MediaProcessingResult> {
  const result: MediaProcessingResult = {}

  try {
    if (contentType.startsWith('image/')) {
      return await processImage(fileBuffer, contentType, fileName)
    } else {
      // For non-image files, just extract basic metadata
      return await extractBasicMetadata(fileBuffer, contentType, fileName)
    }
  } catch (error) {
    console.error('Error processing media:', error)
    throw error
  }
}

async function processImage(
  fileBuffer: Buffer,
  contentType: string,
  fileName: string
): Promise<MediaProcessingResult> {
  const result: MediaProcessingResult = {}
  const tempDir = os.tmpdir()
  const tempFile = path.join(tempDir, `temp-${Date.now()}-${fileName}`)

  try {
    // Write buffer to temporary file for exiftool
    await fs.writeFile(tempFile, fileBuffer)

    // Extract metadata using exiftool
    const exifData = await exiftool.read(tempFile)
    result.metadata = {
      fileName,
      contentType,
      fileSize: fileBuffer.length,
      exif: exifData,
      dimensions: {
        width: exifData.ImageWidth || exifData.ExifImageWidth,
        height: exifData.ImageHeight || exifData.ExifImageHeight,
      },
      camera: {
        make: exifData.Make,
        model: exifData.Model,
        lens: exifData.LensModel,
      },
      capture: {
        dateTime: exifData.DateTimeOriginal || exifData.DateTime,
        gps: exifData.GPSLatitude && exifData.GPSLongitude ? {
          latitude: exifData.GPSLatitude,
          longitude: exifData.GPSLongitude,
        } : null,
      },
      technical: {
        iso: exifData.ISO,
        aperture: exifData.FNumber,
        shutterSpeed: exifData.ShutterSpeedValue,
        focalLength: exifData.FocalLength,
        flash: exifData.Flash,
      },
    }

    // Generate WebP thumbnails using Sharp
    const image = sharp(fileBuffer)
    const metadata = await image.metadata()

    if (metadata.width && metadata.height) {
      const thumbnails: any = {}

      // Small thumbnail (150px max)
      const smallBuffer = await image
        .resize(150, 150, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 80 })
        .toBuffer()
      
      thumbnails.small = `data:image/webp;base64,${smallBuffer.toString('base64')}`

      // Medium thumbnail (400px max)
      const mediumBuffer = await image
        .resize(400, 400, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 85 })
        .toBuffer()
      
      thumbnails.medium = `data:image/webp;base64,${mediumBuffer.toString('base64')}`

      // Large thumbnail (800px max)
      const largeBuffer = await image
        .resize(800, 800, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 90 })
        .toBuffer()
      
      thumbnails.large = `data:image/webp;base64,${largeBuffer.toString('base64')}`

      result.thumbnails = thumbnails

      // Basic text detection heuristic
      // Check if image has high contrast and specific characteristics
      const stats = await image.stats()
      const avgChannel = (stats.channels[0]?.mean || 0 + stats.channels[1]?.mean || 0 + stats.channels[2]?.mean || 0) / 3
      const contrast = Math.max(...stats.channels.map(c => c.stdev || 0))
      
      // Simple heuristic: high contrast and not too dark/bright might indicate text
      result.hasText = contrast > 30 && avgChannel > 50 && avgChannel < 200
    }

    return result
  } finally {
    // Clean up temporary file
    try {
      await fs.unlink(tempFile)
    } catch (error) {
      console.warn('Could not delete temporary file:', error)
    }
  }
}

async function extractBasicMetadata(
  fileBuffer: Buffer,
  contentType: string,
  fileName: string
): Promise<MediaProcessingResult> {
  return {
    metadata: {
      fileName,
      contentType,
      fileSize: fileBuffer.length,
      processedAt: new Date().toISOString(),
    },
  }
}
