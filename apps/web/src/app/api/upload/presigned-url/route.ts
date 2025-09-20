import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { minioClient, BUCKET_NAME, ensureBucketExists } from '@/lib/minio'
import { z } from 'zod'

const PresignedUrlSchema = z.object({
  fileName: z.string().min(1).max(255),
  fileSize: z.number().min(1).max(100 * 1024 * 1024), // 100MB max
  contentType: z.string().min(1),
  objectId: z.string().optional(),
})

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const { fileName, fileSize, contentType, objectId } = PresignedUrlSchema.parse(body)

    // Ensure bucket exists
    await ensureBucketExists()

    // Generate unique key for the file
    const timestamp = Date.now()
    const randomId = Math.random().toString(36).substring(2, 15)
    const fileExtension = fileName.split('.').pop() || ''
    const key = `uploads/${session.user.id}/${timestamp}-${randomId}.${fileExtension}`

    // Generate presigned PUT URL (valid for 1 hour)
    const presignedUrl = await minioClient.presignedPutObject(
      BUCKET_NAME,
      key,
      3600 // 1 hour
    )

    // Return the presigned URL and key for later registration
    return NextResponse.json({
      presignedUrl,
      key,
      bucket: BUCKET_NAME,
      expiresIn: 3600,
    })
  } catch (error) {
    console.error('Error generating presigned URL:', error)
    
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: 'Invalid request data', details: error.errors },
        { status: 400 }
      )
    }

    return NextResponse.json(
      { error: 'Failed to generate presigned URL' },
      { status: 500 }
    )
  }
}
