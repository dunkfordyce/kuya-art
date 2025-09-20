import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { 
  CreateCommentSchema, 
  UpdateCommentSchema, 
  PaginationSchema 
} from '@kuya-art/types'
import { enforcePermission } from '@/server/api/permissions'
import { indexingHelpers } from '@/server/api/jobs'

export const commentsRouter = createTRPCRouter({
  // Get all comments with pagination and filtering
  getAll: protectedProcedure
    .input(
      z.object({
        objectId: z.string().optional(),
        relationId: z.string().optional(),
        authorId: z.string().optional(),
        sortBy: z.enum(['createdAt', 'updatedAt']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { page, limit, sortBy, sortOrder, ...filters } = input
      const skip = (page - 1) * limit

      // Build where clause
      const where: any = {}
      
      if (filters.objectId) where.objectId = filters.objectId
      if (filters.relationId) where.relationId = filters.relationId
      if (filters.authorId) where.authorId = filters.authorId

      // Only show comments for objects/relations user has access to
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
      
      // Get accessible relations
      const accessibleRelations = await ctx.prisma.relation.findMany({
        where: {
          fromId: { in: accessibleObjectIds }
        },
        select: { id: true }
      })

      const accessibleRelationIds = accessibleRelations.map(rel => rel.id)

      where.OR = [
        { objectId: { in: accessibleObjectIds } },
        { relationId: { in: accessibleRelationIds } }
      ]

      const [comments, total] = await Promise.all([
        ctx.prisma.comment.findMany({
          where,
          include: {
            author: {
              select: { id: true, name: true, email: true, image: true }
            },
            object: {
              select: { id: true, title: true, type: true, slug: true }
            },
            relation: {
              select: { id: true, type: true }
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        ctx.prisma.comment.count({ where })
      ])

      return {
        comments,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get comment by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const comment = await ctx.prisma.comment.findUnique({
        where: { id: input.id },
        include: {
          author: {
            select: { id: true, name: true, email: true, image: true }
          },
          object: {
            select: { id: true, title: true, type: true, slug: true, visibility: true }
          },
          relation: {
            select: { id: true, type: true }
          }
        }
      })

      if (!comment) {
        throw new Error('Comment not found')
      }

      // Check permissions
      await enforcePermission(ctx, 'comment:read', input.id)

      return comment
    }),

  // Get comments for a specific object
  getByObject: protectedProcedure
    .input(
      z.object({ 
        objectId: z.string(),
        anchor: z.string().optional() // Filter by specific anchor point
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { objectId, anchor, page, limit } = input
      const skip = (page - 1) * limit

      // Check if user has access to the object
      await enforcePermission(ctx, 'object:read', objectId)

      const where: any = { objectId }
      if (anchor) where.anchor = anchor

      const [comments, total] = await Promise.all([
        ctx.prisma.comment.findMany({
          where,
          include: {
            author: {
              select: { id: true, name: true, email: true, image: true }
            }
          },
          orderBy: { createdAt: 'asc' },
          skip,
          take: limit,
        }),
        ctx.prisma.comment.count({ where })
      ])

      return {
        comments,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get comments for a specific relation
  getByRelation: protectedProcedure
    .input(
      z.object({ 
        relationId: z.string()
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { relationId, page, limit } = input
      const skip = (page - 1) * limit

      // Check if user has access to the relation
      await enforcePermission(ctx, 'relation:read', relationId)

      const [comments, total] = await Promise.all([
        ctx.prisma.comment.findMany({
          where: { relationId },
          include: {
            author: {
              select: { id: true, name: true, email: true, image: true }
            }
          },
          orderBy: { createdAt: 'asc' },
          skip,
          take: limit,
        }),
        ctx.prisma.comment.count({ where: { relationId } })
      ])

      return {
        comments,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Create new comment
  create: protectedProcedure
    .input(CreateCommentSchema)
    .mutation(async ({ ctx, input }) => {
      // Validate that either objectId or relationId is provided, but not both
      if (!input.objectId && !input.relationId) {
        throw new Error('Either objectId or relationId must be provided')
      }
      if (input.objectId && input.relationId) {
        throw new Error('Cannot provide both objectId and relationId')
      }

      // Check permissions for the target
      if (input.objectId) {
        await enforcePermission(ctx, 'object:read', input.objectId)
      }
      if (input.relationId) {
        await enforcePermission(ctx, 'relation:read', input.relationId)
      }

      const comment = await ctx.prisma.comment.create({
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
          },
          relation: {
            select: { id: true, type: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexComment(comment.id, 'CREATE', comment)

      return comment
    }),

  // Update comment
  update: protectedProcedure
    .input(z.object({ id: z.string() }).merge(UpdateCommentSchema))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      // Check permissions
      await enforcePermission(ctx, 'comment:write', id)

      const comment = await ctx.prisma.comment.update({
        where: { id },
        data,
        include: {
          author: {
            select: { id: true, name: true, email: true, image: true }
          },
          object: {
            select: { id: true, title: true, type: true, slug: true }
          },
          relation: {
            select: { id: true, type: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexComment(comment.id, 'UPDATE', comment)

      return comment
    }),

  // Delete comment
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'comment:delete', input.id)

      const comment = await ctx.prisma.comment.delete({
        where: { id: input.id }
      })

      // Publish indexing job
      await indexingHelpers.indexComment(comment.id, 'DELETE')

      return { success: true }
    }),

  // Get comment statistics
  getStats: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'comment:read', input.id)

      const comment = await ctx.prisma.comment.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          body: true,
          anchor: true,
          createdAt: true,
          updatedAt: true
        }
      })

      if (!comment) {
        throw new Error('Comment not found')
      }

      return {
        bodyLength: comment.body.length,
        hasAnchor: !!comment.anchor,
        createdAt: comment.createdAt,
        updatedAt: comment.updatedAt,
        wasEdited: comment.createdAt.getTime() !== comment.updatedAt.getTime()
      }
    }),

  // Get comments by author
  getByAuthor: protectedProcedure
    .input(
      z.object({ 
        authorId: z.string()
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { authorId, page, limit } = input
      const skip = (page - 1) * limit

      // Only show comments for objects/relations user has access to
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
      
      const accessibleRelations = await ctx.prisma.relation.findMany({
        where: {
          fromId: { in: accessibleObjectIds }
        },
        select: { id: true }
      })

      const accessibleRelationIds = accessibleRelations.map(rel => rel.id)

      const where = {
        authorId,
        OR: [
          { objectId: { in: accessibleObjectIds } },
          { relationId: { in: accessibleRelationIds } }
        ]
      }

      const [comments, total] = await Promise.all([
        ctx.prisma.comment.findMany({
          where,
          include: {
            author: {
              select: { id: true, name: true, email: true, image: true }
            },
            object: {
              select: { id: true, title: true, type: true, slug: true }
            },
            relation: {
              select: { id: true, type: true }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        ctx.prisma.comment.count({ where })
      ])

      return {
        comments,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    })
})
