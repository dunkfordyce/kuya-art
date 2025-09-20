import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { 
  CreateSuggestionSchema, 
  UpdateSuggestionSchema, 
  PaginationSchema,
  SuggestionStatusSchema 
} from '@kuya-art/types'
import { enforcePermission } from '@/server/api/permissions'
import { indexingHelpers } from '@/server/api/jobs'

export const suggestionsRouter = createTRPCRouter({
  // Get all suggestions with pagination and filtering
  getAll: protectedProcedure
    .input(
      z.object({
        objectId: z.string().optional(),
        authorId: z.string().optional(),
        status: SuggestionStatusSchema.optional(),
        reviewerId: z.string().optional(),
        sortBy: z.enum(['createdAt', 'updatedAt', 'status']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { page, limit, sortBy, sortOrder, ...filters } = input
      const skip = (page - 1) * limit

      // Build where clause
      const where: any = {}
      
      if (filters.objectId) where.objectId = filters.objectId
      if (filters.authorId) where.authorId = filters.authorId
      if (filters.status) where.status = filters.status
      if (filters.reviewerId) where.reviewerId = filters.reviewerId

      // Only show suggestions for objects user has access to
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

      const [suggestions, total] = await Promise.all([
        ctx.prisma.suggestion.findMany({
          where,
          include: {
            author: {
              select: { id: true, name: true, email: true, image: true }
            },
            reviewer: {
              select: { id: true, name: true, email: true, image: true }
            },
            object: {
              select: { id: true, title: true, type: true, slug: true, visibility: true }
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        ctx.prisma.suggestion.count({ where })
      ])

      return {
        suggestions,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get suggestion by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const suggestion = await ctx.prisma.suggestion.findUnique({
        where: { id: input.id },
        include: {
          author: {
            select: { id: true, name: true, email: true, image: true }
          },
          reviewer: {
            select: { id: true, name: true, email: true, image: true }
          },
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

      if (!suggestion) {
        throw new Error('Suggestion not found')
      }

      // Check permissions
      await enforcePermission(ctx, 'suggestion:read', input.id)

      return suggestion
    }),

  // Get suggestions for a specific object
  getByObject: protectedProcedure
    .input(
      z.object({ 
        objectId: z.string(),
        status: SuggestionStatusSchema.optional()
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { objectId, status, page, limit } = input
      const skip = (page - 1) * limit

      // Check if user has access to the object
      await enforcePermission(ctx, 'object:read', objectId)

      const where: any = { objectId }
      if (status) where.status = status

      const [suggestions, total] = await Promise.all([
        ctx.prisma.suggestion.findMany({
          where,
          include: {
            author: {
              select: { id: true, name: true, email: true, image: true }
            },
            reviewer: {
              select: { id: true, name: true, email: true, image: true }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        ctx.prisma.suggestion.count({ where })
      ])

      return {
        suggestions,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get suggestions by author
  getByAuthor: protectedProcedure
    .input(
      z.object({ 
        authorId: z.string(),
        status: SuggestionStatusSchema.optional()
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { authorId, status, page, limit } = input
      const skip = (page - 1) * limit

      // Only show suggestions for objects user has access to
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

      const where: any = { 
        authorId,
        objectId: { in: accessibleObjectIds }
      }
      if (status) where.status = status

      const [suggestions, total] = await Promise.all([
        ctx.prisma.suggestion.findMany({
          where,
          include: {
            author: {
              select: { id: true, name: true, email: true, image: true }
            },
            reviewer: {
              select: { id: true, name: true, email: true, image: true }
            },
            object: {
              select: { id: true, title: true, type: true, slug: true }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        ctx.prisma.suggestion.count({ where })
      ])

      return {
        suggestions,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get pending suggestions for objects user can review
  getPendingForReview: protectedProcedure
    .input(PaginationSchema)
    .query(async ({ ctx, input }) => {
      const { page, limit } = input
      const skip = (page - 1) * limit

      // Get objects user owns
      const ownedObjects = await ctx.prisma.object.findMany({
        where: { ownerId: ctx.session.user.id },
        select: { id: true }
      })

      const ownedObjectIds = ownedObjects.map(obj => obj.id)

      const where = {
        objectId: { in: ownedObjectIds },
        status: 'PENDING'
      }

      const [suggestions, total] = await Promise.all([
        ctx.prisma.suggestion.findMany({
          where,
          include: {
            author: {
              select: { id: true, name: true, email: true, image: true }
            },
            object: {
              select: { id: true, title: true, type: true, slug: true }
            }
          },
          orderBy: { createdAt: 'asc' },
          skip,
          take: limit,
        }),
        ctx.prisma.suggestion.count({ where })
      ])

      return {
        suggestions,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Create new suggestion
  create: protectedProcedure
    .input(CreateSuggestionSchema)
    .mutation(async ({ ctx, input }) => {
      // Check if user has access to the object
      await enforcePermission(ctx, 'object:read', input.objectId)

      // Check if user is not the owner (owners don't need to make suggestions)
      const object = await ctx.prisma.object.findUnique({
        where: { id: input.objectId },
        select: { ownerId: true }
      })

      if (!object) {
        throw new Error('Object not found')
      }

      if (object.ownerId === ctx.session.user.id) {
        throw new Error('Object owners cannot create suggestions for their own objects')
      }

      const suggestion = await ctx.prisma.suggestion.create({
        data: {
          ...input,
          authorId: ctx.session.user.id,
        },
        include: {
          author: {
            select: { id: true, name: true, email: true, image: true }
          },
          object: {
            select: { id: true, title: true, type: true, slug: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexSuggestion(suggestion.id, 'CREATE', suggestion)

      return suggestion
    }),

  // Update suggestion (review)
  update: protectedProcedure
    .input(z.object({ id: z.string() }).merge(UpdateSuggestionSchema))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      // Check permissions
      await enforcePermission(ctx, 'suggestion:review', id)

      const suggestion = await ctx.prisma.suggestion.update({
        where: { id },
        data: {
          ...data,
          reviewerId: ctx.session.user.id,
        },
        include: {
          author: {
            select: { id: true, name: true, email: true, image: true }
          },
          reviewer: {
            select: { id: true, name: true, email: true, image: true }
          },
          object: {
            select: { id: true, title: true, type: true, slug: true }
          }
        }
      })

      // If approved, apply the patch to the object
      if (data.status === 'APPROVED') {
        await applySuggestionPatch(suggestion, ctx.prisma)
      }

      // Publish indexing job
      await indexingHelpers.indexSuggestion(suggestion.id, 'UPDATE', suggestion)

      return suggestion
    }),

  // Delete suggestion
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'suggestion:write', input.id)

      const suggestion = await ctx.prisma.suggestion.delete({
        where: { id: input.id }
      })

      // Publish indexing job
      await indexingHelpers.indexSuggestion(suggestion.id, 'DELETE')

      return { success: true }
    }),

  // Get suggestion statistics
  getStats: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'suggestion:read', input.id)

      const suggestion = await ctx.prisma.suggestion.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          status: true,
          patch: true,
          createdAt: true,
          updatedAt: true
        }
      })

      if (!suggestion) {
        throw new Error('Suggestion not found')
      }

      return {
        status: suggestion.status,
        patchSize: JSON.stringify(suggestion.patch).length,
        createdAt: suggestion.createdAt,
        updatedAt: suggestion.updatedAt,
        wasReviewed: suggestion.createdAt.getTime() !== suggestion.updatedAt.getTime()
      }
    }),

  // Get suggestion statistics by status
  getStatsByStatus: protectedProcedure
    .query(async ({ ctx }) => {
      // Only count suggestions for objects user has access to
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

      const stats = await ctx.prisma.suggestion.groupBy({
        by: ['status'],
        where: {
          objectId: { in: accessibleObjectIds }
        },
        _count: {
          status: true
        }
      })

      return stats.map(s => ({
        status: s.status,
        count: s._count.status
      }))
    })
})

/**
 * Apply a suggestion patch to an object
 */
async function applySuggestionPatch(suggestion: any, prisma: any) {
  // This is a simplified implementation
  // In a real application, you'd want to use a proper JSON patch library
  // and handle conflicts, validation, etc.
  
  const object = await prisma.object.findUnique({
    where: { id: suggestion.objectId }
  })

  if (!object) {
    throw new Error('Object not found')
  }

  // Apply the patch (simplified - you'd want proper JSON patch implementation)
  const updatedData = { ...object, ...suggestion.patch }

  await prisma.object.update({
    where: { id: suggestion.objectId },
    data: updatedData
  })

  // Create a version record
  await prisma.version.create({
    data: {
      objectId: suggestion.objectId,
      actorId: suggestion.reviewerId,
      diff: suggestion.patch,
      message: `Applied suggestion from ${suggestion.author.name}`
    }
  })
}
