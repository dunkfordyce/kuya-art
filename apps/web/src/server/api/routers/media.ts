import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { 
  CreateMediaAssetSchema, 
  UpdateMediaAssetSchema, 
  PaginationSchema,
  MediaKindSchema 
} from '@kuya-art/types'
import { enforcePermission } from '@/server/api/permissions'
import { indexingHelpers } from '@/server/api/jobs'

export const mediaRouter = createTRPCRouter({
  // Get all media assets with pagination and filtering
  getAll: protectedProcedure
    .input(
      z.object({
        objectId: z.string().optional(),
        kind: MediaKindSchema.optional(),
        language: z.string().optional(),
        hasText: z.boolean().optional(), // has extracted/OCR/transcript text
        sortBy: z.enum(['createdAt', 'updatedAt', 'kind']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { page, limit, sortBy, sortOrder, ...filters } = input
      const skip = (page - 1) * limit

      // Build where clause
      const where: any = {}
      
      if (filters.objectId) where.objectId = filters.objectId
      if (filters.kind) where.kind = filters.kind
      if (filters.language) where.language = filters.language
      if (filters.hasText) {
        where.OR = [
          { extractedText: { not: null } },
          { ocrText: { not: null } },
          { transcriptText: { not: null } }
        ]
      }

      // Only show media for objects user has access to
      const accessibleObjects = await ctx.prisma.object.findMany({
        where: {
          OR: [
            { ownerId: ctx.session.user.id },
            { visibility: 'PUBLIC' }
          ]
        },
        select: { id: true }
      })

      const accessibleObjectIds = accessibleObjects.map(obj => obj.id)
      where.objectId = { in: accessibleObjectIds }

      const [mediaAssets, total] = await Promise.all([
        ctx.prisma.mediaAsset.findMany({
          where,
          include: {
            object: {
              select: { id: true, title: true, type: true, slug: true, visibility: true }
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        ctx.prisma.mediaAsset.count({ where })
      ])

      return {
        mediaAssets,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get media asset by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const mediaAsset = await ctx.prisma.mediaAsset.findUnique({
        where: { id: input.id },
        include: {
          object: {
            select: { 
              id: true, 
              title: true, 
              type: true, 
              slug: true, 
              visibility: true,
              ownerId: true
            }
          }
        }
      })

      if (!mediaAsset) {
        throw new Error('Media asset not found')
      }

      // Check permissions
      await enforcePermission(ctx, 'media:read', input.id)

      return mediaAsset
    }),

  // Get media assets for a specific object
  getByObject: protectedProcedure
    .input(
      z.object({ 
        objectId: z.string(),
        kind: MediaKindSchema.optional()
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { objectId, kind, page, limit } = input
      const skip = (page - 1) * limit

      // Check if user has access to the object
      await enforcePermission(ctx, 'object:read', objectId)

      const where: any = { objectId }
      if (kind) where.kind = kind

      const [mediaAssets, total] = await Promise.all([
        ctx.prisma.mediaAsset.findMany({
          where,
          orderBy: { createdAt: 'asc' },
          skip,
          take: limit,
        }),
        ctx.prisma.mediaAsset.count({ where })
      ])

      return {
        mediaAssets,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Create new media asset
  create: protectedProcedure
    .input(CreateMediaAssetSchema)
    .mutation(async ({ ctx, input }) => {
      // If objectId is provided, check permissions
      if (input.objectId) {
        await enforcePermission(ctx, 'object:write', input.objectId)
      }

      const mediaAsset = await ctx.prisma.mediaAsset.create({
        data: input,
        include: {
          object: {
            select: { id: true, title: true, type: true, slug: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexMediaAsset(mediaAsset.id, 'CREATE', mediaAsset)

      return mediaAsset
    }),

  // Update media asset
  update: protectedProcedure
    .input(z.object({ id: z.string() }).merge(UpdateMediaAssetSchema))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      // Check permissions
      await enforcePermission(ctx, 'media:write', id)

      // If objectId is being updated, check permissions for new object
      if (data.objectId) {
        await enforcePermission(ctx, 'object:write', data.objectId)
      }

      const mediaAsset = await ctx.prisma.mediaAsset.update({
        where: { id },
        data,
        include: {
          object: {
            select: { id: true, title: true, type: true, slug: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexMediaAsset(mediaAsset.id, 'UPDATE', mediaAsset)

      return mediaAsset
    }),

  // Delete media asset
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'media:delete', input.id)

      const mediaAsset = await ctx.prisma.mediaAsset.delete({
        where: { id: input.id }
      })

      // Publish indexing job
      await indexingHelpers.indexMediaAsset(mediaAsset.id, 'DELETE')

      return { success: true }
    }),

  // Get media asset text content
  getTextContent: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'media:read', input.id)

      const mediaAsset = await ctx.prisma.mediaAsset.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          extractedText: true,
          ocrText: true,
          transcriptText: true,
          language: true
        }
      })

      if (!mediaAsset) {
        throw new Error('Media asset not found')
      }

      return {
        extractedText: mediaAsset.extractedText,
        ocrText: mediaAsset.ocrText,
        transcriptText: mediaAsset.transcriptText,
        language: mediaAsset.language
      }
    }),

  // Update media asset text content
  updateTextContent: protectedProcedure
    .input(
      z.object({
        id: z.string(),
        extractedText: z.string().optional(),
        ocrText: z.string().optional(),
        transcriptText: z.string().optional(),
        language: z.string().optional()
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, ...textData } = input

      // Check permissions
      await enforcePermission(ctx, 'media:write', id)

      const mediaAsset = await ctx.prisma.mediaAsset.update({
        where: { id },
        data: textData,
        select: {
          id: true,
          extractedText: true,
          ocrText: true,
          transcriptText: true,
          language: true
        }
      })

      // Publish indexing job
      await indexingHelpers.indexMediaAsset(mediaAsset.id, 'UPDATE', mediaAsset)

      return mediaAsset
    }),

  // Get media asset statistics
  getStats: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'media:read', input.id)

      const mediaAsset = await ctx.prisma.mediaAsset.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          kind: true,
          language: true,
          extractedText: true,
          ocrText: true,
          transcriptText: true,
          metadata: true
        }
      })

      if (!mediaAsset) {
        throw new Error('Media asset not found')
      }

      const hasText = !!(mediaAsset.extractedText || mediaAsset.ocrText || mediaAsset.transcriptText)
      const textLength = (mediaAsset.extractedText?.length || 0) + 
                        (mediaAsset.ocrText?.length || 0) + 
                        (mediaAsset.transcriptText?.length || 0)

      return {
        kind: mediaAsset.kind,
        language: mediaAsset.language,
        hasText,
        textLength,
        hasMetadata: !!mediaAsset.metadata
      }
    }),

  // Get media asset types distribution
  getTypesDistribution: protectedProcedure
    .query(async ({ ctx }) => {
      // Only count media for objects user has access to
      const accessibleObjects = await ctx.prisma.object.findMany({
        where: {
          OR: [
            { ownerId: ctx.session.user.id },
            { visibility: 'PUBLIC' }
          ]
        },
        select: { id: true }
      })

      const accessibleObjectIds = accessibleObjects.map(obj => obj.id)

      const distribution = await ctx.prisma.mediaAsset.groupBy({
        by: ['kind'],
        where: {
          objectId: { in: accessibleObjectIds }
        },
        _count: {
          kind: true
        },
        orderBy: {
          _count: {
            kind: 'desc'
          }
        }
      })

      return distribution.map(d => ({
        kind: d.kind,
        count: d._count.kind
      }))
    })
})
