import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { 
  CreateTagSchema, 
  UpdateTagSchema,
  CreateObjectTagSchema,
  PaginationSchema 
} from '@kuya-art/types'
import { enforcePermission } from '@/server/api/permissions'
import { indexingHelpers } from '@/server/api/jobs'

export const tagsRouter = createTRPCRouter({
  // Get all tags with pagination and filtering
  getAll: protectedProcedure
    .input(
      z.object({
        search: z.string().optional(),
        sortBy: z.enum(['name', 'createdAt', 'usage']).default('name'),
        sortOrder: z.enum(['asc', 'desc']).default('asc'),
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { page, limit, sortBy, sortOrder, search } = input
      const skip = (page - 1) * limit

      // Build where clause
      const where: any = {}
      
      if (search) {
        where.name = { contains: search, mode: 'insensitive' }
      }

      // Get tags with usage count
      const [tags, total] = await Promise.all([
        ctx.prisma.tag.findMany({
          where,
          include: {
            _count: {
              select: {
                objectTags: true
              }
            }
          },
          orderBy: sortBy === 'usage' 
            ? { objectTags: { _count: sortOrder } }
            : { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        ctx.prisma.tag.count({ where })
      ])

      return {
        tags: tags.map(tag => ({
          ...tag,
          usageCount: tag._count.objectTags
        })),
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get tag by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const tag = await ctx.prisma.tag.findUnique({
        where: { id: input.id },
        include: {
          _count: {
            select: {
              objectTags: true
            }
          }
        }
      })

      if (!tag) {
        throw new Error('Tag not found')
      }

      return {
        ...tag,
        usageCount: tag._count.objectTags
      }
    }),

  // Get tag by name
  getByName: protectedProcedure
    .input(z.object({ name: z.string() }))
    .query(async ({ ctx, input }) => {
      const tag = await ctx.prisma.tag.findUnique({
        where: { name: input.name },
        include: {
          _count: {
            select: {
              objectTags: true
            }
          }
        }
      })

      if (!tag) {
        throw new Error('Tag not found')
      }

      return {
        ...tag,
        usageCount: tag._count.objectTags
      }
    }),

  // Get tags for a specific object
  getByObject: protectedProcedure
    .input(
      z.object({ 
        objectId: z.string()
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { objectId, page, limit } = input
      const skip = (page - 1) * limit

      // Check if user has access to the object
      await enforcePermission(ctx, 'object:read', objectId)

      const [objectTags, total] = await Promise.all([
        ctx.prisma.objectTag.findMany({
          where: { objectId },
          include: {
            tag: true
          },
          orderBy: { tag: { name: 'asc' } },
          skip,
          take: limit,
        }),
        ctx.prisma.objectTag.count({ where: { objectId } })
      ])

      return {
        tags: objectTags.map(ot => ot.tag),
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get objects for a specific tag
  getObjectsByTag: protectedProcedure
    .input(
      z.object({ 
        tagId: z.string()
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { tagId, page, limit } = input
      const skip = (page - 1) * limit

      // Only show objects user has access to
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

      const [objectTags, total] = await Promise.all([
        ctx.prisma.objectTag.findMany({
          where: {
            tagId,
            objectId: { in: accessibleObjectIds }
          },
          include: {
            object: {
              select: { 
                id: true, 
                title: true, 
                type: true, 
                slug: true, 
                visibility: true,
                createdAt: true
              }
            }
          },
          orderBy: { object: { createdAt: 'desc' } },
          skip,
          take: limit,
        }),
        ctx.prisma.objectTag.count({ 
          where: {
            tagId,
            objectId: { in: accessibleObjectIds }
          }
        })
      ])

      return {
        objects: objectTags.map(ot => ot.object),
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Create new tag
  create: protectedProcedure
    .input(CreateTagSchema)
    .mutation(async ({ ctx, input }) => {
      // Check if tag name already exists
      const existingTag = await ctx.prisma.tag.findUnique({
        where: { name: input.name }
      })

      if (existingTag) {
        throw new Error('Tag name already exists')
      }

      const tag = await ctx.prisma.tag.create({
        data: input
      })

      // Publish indexing job
      await indexingHelpers.indexTag(tag.id, 'CREATE', tag)

      return tag
    }),

  // Update tag
  update: protectedProcedure
    .input(z.object({ id: z.string() }).merge(UpdateTagSchema))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      // Check permissions
      await enforcePermission(ctx, 'tag:write', id)

      // Check name uniqueness if name is being updated
      if (data.name) {
        const existingTag = await ctx.prisma.tag.findFirst({
          where: {
            name: data.name,
            id: { not: id }
          }
        })

        if (existingTag) {
          throw new Error('Tag name already exists')
        }
      }

      const tag = await ctx.prisma.tag.update({
        where: { id },
        data
      })

      // Publish indexing job
      await indexingHelpers.indexTag(tag.id, 'UPDATE', tag)

      return tag
    }),

  // Delete tag
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'tag:delete', input.id)

      // Check if tag is in use
      const usageCount = await ctx.prisma.objectTag.count({
        where: { tagId: input.id }
      })

      if (usageCount > 0) {
        throw new Error('Cannot delete tag that is in use')
      }

      const tag = await ctx.prisma.tag.delete({
        where: { id: input.id }
      })

      // Publish indexing job
      await indexingHelpers.indexTag(tag.id, 'DELETE')

      return { success: true }
    }),

  // Add tag to object
  addToObject: protectedProcedure
    .input(CreateObjectTagSchema)
    .mutation(async ({ ctx, input }) => {
      // Check if user has access to the object
      await enforcePermission(ctx, 'object:write', input.objectId)

      // Check if tag exists
      const tag = await ctx.prisma.tag.findUnique({
        where: { id: input.tagId }
      })

      if (!tag) {
        throw new Error('Tag not found')
      }

      // Check if relation already exists
      const existingRelation = await ctx.prisma.objectTag.findUnique({
        where: {
          objectId_tagId: {
            objectId: input.objectId,
            tagId: input.tagId
          }
        }
      })

      if (existingRelation) {
        throw new Error('Tag is already associated with this object')
      }

      const objectTag = await ctx.prisma.objectTag.create({
        data: input,
        include: {
          tag: true,
          object: {
            select: { id: true, title: true, type: true, slug: true }
          }
        }
      })

      // Publish indexing job for the object
      await indexingHelpers.updateSearchIndex(input.objectId, 'object', 'UPDATE')

      return objectTag
    }),

  // Remove tag from object
  removeFromObject: protectedProcedure
    .input(CreateObjectTagSchema)
    .mutation(async ({ ctx, input }) => {
      // Check if user has access to the object
      await enforcePermission(ctx, 'object:write', input.objectId)

      const objectTag = await ctx.prisma.objectTag.delete({
        where: {
          objectId_tagId: {
            objectId: input.objectId,
            tagId: input.tagId
          }
        }
      })

      // Publish indexing job for the object
      await indexingHelpers.updateSearchIndex(input.objectId, 'object', 'UPDATE')

      return { success: true }
    }),

  // Get popular tags
  getPopular: protectedProcedure
    .input(z.object({ limit: z.number().int().min(1).max(100).default(20) }))
    .query(async ({ ctx, input }) => {
      const tags = await ctx.prisma.tag.findMany({
        include: {
          _count: {
            select: {
              objectTags: true
            }
          }
        },
        orderBy: {
          objectTags: {
            _count: 'desc'
          }
        },
        take: input.limit
      })

      return tags.map(tag => ({
        ...tag,
        usageCount: tag._count.objectTags
      }))
    }),

  // Search tags
  search: protectedProcedure
    .input(z.object({ 
      query: z.string().min(1),
      limit: z.number().int().min(1).max(100).default(20)
    }))
    .query(async ({ ctx, input }) => {
      const tags = await ctx.prisma.tag.findMany({
        where: {
          name: {
            contains: input.query,
            mode: 'insensitive'
          }
        },
        include: {
          _count: {
            select: {
              objectTags: true
            }
          }
        },
        orderBy: {
          objectTags: {
            _count: 'desc'
          }
        },
        take: input.limit
      })

      return tags.map(tag => ({
        ...tag,
        usageCount: tag._count.objectTags
      }))
    }),

  // Get tag statistics
  getStats: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const tag = await ctx.prisma.tag.findUnique({
        where: { id: input.id },
        include: {
          _count: {
            select: {
              objectTags: true
            }
          }
        }
      })

      if (!tag) {
        throw new Error('Tag not found')
      }

      return {
        usageCount: tag._count.objectTags,
        createdAt: tag.createdAt,
        updatedAt: tag.updatedAt
      }
    }),

  // Get global tag statistics
  getGlobalStats: protectedProcedure
    .query(async ({ ctx }) => {
      const [totalTags, totalUsages, mostUsedTag] = await Promise.all([
        ctx.prisma.tag.count(),
        ctx.prisma.objectTag.count(),
        ctx.prisma.tag.findFirst({
          include: {
            _count: {
              select: {
                objectTags: true
              }
            }
          },
          orderBy: {
            objectTags: {
              _count: 'desc'
            }
          }
        })
      ])

      return {
        totalTags,
        totalUsages,
        mostUsedTag: mostUsedTag ? {
          ...mostUsedTag,
          usageCount: mostUsedTag._count.objectTags
        } : null
      }
    })
})
