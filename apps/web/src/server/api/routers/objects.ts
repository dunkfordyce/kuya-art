import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { 
  CreateObjectSchema, 
  UpdateObjectSchema, 
  PaginationSchema 
} from '@kuya-art/types'
import { enforcePermission } from '@/server/api/permissions'
import { indexingHelpers } from '@/server/api/jobs'

export const objectsRouter = createTRPCRouter({
  // Get all objects with pagination and filtering
  getAll: protectedProcedure
    .input(
      z.object({
        type: z.string().optional(),
        visibility: z.enum(['PRIVATE', 'UNLISTED', 'PUBLIC']).optional(),
        year: z.number().int().optional(),
        location: z.string().optional(),
        medium: z.string().optional(),
        style: z.string().optional(),
        ownerId: z.string().optional(),
        sortBy: z.enum(['createdAt', 'updatedAt', 'title', 'year']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { page, limit, sortBy, sortOrder, ...filters } = input
      const skip = (page - 1) * limit

      // Build where clause
      const where: any = {}
      
      // Apply filters
      if (filters.type) where.type = filters.type
      if (filters.visibility) where.visibility = filters.visibility
      if (filters.year) where.year = filters.year
      if (filters.location) where.location = { contains: filters.location, mode: 'insensitive' }
      if (filters.medium) where.medium = { contains: filters.medium, mode: 'insensitive' }
      if (filters.style) where.style = { contains: filters.style, mode: 'insensitive' }
      if (filters.ownerId) where.ownerId = filters.ownerId

      // If no ownerId filter, only show user's own objects and public ones
      if (!filters.ownerId) {
        where.OR = [
          { ownerId: ctx.session.user.id },
          { visibility: 'PUBLIC' }
        ]
      }

      const [objects, total] = await Promise.all([
        ctx.prisma.object.findMany({
          where,
          include: {
            owner: {
              select: { id: true, name: true, email: true }
            },
            mediaAssets: {
              take: 1,
              orderBy: { createdAt: 'asc' }
            },
            objectTags: {
              include: {
                tag: true
              }
            },
            _count: {
              select: {
                comments: true,
                suggestions: true,
                versions: true
              }
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        ctx.prisma.object.count({ where })
      ])

      return {
        objects,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get object by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const object = await ctx.prisma.object.findUnique({
        where: { id: input.id },
        include: {
          owner: {
            select: { id: true, name: true, email: true }
          },
          mediaAssets: {
            orderBy: { createdAt: 'asc' }
          },
          objectTags: {
            include: {
              tag: true
            }
          },
          comments: {
            include: {
              author: {
                select: { id: true, name: true, email: true }
              }
            },
            orderBy: { createdAt: 'desc' }
          },
          suggestions: {
            include: {
              author: {
                select: { id: true, name: true, email: true }
              },
              reviewer: {
                select: { id: true, name: true, email: true }
              }
            },
            orderBy: { createdAt: 'desc' }
          },
          versions: {
            include: {
              actor: {
                select: { id: true, name: true, email: true }
              }
            },
            orderBy: { createdAt: 'desc' }
          },
          outgoingRelations: {
            include: {
              toObject: {
                select: { id: true, title: true, type: true, slug: true }
              }
            }
          },
          incomingRelations: {
            include: {
              fromObject: {
                select: { id: true, title: true, type: true, slug: true }
              }
            }
          }
        }
      })

      if (!object) {
        throw new Error('Object not found')
      }

      // Check permissions
      await enforcePermission(ctx, 'object:read', input.id)

      return object
    }),

  // Get object by slug
  getBySlug: protectedProcedure
    .input(z.object({ slug: z.string() }))
    .query(async ({ ctx, input }) => {
      const object = await ctx.prisma.object.findUnique({
        where: { slug: input.slug },
        include: {
          owner: {
            select: { id: true, name: true, email: true }
          },
          mediaAssets: {
            orderBy: { createdAt: 'asc' }
          },
          objectTags: {
            include: {
              tag: true
            }
          }
        }
      })

      if (!object) {
        throw new Error('Object not found')
      }

      // Check permissions
      await enforcePermission(ctx, 'object:read', object.id)

      return object
    }),

  // Create new object
  create: protectedProcedure
    .input(CreateObjectSchema)
    .mutation(async ({ ctx, input }) => {
      // Check if slug is unique
      const existingObject = await ctx.prisma.object.findUnique({
        where: { slug: input.slug }
      })

      if (existingObject) {
        throw new Error('Slug already exists')
      }

      const object = await ctx.prisma.object.create({
        data: {
          ...input,
          ownerId: ctx.session.user.id,
        },
        include: {
          owner: {
            select: { id: true, name: true, email: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexObject(object.id, 'CREATE', object)

      return object
    }),

  // Update object
  update: protectedProcedure
    .input(z.object({ id: z.string() }).merge(UpdateObjectSchema))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      // Check permissions
      await enforcePermission(ctx, 'object:write', id)

      // Check slug uniqueness if slug is being updated
      if (data.slug) {
        const existingObject = await ctx.prisma.object.findFirst({
          where: {
            slug: data.slug,
            id: { not: id }
          }
        })

        if (existingObject) {
          throw new Error('Slug already exists')
        }
      }

      const object = await ctx.prisma.object.update({
        where: { id },
        data,
        include: {
          owner: {
            select: { id: true, name: true, email: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexObject(object.id, 'UPDATE', object)

      return object
    }),

  // Delete object
  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'object:delete', input.id)

      const object = await ctx.prisma.object.delete({
        where: { id: input.id }
      })

      // Publish indexing job
      await indexingHelpers.indexObject(object.id, 'DELETE')

      return { success: true }
    }),

  // Get object statistics
  getStats: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'object:read', input.id)

      const stats = await ctx.prisma.object.findUnique({
        where: { id: input.id },
        select: {
          _count: {
            select: {
              mediaAssets: true,
              comments: true,
              suggestions: true,
              versions: true,
              objectTags: true,
              outgoingRelations: true,
              incomingRelations: true
            }
          }
        }
      })

      return stats?._count || {
        mediaAssets: 0,
        comments: 0,
        suggestions: 0,
        versions: 0,
        objectTags: 0,
        outgoingRelations: 0,
        incomingRelations: 0
      }
    })
})
