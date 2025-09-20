import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { prisma } from '@kuya-art/db'
import { minioClient, BUCKET_NAME } from '@/lib/minio'
import { z } from 'zod'
import { Queue } from 'bullmq'
import { Redis } from 'ioredis'

const redis = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
})

const mediaProcessQueue = new Queue('media-process', { connection: redis })

const RegisterAssetSchema = z.object({
  key: z.string().min(1),
  fileName: z.string().min(1),
  fileSize: z.number().min(1),
  contentType: z.string().min(1),
  objectId: z.string().optional(),
})

// Helper function to determine media kind from content type
function getMediaKindFromContentType(contentType: string): 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT' | 'ARCHIVE' | 'OTHER' {
  if (contentType.startsWith('image/')) return 'IMAGE'
  if (contentType.startsWith('video/')) return 'VIDEO'
  if (contentType.startsWith('audio/')) return 'AUDIO'
  if (contentType.includes('pdf') || contentType.includes('document') || contentType.includes('text')) return 'DOCUMENT'
  if (contentType.includes('zip') || contentType.includes('rar') || contentType.includes('tar')) return 'ARCHIVE'
  return 'OTHER'
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { key, fileName, fileSize, contentType, objectId } = RegisterAssetSchema.parse(body)

    // Verify the file exists in MinIO
    try {
      await minioClient.statObject(BUCKET_NAME, key)
    } catch (error) {
      return NextResponse.json(
        { error: 'File not found in storage' },
        { status: 404 }
      )
    }

    // If objectId is provided, verify user has access to it
    if (objectId) {
      const object = await prisma.object.findUnique({
        where: { id: objectId },
        select: { id: true, ownerId: true, visibility: true }
      })

      if (!object) {
        return NextResponse.json(
          { error: 'Object not found' },
          { status: 404 }
        )
      }

      // Check if user owns the object or if it's public
      if (object.ownerId !== session.user.id && object.visibility !== 'PUBLIC') {
        return NextResponse.json(
          { error: 'Access denied' },
          { status: 403 }
        )
      }
    }

    // Create media asset record
    const mediaAsset = await prisma.mediaAsset.create({
      data: {
        objectId,
        kind: getMediaKindFromContentType(contentType),
        storageKey: key,
        metadata: {
          fileName,
          fileSize,
          contentType,
          uploadedAt: new Date().toISOString(),
          uploadedBy: session.user.id,
        },
      },
      include: {
        object: {
          select: { id: true, title: true, type: true, slug: true }
        }
      }
    })

    // Queue media processing job
    await mediaProcessQueue.add('process-media', {
      mediaAssetId: mediaAsset.id,
      storageKey: key,
      contentType,
      fileName,
    }, {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 2000,
      },
      removeOnComplete: 10,
      removeOnFail: 5,
    })

    return NextResponse.json({
      mediaAsset,
      message: 'Asset registered successfully',
    })
  } catch (error) {
    console.error('Error registering asset:', error)
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request data', details: error.errors },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to register asset' },
      { status: 500 }
    )
  }
}
