import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { 
  CreateVersionSchema, 
  PaginationSchema 
} from '@kuya-art/types'
import { enforcePermission } from '@/server/api/permissions'
import { indexingHelpers } from '@/server/api/jobs'

export const versionsRouter = createTRPCRouter({
  // Get all versions with pagination and filtering
  getAll: protectedProcedure
    .input(
      z.object({
        objectId: z.string().optional(),
        actorId: z.string().optional(),
        sortBy: z.enum(['createdAt']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { page, limit, sortBy, sortOrder, ...filters } = input
      const skip = (page - 1) * limit

      // Build where clause
      const where: any = {}
      
      if (filters.objectId) where.objectId = filters.objectId
      if (filters.actorId) where.actorId = filters.actorId

      // Only show versions for objects user has access to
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

      const [versions, total] = await Promise.all([
        ctx.prisma.version.findMany({
          where,
          include: {
            actor: {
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
        ctx.prisma.version.count({ where })
      ])

      return {
        versions,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get version by ID
  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const version = await ctx.prisma.version.findUnique({
        where: { id: input.id },
        include: {
          actor: {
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

      if (!version) {
        throw new Error('Version not found')
      }

      // Check permissions
      await enforcePermission(ctx, 'version:read', input.id)

      return version
    }),

  // Get versions for a specific object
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

      const [versions, total] = await Promise.all([
        ctx.prisma.version.findMany({
          where: { objectId },
          include: {
            actor: {
              select: { id: true, name: true, email: true, image: true }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        ctx.prisma.version.count({ where: { objectId } })
      ])

      return {
        versions,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get versions by actor
  getByActor: protectedProcedure
    .input(
      z.object({ 
        actorId: z.string()
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { actorId, page, limit } = input
      const skip = (page - 1) * limit

      // Only show versions for objects user has access to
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

      const where = {
        actorId,
        objectId: { in: accessibleObjectIds }
      }

      const [versions, total] = await Promise.all([
        ctx.prisma.version.findMany({
          where,
          include: {
            actor: {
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
        ctx.prisma.version.count({ where })
      ])

      return {
        versions,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Create new version
  create: protectedProcedure
    .input(CreateVersionSchema)
    .mutation(async ({ ctx, input }) => {
      // Check if user has access to the object
      await enforcePermission(ctx, 'object:write', input.objectId)

      const version = await ctx.prisma.version.create({
        data: {
          ...input,
          actorId: ctx.session.user.id,
        },
        include: {
          actor: {
            select: { id: true, name: true, email: true, image: true }
          },
          object: {
            select: { id: true, title: true, type: true, slug: true }
          }
        }
      })

      // Publish indexing job
      await indexingHelpers.indexVersion(version.id, 'CREATE', version)

      return version
    }),

  // Get version diff
  getDiff: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'version:read', input.id)

      const version = await ctx.prisma.version.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          diff: true,
          snapshot: true,
          message: true,
          createdAt: true,
          actor: {
            select: { id: true, name: true, email: true }
          }
        }
      })

      if (!version) {
        throw new Error('Version not found')
      }

      return {
        diff: version.diff,
        snapshot: version.snapshot,
        message: version.message,
        createdAt: version.createdAt,
        actor: version.actor
      }
    }),

  // Get version history for an object
  getHistory: protectedProcedure
    .input(
      z.object({ 
        objectId: z.string(),
        includeSnapshots: z.boolean().default(false)
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { objectId, includeSnapshots, page, limit } = input
      const skip = (page - 1) * limit

      // Check if user has access to the object
      await enforcePermission(ctx, 'object:read', objectId)

      const selectFields: any = {
        id: true,
        diff: true,
        message: true,
        createdAt: true,
        actor: {
          select: { id: true, name: true, email: true, image: true }
        }
      }

      if (includeSnapshots) {
        selectFields.snapshot = true
      }

      const [versions, total] = await Promise.all([
        ctx.prisma.version.findMany({
          where: { objectId },
          select: selectFields,
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        ctx.prisma.version.count({ where: { objectId } })
      ])

      return {
        versions,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get version statistics
  getStats: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check permissions
      await enforcePermission(ctx, 'version:read', input.id)

      const version = await ctx.prisma.version.findUnique({
        where: { id: input.id },
        select: {
          id: true,
          diff: true,
          snapshot: true,
          message: true,
          createdAt: true
        }
      })

      if (!version) {
        throw new Error('Version not found')
      }

      return {
        hasSnapshot: !!version.snapshot,
        hasMessage: !!version.message,
        diffSize: JSON.stringify(version.diff).length,
        snapshotSize: version.snapshot ? JSON.stringify(version.snapshot).length : 0,
        createdAt: version.createdAt
      }
    }),

  // Get version statistics by object
  getStatsByObject: protectedProcedure
    .input(z.object({ objectId: z.string() }))
    .query(async ({ ctx, input }) => {
      // Check if user has access to the object
      await enforcePermission(ctx, 'object:read', input.objectId)

      const stats = await ctx.prisma.version.aggregate({
        where: { objectId: input.objectId },
        _count: {
          id: true
        },
        _min: {
          createdAt: true
        },
        _max: {
          createdAt: true
        }
      })

      return {
        totalVersions: stats._count.id,
        firstVersion: stats._min.createdAt,
        lastVersion: stats._max.createdAt
      }
    }),

  // Get version statistics by actor
  getStatsByActor: protectedProcedure
    .input(z.object({ actorId: z.string() }))
    .query(async ({ ctx, input }) => {
      // Only count versions for objects user has access to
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

      const stats = await ctx.prisma.version.aggregate({
        where: {
          actorId: input.actorId,
          objectId: { in: accessibleObjectIds }
        },
        _count: {
          id: true
        },
        _min: {
          createdAt: true
        },
        _max: {
          createdAt: true
        }
      })

      return {
        totalVersions: stats._count.id,
        firstVersion: stats._min.createdAt,
        lastVersion: stats._max.createdAt
      }
    })
})
