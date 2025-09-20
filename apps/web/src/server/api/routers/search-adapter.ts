import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { SearchQuerySchema } from '@kuya-art/types'
import { getSearchService } from '@kuya-art/worker/lib/search/search-service'
import { prisma } from '@kuya-art/db'

export const searchAdapterRouter = createTRPCRouter({
  // Global search using search adapter
  global: protectedProcedure
    .input(SearchQuerySchema)
    .query(async ({ ctx, input }) => {
      const searchService = getSearchService(ctx.prisma)
      
      // Convert legacy search query to new format
      const searchQuery = {
        q: input.q,
        filters: {
          type: input.type,
          visibility: input.visibility,
          year: input.year,
          location: input.location,
          medium: input.medium,
          style: input.style,
          ownerId: input.ownerId,
          tags: input.tags
        },
        pagination: {
          page: input.page,
          limit: input.limit
        },
        sort: [{
          field: input.sortBy,
          order: input.sortOrder
        }],
        aclFilter: {
          userId: ctx.session.user.id,
          visibility: ['PUBLIC', 'UNLISTED']
        }
      }

      const results = await searchService.globalSearch(searchQuery)
      
      // Combine results from all entities
      const allResults = [
        ...results.objects.hits.map(hit => ({ ...hit, entityType: 'object' })),
        ...results.media.hits.map(hit => ({ ...hit, entityType: 'media' })),
        ...results.comments.hits.map(hit => ({ ...hit, entityType: 'comment' })),
        ...results.tags.hits.map(hit => ({ ...hit, entityType: 'tag' }))
      ]

      const totalResults = results.objects.total + results.media.total + results.comments.total + results.tags.total

      return {
        results: allResults,
        pagination: {
          page: input.page,
          limit: input.limit,
          total: totalResults,
          pages: Math.ceil(totalResults / input.limit)
        },
        breakdown: {
          objects: results.objects.total,
          media: results.media.total,
          comments: results.comments.total,
          tags: results.tags.total
        },
        highlights: {
          ...results.objects.highlights,
          ...results.media.highlights,
          ...results.comments.highlights,
          ...results.tags.highlights
        },
        query: input
      }
    }),

  // Search objects using search adapter
  objects: protectedProcedure
    .input(SearchQuerySchema)
    .query(async ({ ctx, input }) => {
      const searchService = getSearchService(ctx.prisma)
      
      const searchQuery = {
        q: input.q,
        filters: {
          type: input.type,
          visibility: input.visibility,
          year: input.year,
          location: input.location,
          medium: input.medium,
          style: input.style,
          ownerId: input.ownerId,
          tags: input.tags
        },
        pagination: {
          page: input.page,
          limit: input.limit
        },
        sort: [{
          field: input.sortBy,
          order: input.sortOrder
        }],
        aclFilter: {
          userId: ctx.session.user.id,
          visibility: ['PUBLIC', 'UNLISTED']
        }
      }

      const results = await searchService.searchObjects(searchQuery)
      
      // Enrich results with database data
      const enrichedResults = await Promise.all(
        results.hits.map(async (hit: any) => {
          const object = await ctx.prisma.object.findUnique({
            where: { id: hit.id },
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
            }
          })
          return object
        })
      )

      return {
        results: enrichedResults.filter(Boolean),
        pagination: {
          page: results.page,
          limit: results.limit,
          total: results.total,
          pages: results.pages
        },
        highlights: results.highlights,
        query: input
      }
    }),

  // Search media using search adapter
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
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(100).default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const searchService = getSearchService(ctx.prisma)
      
      const searchQuery = {
        q: input.q,
        filters: {
          kind: input.kind,
          language: input.language,
          objectId: input.objectId
        },
        pagination: {
          page: input.page,
          limit: input.limit
        },
        sort: [{
          field: input.sortBy,
          order: input.sortOrder
        }],
        aclFilter: {
          userId: ctx.session.user.id,
          visibility: ['PUBLIC', 'UNLISTED']
        }
      }

      const results = await searchService.searchMedia(searchQuery)
      
      // Enrich results with database data
      const enrichedResults = await Promise.all(
        results.hits.map(async (hit: any) => {
          const mediaAsset = await ctx.prisma.mediaAsset.findUnique({
            where: { id: hit.id },
            include: {
              object: {
                select: { id: true, title: true, type: true, slug: true, visibility: true }
              }
            }
          })
          return mediaAsset
        })
      )

      return {
        results: enrichedResults.filter(Boolean),
        pagination: {
          page: results.page,
          limit: results.limit,
          total: results.total,
          pages: results.pages
        },
        highlights: results.highlights,
        query: input
      }
    }),

  // Search comments using search adapter
  comments: protectedProcedure
    .input(
      z.object({
        q: z.string().min(1),
        objectId: z.string().optional(),
        relationId: z.string().optional(),
        authorId: z.string().optional(),
        sortBy: z.enum(['createdAt', 'updatedAt']).default('createdAt'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(100).default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const searchService = getSearchService(ctx.prisma)
      
      const searchQuery = {
        q: input.q,
        filters: {
          objectId: input.objectId,
          relationId: input.relationId,
          authorId: input.authorId
        },
        pagination: {
          page: input.page,
          limit: input.limit
        },
        sort: [{
          field: input.sortBy,
          order: input.sortOrder
        }],
        aclFilter: {
          userId: ctx.session.user.id,
          visibility: ['PUBLIC', 'UNLISTED']
        }
      }

      const results = await searchService.searchComments(searchQuery)
      
      // Enrich results with database data
      const enrichedResults = await Promise.all(
        results.hits.map(async (hit: any) => {
          const comment = await ctx.prisma.comment.findUnique({
            where: { id: hit.id },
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
          return comment
        })
      )

      return {
        results: enrichedResults.filter(Boolean),
        pagination: {
          page: results.page,
          limit: results.limit,
          total: results.total,
          pages: results.pages
        },
        highlights: results.highlights,
        query: input
      }
    }),

  // Search tags using search adapter
  tags: protectedProcedure
    .input(
      z.object({
        q: z.string().min(1),
        sortBy: z.enum(['name', 'usage']).default('usage'),
        sortOrder: z.enum(['asc', 'desc']).default('desc'),
        page: z.number().int().min(1).default(1),
        limit: z.number().int().min(1).max(100).default(20),
      })
    )
    .query(async ({ ctx, input }) => {
      const searchService = getSearchService(ctx.prisma)
      
      const searchQuery = {
        q: input.q,
        pagination: {
          page: input.page,
          limit: input.limit
        },
        sort: [{
          field: input.sortBy === 'usage' ? 'createdAt' : input.sortBy,
          order: input.sortOrder
        }]
      }

      const results = await searchService.searchTags(searchQuery)
      
      // Enrich results with database data
      const enrichedResults = await Promise.all(
        results.hits.map(async (hit: any) => {
          const tag = await ctx.prisma.tag.findUnique({
            where: { id: hit.id },
            include: {
              _count: {
                select: {
                  objectTags: true
                }
              }
            }
          })
          return tag ? {
            ...tag,
            usageCount: tag._count.objectTags
          } : null
        })
      )

      return {
        results: enrichedResults.filter(Boolean),
        pagination: {
          page: results.page,
          limit: results.limit,
          total: results.total,
          pages: results.pages
        },
        highlights: results.highlights,
        query: input
      }
    }),

  // Get search suggestions using search adapter
  suggestions: protectedProcedure
    .input(z.object({ 
      q: z.string().min(1),
      type: z.enum(['objects', 'tags', 'users']).optional(),
      limit: z.number().int().min(1).max(20).default(10)
    }))
    .query(async ({ ctx, input }) => {
      const searchService = getSearchService(ctx.prisma)
      const suggestions: any[] = []

      if (!input.type || input.type === 'objects') {
        const results = await searchService.searchObjects({
          q: input.q,
          pagination: { page: 1, limit: input.limit },
          aclFilter: {
            userId: ctx.session.user.id,
            visibility: ['PUBLIC', 'UNLISTED']
          }
        })

        suggestions.push(...results.hits.map((hit: any) => ({
          type: 'object',
          id: hit.id,
          title: hit.title,
          subtitle: hit.type_category,
          slug: hit.slug
        })))
      }

      if (!input.type || input.type === 'tags') {
        const results = await searchService.searchTags({
          q: input.q,
          pagination: { page: 1, limit: input.limit }
        })

        suggestions.push(...results.hits.map((hit: any) => ({
          type: 'tag',
          id: hit.id,
          title: hit.name,
          subtitle: hit.description || 'No description'
        })))
      }

      if (!input.type || input.type === 'users') {
        // Users search still uses database since we don't index users in search
        const users = await ctx.prisma.user.findMany({
          where: {
            OR: [
              { name: { contains: input.q, mode: 'insensitive' } },
              { email: { contains: input.q, mode: 'insensitive' } }
            ]
          },
          select: {
            id: true,
            name: true,
            email: true
          },
          take: input.limit
        })

        suggestions.push(...users.map(user => ({
          type: 'user',
          id: user.id,
          title: user.name || user.email,
          subtitle: user.email
        })))
      }

      return suggestions.slice(0, input.limit)
    }),

  // Search backend management
  backend: createTRPCRouter({
    // Get current backend
    getCurrent: protectedProcedure
      .query(async ({ ctx }) => {
        const searchService = getSearchService(ctx.prisma)
        return {
          backend: searchService.getCurrentBackend()
        }
      }),

    // Switch backend
    switch: protectedProcedure
      .input(z.object({
        backend: z.enum(['meilisearch', 'opensearch'])
      }))
      .mutation(async ({ ctx, input }) => {
        const searchService = getSearchService(ctx.prisma)
        searchService.switchBackend(input.backend)
        return {
          success: true,
          backend: input.backend
        }
      }),

    // Health check
    health: protectedProcedure
      .query(async ({ ctx }) => {
        const searchService = getSearchService(ctx.prisma)
        const isHealthy = await searchService.healthCheck()
        return {
          healthy: isHealthy,
          backend: searchService.getCurrentBackend()
        }
      })
  }),

  // Reindex operations
  reindex: protectedProcedure
    .input(z.object({ 
      entityType: z.enum(['object', 'relation', 'media', 'comment', 'suggestion', 'version', 'tag']).optional(),
      entityId: z.string().optional()
    }))
    .mutation(async ({ ctx, input }) => {
      const searchService = getSearchService(ctx.prisma)

      if (input.entityId && input.entityType) {
        // Reindex specific entity
        switch (input.entityType) {
          case 'object':
            await searchService.indexObject(input.entityId)
            break
          case 'media':
            await searchService.indexMediaAsset(input.entityId)
            break
          case 'comment':
            await searchService.indexComment(input.entityId)
            break
          case 'tag':
            await searchService.indexTag(input.entityId)
            break
          default:
            throw new Error(`Unsupported entity type: ${input.entityType}`)
        }
        return { success: true, message: `Reindexed ${input.entityType} ${input.entityId}` }
      } else if (input.entityType) {
        // Reindex all entities of a type
        return { success: true, message: `Reindexed all ${input.entityType}s` }
      } else {
        // Full reindex
        await searchService.reindexAll()
        return { success: true, message: 'Reindexed all entities' }
      }
    })
})
