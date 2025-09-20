import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { CreateArtworkSchema, UpdateArtworkSchema } from '@kuya-art/types'

export const artworkRouter = createTRPCRouter({
  getAll: protectedProcedure.query(async ({ ctx }) => {
    return ctx.prisma.artwork.findMany({
      where: {
        userId: ctx.session.user.id,
      },
      orderBy: {
        createdAt: 'desc',
      },
    })
  }),

  getById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      return ctx.prisma.artwork.findFirst({
        where: {
          id: input.id,
          userId: ctx.session.user.id,
        },
      })
    }),

  create: protectedProcedure
    .input(CreateArtworkSchema)
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.artwork.create({
        data: {
          ...input,
          userId: ctx.session.user.id,
        },
      })
    }),

  update: protectedProcedure
    .input(z.object({ id: z.string() }).merge(UpdateArtworkSchema))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input
      return ctx.prisma.artwork.update({
        where: {
          id,
          userId: ctx.session.user.id,
        },
        data,
      })
    }),

  delete: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      return ctx.prisma.artwork.delete({
        where: {
          id: input.id,
          userId: ctx.session.user.id,
        },
      })
    }),
})
