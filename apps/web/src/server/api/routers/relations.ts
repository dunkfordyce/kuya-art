import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { 
  CreateRelationSchema, 
  UpdateRelationSchema, 
  PaginationSchema 
} from '@kuya-art/types'
import { enforcePermission } from '@/server/api/permissions'
import { indexingHelpers } from '@/server/api/jobs'

export const relationsRouter = createTRPCRouter({
  // Get all relations with pagination and filtering
  getAll: protectedProcedure
    .input(
      z.object({
        fromId: z.string().optional(),
        toId: z.string().optional(),
        type: z.string().optional(),
        sortBy: z.enum(['createdAt', 'updatedAt', 'type']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { page, limit, sortBy, sortOrder, ...filters } = input
      const skip = (page - 1) * limit

      // Build where clause
      const where: any = {}
      
      if (filters.fromId) where.fromId = filters.fromId
      if (filters.toId) where.toId = filters.toId
      if (filters.type) where.type = filters.type

      // Only show relations where user has access to the source object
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
      where.fromId = { in: accessibleObjectIds }

      const [relations, total] = await Promise.all([
        ctx.prisma.relation.findMany({
          where,
          include: {
            fromObject: {
              select: { id: true, title: true, type: true, slug: true, visibility: true }
            },
            toObject: {
              select: { id: true, title: true, type: true, slug: true, visibility: true }
            },
            _count: {
              select: {
                comments: true
              }
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        ctx.prisma.relation.count({ where })
      ])

      return {
        relations,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get relation by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const relation = await ctx.prisma.relation.findUnique({
        where: { id: input.id },
        include: {
          fromObject: {
            select: { id: true, title: true, type: true, slug: true, visibility: true }
          },
          toObject: {
            select: { id: true, title: true, type: true, slug: true, visibility: true }
          },
          comments: {
            include: {
              author: {
                select: { id: true, name: true, email: true }
              }
            },
            orderBy: { createdAt: 'desc' }
          }
        }
      })

      if (!relation) {
        throw new Error('Relation not found')
      }

      // Check permissions
      await enforcePermission(ctx, 'relation:read', input.id)

      return relation
    }),

  // Get relations for a specific object
  getByObject: protectedProcedure
    .input(
      z.object({ 
        objectId: z.string(),
        direction: z.enum(['outgoing', 'incoming', 'both']).default('both')
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { objectId, direction, page, limit } = input
      const skip = (page - 1) * limit

      // Check if user has access to the object
      await enforcePermission(ctx, 'object:read', objectId)

      const where: any = {}
      
      if (direction === 'outgoing' || direction === 'both') {
        where.fromId = objectId
      }
      if (direction === 'incoming' || direction === 'both') {
        where.toId = objectId
      }

      const [relations, total] = await Promise.all([
        ctx.prisma.relation.findMany({
          where,
          include: {
            fromObject: {
              select: { id: true, title: true, type: true, slug: true, visibility: true }
            },
            toObject: {
              select: { id: true, title: true, type: true, slug: true, visibility: true }
            },
            _count: {
              select: {
                comments: true
              }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        ctx.prisma.relation.count({ where })
      ])

      return {
        relations,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Create new relation
  create: protectedProcedure
    .input(CreateRelationSchema)
    .mutation(async ({ ctx, input }) => {
      // Check if both objects exist and user has access to source object
      const [fromObject, toObject] = await Promise.all([
        ctx.prisma.object.findUnique({
          where: { id: input.fromId },
          select: { id: true, ownerId: true }
        }),
        ctx.prisma.object.findUnique({
          where: { id: input.toId },
          select: { id: true, ownerId: true }
        })
      ])

      if (!fromObject) {
        throw new Error('Source object not found')
      }
      if (!toObject) {
        throw new Error('Target object not found')
      }

      // Check permissions for source object (user must own it)
      await enforcePermission(ctx, 'object:write', input.fromId)

      // Check if relation already exists
      const existingRelation = await ctx.prisma.relation.findFirst({
        where: {
          fromId: input.fromId,
          toId: input.toId,
          type: input.type
        }
      })

      if (existingRelation) {
        throw new Error('Relation already exists')
      }

      const relation = await ctx.prisma.relation.create({
        data: input,
        include: {
          fromObject: {
            select: { id: true, title: true, type: true, slug: true }
          },
          toObject: {
            select: { id: true, title: true, type: true, slug: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexRelation(relation.id, 'CREATE', relation)

      return relation
    }),

  // Update relation
  update: protectedProcedure
    .input(z.object({ id: z.string() }).merge(UpdateRelationSchema))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      // Check permissions
      await enforcePermission(ctx, 'relation:write', id)

      const relation = await ctx.prisma.relation.update({
        where: { id },
        data,
        include: {
          fromObject: {
            select: { id: true, title: true, type: true, slug: true }
          },
          toObject: {
            select: { id: true, title: true, type: true, slug: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexRelation(relation.id, 'UPDATE', relation)

      return relation
    }),

  // Delete relation
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'relation:delete', input.id)

      const relation = await ctx.prisma.relation.delete({
        where: { id: input.id }
      })

      // Publish indexing job
      await indexingHelpers.indexRelation(relation.id, 'DELETE')

      return { success: true }
    }),

  // Get relation types
  getTypes: protectedProcedure
    .query(async ({ ctx }) => {
      const types = await ctx.prisma.relation.groupBy({
        by: ['type'],
        _count: {
          type: true
        },
        orderBy: {
          _count: {
            type: 'desc'
          }
        }
      })

      return types.map(t => ({
        type: t.type,
        count: t._count.type
      }))
    }),

  // Get relation statistics
  getStats: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'relation:read', input.id)

      const stats = await ctx.prisma.relation.findUnique({
        where: { id: input.id },
        select: {
          _count: {
            select: {
              comments: true
            }
          }
        }
      })

      return stats?._count || { comments: 0 }
    })
})
