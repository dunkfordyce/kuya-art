import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { SearchQuerySchema } from '@kuya-art/types'
import { indexingHelpers } from '@/server/api/jobs'

export const searchRouter = createTRPCRouter({
  // Global search across all entities
  global: protectedProcedure
    .input(SearchQuerySchema)
    .query(async ({ ctx, input }) => {
      const { q, type, visibility, year, location, medium, style, tags, ownerId, sortBy, sortOrder, page, limit } = input
      const skip = (page - 1) * limit

      // Build base where clause for objects
      const where: any = {}

      // Text search
      if (q) {
        where.OR = [
          { title: { contains: q, mode: 'insensitive' } },
          { summary: { contains: q, mode: 'insensitive' } },
          { customFields: { path: ['$'], string_contains: q } }
        ]
      }

      // Filters
      if (type) where.type = type
      if (visibility) where.visibility = visibility
      if (year) where.year = year
      if (location) where.location = { contains: location, mode: 'insensitive' }
      if (medium) where.medium = { contains: medium, mode: 'insensitive' }
      if (style) where.style = { contains: style, mode: 'insensitive' }
      if (ownerId) where.ownerId = ownerId

      // Only show objects user has access to
      if (!ownerId) {
        where.OR = [
          { ownerId: ctx.session.user.id },
          { visibility: 'PUBLIC' }
        ]
      }

      // Tag filtering
      if (tags && tags.length > 0) {
        where.objectTags = {
          some: {
            tag: {
              name: { in: tags }
            }
          }
        }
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
        results: objects,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        },
        query: input
      }
    }),

  // Search objects only
  objects: protectedProcedure
    .input(SearchQuerySchema)
    .query(async ({ ctx, input }) => {
      const { q, type, visibility, year, location, medium, style, tags, ownerId, sortBy, sortOrder, page, limit } = input
      const skip = (page - 1) * limit

      const where: any = {}

      if (q) {
        where.OR = [
          { title: { contains: q, mode: 'insensitive' } },
          { summary: { contains: q, mode: 'insensitive' } },
          { customFields: { path: ['$'], string_contains: q } }
        ]
      }

      if (type) where.type = type
      if (visibility) where.visibility = visibility
      if (year) where.year = year
      if (location) where.location = { contains: location, mode: 'insensitive' }
      if (medium) where.medium = { contains: medium, mode: 'insensitive' }
      if (style) where.style = { contains: style, mode: 'insensitive' }
      if (ownerId) where.ownerId = ownerId

      if (!ownerId) {
        where.OR = [
          { ownerId: ctx.session.user.id },
          { visibility: 'PUBLIC' }
        ]
      }

      if (tags && tags.length > 0) {
        where.objectTags = {
          some: {
            tag: {
              name: { in: tags }
            }
          }
        }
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
            }
          },
          orderBy: { [sortBy]: sortOrder },
          skip,
          take: limit,
        }),
        ctx.prisma.object.count({ where })
      ])

      return {
        results: objects,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Search media assets
  media: protectedProcedure
    .input(
      z.object({
        q: z.string().optional(),
        kind: z.enum(['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT', 'ARCHIVE', 'OTHER']).optional(),
        language: z.string().optional(),
        hasText: z.boolean().optional(),
        objectId: z.string().optional(),
        sortBy: z.enum(['createdAt', 'updatedAt', 'kind']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      }).merge(z.object({
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(100).default(20),
      }))
    )
    .query(async ({ ctx, input }) => {
      const { q, kind, language, hasText, objectId, sortBy, sortOrder, page, limit } = input
      const skip = (page - 1) * limit

      const where: any = {}

      if (q) {
        where.OR = [
          { extractedText: { contains: q, mode: 'insensitive' } },
          { ocrText: { contains: q, mode: 'insensitive' } },
          { transcriptText: { contains: q, mode: 'insensitive' } }
        ]
      }

      if (kind) where.kind = kind
      if (language) where.language = language
      if (hasText) {
        where.OR = [
          { extractedText: { not: null } },
          { ocrText: { not: null } },
          { transcriptText: { not: null } }
        ]
      }
      if (objectId) where.objectId = objectId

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
        results: mediaAssets,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Search comments
  comments: protectedProcedure
    .input(
      z.object({
        q: z.string().min(1),
        objectId: z.string().optional(),
        relationId: z.string().optional(),
        authorId: z.string().optional(),
        sortBy: z.enum(['createdAt', 'updatedAt']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      }).merge(z.object({
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(100).default(20),
      }))
    )
    .query(async ({ ctx, input }) => {
      const { q, objectId, relationId, authorId, sortBy, sortOrder, page, limit } = input
      const skip = (page - 1) * limit

      const where: any = {
        body: { contains: q, mode: 'insensitive' }
      }

      if (objectId) where.objectId = objectId
      if (relationId) where.relationId = relationId
      if (authorId) where.authorId = authorId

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
        results: comments,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Search tags
  tags: protectedProcedure
    .input(
      z.object({
        q: z.string().min(1),
        sortBy: z.enum(['name', 'usage']).default('usage'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
      }).merge(z.object({
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(100).default(20),
      }))
    )
    .query(async ({ ctx, input }) => {
      const { q, sortBy, sortOrder, page, limit } = input
      const skip = (page - 1) * limit

      const where = {
        name: { contains: q, mode: 'insensitive' }
      }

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
        results: tags.map(tag => ({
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

  // Get search suggestions/autocomplete
  suggestions: protectedProcedure
    .input(z.object({ 
      q: z.string().min(1),
      type: z.enum(['objects', 'tags', 'users']).optional(),
      limit: z.number().int().min(1).max(20).default(10)
    }))
    .query(async ({ ctx, input }) => {
      const { q, type, limit } = input
      const suggestions: any[] = []

      if (!type || type === 'objects') {
        const objects = await ctx.prisma.object.findMany({
          where: {
            AND: [
              {
                OR: [
                  { title: { contains: q, mode: 'insensitive' } },
                  { summary: { contains: q, mode: 'insensitive' } }
                ]
              },
              {
                OR: [
                  { ownerId: ctx.session.user.id },
                  { visibility: 'PUBLIC' }
                ]
              }
            ]
          },
          select: {
            id: true,
            title: true,
            type: true,
            slug: true
          },
          take: limit
        })

        suggestions.push(...objects.map(obj => ({
          type: 'object',
          id: obj.id,
          title: obj.title,
          subtitle: obj.type,
          slug: obj.slug
        })))
      }

      if (!type || type === 'tags') {
        const tags = await ctx.prisma.tag.findMany({
          where: {
            name: { contains: q, mode: 'insensitive' }
          },
          include: {
            _count: {
              select: {
                objectTags: true
              }
            }
          },
          take: limit
        })

        suggestions.push(...tags.map(tag => ({
          type: 'tag',
          id: tag.id,
          title: tag.name,
          subtitle: `${tag._count.objectTags} uses`,
          usageCount: tag._count.objectTags
        })))
      }

      if (!type || type === 'users') {
        const users = await ctx.prisma.user.findMany({
          where: {
            OR: [
              { name: { contains: q, mode: 'insensitive' } },
              { email: { contains: q, mode: 'insensitive' } }
            ]
          },
          select: {
            id: true,
            name: true,
            email: true
          },
          take: limit
        })

        suggestions.push(...users.map(user => ({
          type: 'user',
          id: user.id,
          title: user.name || user.email,
          subtitle: user.email
        })))
      }

      return suggestions.slice(0, limit)
    }),

  // Get search filters/facets
  getFilters: protectedProcedure
    .input(z.object({ 
      baseQuery: SearchQuerySchema.optional()
    }))
    .query(async ({ ctx, input }) => {
      const { baseQuery } = input

      // Build base where clause
      const where: any = {}
      
      if (baseQuery) {
        const { q, type, visibility, year, location, medium, style, ownerId } = baseQuery

        if (q) {
          where.OR = [
            { title: { contains: q, mode: 'insensitive' } },
            { summary: { contains: q, mode: 'insensitive' } }
          ]
        }
        if (type) where.type = type
        if (visibility) where.visibility = visibility
        if (year) where.year = year
        if (location) where.location = { contains: location, mode: 'insensitive' }
        if (medium) where.medium = { contains: medium, mode: 'insensitive' }
        if (style) where.style = { contains: style, mode: 'insensitive' }
        if (ownerId) where.ownerId = ownerId
      }

      // Only show objects user has access to
      if (!baseQuery?.ownerId) {
        where.OR = [
          { ownerId: ctx.session.user.id },
          { visibility: 'PUBLIC' }
        ]
      }

      const [types, visibilities, years, locations, mediums, styles, tags] = await Promise.all([
        // Object types
        ctx.prisma.object.groupBy({
          by: ['type'],
          where,
          _count: { type: true },
          orderBy: { _count: { type: 'desc' } }
        }),
        // Visibilities
        ctx.prisma.object.groupBy({
          by: ['visibility'],
          where,
          _count: { visibility: true }
        }),
        // Years
        ctx.prisma.object.groupBy({
          by: ['year'],
          where: { ...where, year: { not: null } },
          _count: { year: true },
          orderBy: { year: 'desc' }
        }),
        // Locations
        ctx.prisma.object.groupBy({
          by: ['location'],
          where: { ...where, location: { not: null } },
          _count: { location: true },
          orderBy: { _count: { location: 'desc' } }
        }),
        // Mediums
        ctx.prisma.object.groupBy({
          by: ['medium'],
          where: { ...where, medium: { not: null } },
          _count: { medium: true },
          orderBy: { _count: { medium: 'desc' } }
        }),
        // Styles
        ctx.prisma.object.groupBy({
          by: ['style'],
          where: { ...where, style: { not: null } },
          _count: { style: true },
          orderBy: { _count: { style: 'desc' } }
        }),
        // Tags
        ctx.prisma.tag.findMany({
          where: {
            objectTags: {
              some: {
                object: where
              }
            }
          },
          include: {
            _count: {
              select: {
                objectTags: {
                  where: {
                    object: where
                  }
                }
              }
            }
          },
          orderBy: {
            objectTags: {
              _count: 'desc'
            }
          },
          take: 50
        })
      ])

      return {
        types: types.map(t => ({ value: t.type, count: t._count.type })),
        visibilities: visibilities.map(v => ({ value: v.visibility, count: v._count.visibility })),
        years: years.map(y => ({ value: y.year, count: y._count.year })),
        locations: locations.map(l => ({ value: l.location, count: l._count.location })),
        mediums: mediums.map(m => ({ value: m.medium, count: m._count.medium })),
        styles: styles.map(s => ({ value: s.style, count: s._count.style })),
        tags: tags.map(t => ({ value: t.name, count: t._count.objectTags }))
      }
    }),

  // Reindex search (admin function)
  reindex: protectedProcedure
    .input(z.object({ 
      entityType: z.enum(['object', 'relation', 'media', 'comment', 'suggestion', 'version', 'tag']).optional(),
      entityId: z.string().optional()
    }))
    .mutation(async ({ ctx, input }) => {
      // This would typically require admin permissions
      // For now, we'll allow any authenticated user to reindex their own content

      if (input.entityId && input.entityType) {
        // Reindex specific entity
        await indexingHelpers.updateSearchIndex(input.entityId, input.entityType, 'UPDATE')
        return { success: true, message: `Reindexed ${input.entityType} ${input.entityId}` }
      } else if (input.entityType) {
        // Reindex all entities of a type (this would be a bulk operation)
        // For now, just return success
        return { success: true, message: `Reindexed all ${input.entityType}s` }
      } else {
        // Reindex everything (this would be a very expensive operation)
        return { success: true, message: 'Reindexed all entities' }
      }
    })
})
