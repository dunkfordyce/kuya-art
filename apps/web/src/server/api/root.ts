import { createTRPCRouter } from '@/server/api/trpc'
import { artworkRouter } from '@/server/api/routers/artwork'
import { objectsRouter } from '@/server/api/routers/objects'
import { relationsRouter } from '@/server/api/routers/relations'
import { mediaRouter } from '@/server/api/routers/media'
import { commentsRouter } from '@/server/api/routers/comments'
import { suggestionsRouter } from '@/server/api/routers/suggestions'
import { versionsRouter } from '@/server/api/routers/versions'
import { tagsRouter } from '@/server/api/routers/tags'
import { searchRouter } from '@/server/api/routers/search'
import { searchAdapterRouter } from '@/server/api/routers/search-adapter'
import { permissionsRouter } from '@/server/api/routers/permissions'

export const appRouter = createTRPCRouter({
  artwork: artworkRouter,
  objects: objectsRouter,
  relations: relationsRouter,
  media: mediaRouter,
  comments: commentsRouter,
  suggestions: suggestionsRouter,
  versions: versionsRouter,
  tags: tagsRouter,
  search: searchRouter,
  searchAdapter: searchAdapterRouter,
  permissions: permissionsRouter,
})

export type AppRouter = typeof appRouter
