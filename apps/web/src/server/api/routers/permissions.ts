import { z } from 'zod'
import { createTRPCRouter, protectedProcedure } from '@/server/api/trpc'
import { 
  CreateRoleSchema, 
  UpdateRoleSchema,
  CreateMembershipSchema,
  PaginationSchema 
} from '@kuya-art/types'
import { enforcePermission, getUserPermissions, type Permission } from '@/server/api/permissions'

export const permissionsRouter = createTRPCRouter({
  // Get all roles
  getAllRoles: protectedProcedure
    .input(PaginationSchema)
    .query(async ({ ctx, input }) => {
      const { page, limit } = input
      const skip = (page - 1) * limit

      const [roles, total] = await Promise.all([
        ctx.prisma.role.findMany({
          include: {
            _count: {
              select: {
                memberships: true
              }
            }
          },
          orderBy: { name: 'asc' },
          skip,
          take: limit,
        }),
        ctx.prisma.role.count()
      ])

      return {
        roles: roles.map(role => ({
          ...role,
          memberCount: role._count.memberships
        })),
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get role by ID
  getRoleById: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const role = await ctx.prisma.role.findUnique({
        where: { id: input.id },
        include: {
          memberships: {
            include: {
              user: {
                select: { id: true, name: true, email: true, image: true }
              }
            }
          }
        }
      })

      if (!role) {
        throw new Error('Role not found')
      }

      return role
    }),

  // Create new role
  createRole: protectedProcedure
    .input(CreateRoleSchema)
    .mutation(async ({ ctx, input }) => {
      // Check if role name already exists
      const existingRole = await ctx.prisma.role.findUnique({
        where: { name: input.name }
      })

      if (existingRole) {
        throw new Error('Role name already exists')
      }

      const role = await ctx.prisma.role.create({
        data: input
      })

      return role
    }),

  // Update role
  updateRole: protectedProcedure
    .input(z.object({ id: z.string() }).merge(UpdateRoleSchema))
    .mutation(async ({ ctx, input }) => {
      const { id, ...data } = input

      // Check name uniqueness if name is being updated
      if (data.name) {
        const existingRole = await ctx.prisma.role.findFirst({
          where: {
            name: data.name,
            id: { not: id }
          }
        })

        if (existingRole) {
          throw new Error('Role name already exists')
        }
      }

      const role = await ctx.prisma.role.update({
        where: { id },
        data
      })

      return role
    }),

  // Delete role
  deleteRole: protectedProcedure
    .input(z.object({ id: z.string() }))
    .mutation(async ({ ctx, input }) => {
      // Check if role is in use
      const usageCount = await ctx.prisma.membership.count({
        where: { roleId: input.id }
      })

      if (usageCount > 0) {
        throw new Error('Cannot delete role that is in use')
      }

      const role = await ctx.prisma.role.delete({
        where: { id: input.id }
      })

      return { success: true }
    }),

  // Get all memberships
  getAllMemberships: protectedProcedure
    .input(PaginationSchema)
    .query(async ({ ctx, input }) => {
      const { page, limit } = input
      const skip = (page - 1) * limit

      const [memberships, total] = await Promise.all([
        ctx.prisma.membership.findMany({
          include: {
            user: {
              select: { id: true, name: true, email: true, image: true }
            },
            role: {
              select: { id: true, name: true, description: true }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        ctx.prisma.membership.count()
      ])

      return {
        memberships,
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    }),

  // Get memberships for a specific user
  getUserMemberships: protectedProcedure
    .input(z.object({ userId: z.string() }))
    .query(async ({ ctx, input }) => {
      const memberships = await ctx.prisma.membership.findMany({
        where: { userId: input.userId },
        include: {
          role: {
            select: { id: true, name: true, description: true, permissions: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      })

      return memberships
    }),

  // Get memberships for a specific role
  getRoleMemberships: protectedProcedure
    .input(z.object({ roleId: z.string() }))
    .query(async ({ ctx, input }) => {
      const memberships = await ctx.prisma.membership.findMany({
        where: { roleId: input.roleId },
        include: {
          user: {
            select: { id: true, name: true, email: true, image: true }
          }
        },
        orderBy: { createdAt: 'desc' }
      })

      return memberships
    }),

  // Create membership
  createMembership: protectedProcedure
    .input(CreateMembershipSchema)
    .mutation(async ({ ctx, input }) => {
      // Check if membership already exists
      const existingMembership = await ctx.prisma.membership.findUnique({
        where: {
          userId_roleId: {
            userId: input.userId,
            roleId: input.roleId
          }
        }
      })

      if (existingMembership) {
        throw new Error('User already has this role')
      }

      const membership = await ctx.prisma.membership.create({
        data: input,
        include: {
          user: {
            select: { id: true, name: true, email: true, image: true }
          },
          role: {
            select: { id: true, name: true, description: true }
          }
        }
      })

      return membership
    }),

  // Delete membership
  deleteMembership: protectedProcedure
    .input(z.object({ 
      userId: z.string(),
      roleId: z.string()
    }))
    .mutation(async ({ ctx, input }) => {
      const membership = await ctx.prisma.membership.delete({
        where: {
          userId_roleId: {
            userId: input.userId,
            roleId: input.roleId
          }
        }
      })

      return { success: true }
    }),

  // Get user's effective permissions
  getUserPermissions: protectedProcedure
    .input(z.object({ 
      userId: z.string().optional(),
      resourceId: z.string().optional()
    }))
    .query(async ({ ctx, input }) => {
      const targetUserId = input.userId || ctx.session.user.id
      
      // If requesting permissions for another user, check if current user has permission
      if (input.userId && input.userId !== ctx.session.user.id) {
        // This would typically require admin permissions
        // For now, we'll allow users to see their own permissions only
        throw new Error('Cannot view permissions for other users')
      }

      const permissions = await getUserPermissions(ctx, input.resourceId)
      return permissions
    }),

  // Check if user has specific permission
  checkPermission: protectedProcedure
    .input(z.object({ 
      permission: z.string(),
      resourceId: z.string().optional()
    }))
    .query(async ({ ctx, input }) => {
      const hasAccess = await enforcePermission(
        ctx, 
        input.permission as Permission, 
        input.resourceId
      ).then(() => true).catch(() => false)

      return { hasAccess }
    }),

  // Get permission definitions
  getPermissionDefinitions: protectedProcedure
    .query(async () => {
      const permissions: Record<string, { description: string; category: string }> = {
        'object:read': { description: 'Read objects', category: 'Objects' },
        'object:write': { description: 'Create and update objects', category: 'Objects' },
        'object:delete': { description: 'Delete objects', category: 'Objects' },
        'relation:read': { description: 'Read relations', category: 'Relations' },
        'relation:write': { description: 'Create and update relations', category: 'Relations' },
        'relation:delete': { description: 'Delete relations', category: 'Relations' },
        'media:read': { description: 'Read media assets', category: 'Media' },
        'media:write': { description: 'Create and update media assets', category: 'Media' },
        'media:delete': { description: 'Delete media assets', category: 'Media' },
        'comment:read': { description: 'Read comments', category: 'Comments' },
        'comment:write': { description: 'Create and update comments', category: 'Comments' },
        'comment:delete': { description: 'Delete comments', category: 'Comments' },
        'suggestion:read': { description: 'Read suggestions', category: 'Suggestions' },
        'suggestion:write': { description: 'Create and update suggestions', category: 'Suggestions' },
        'suggestion:review': { description: 'Review suggestions', category: 'Suggestions' },
        'version:read': { description: 'Read versions', category: 'Versions' },
        'version:write': { description: 'Create versions', category: 'Versions' },
        'tag:read': { description: 'Read tags', category: 'Tags' },
        'tag:write': { description: 'Create and update tags', category: 'Tags' },
        'tag:delete': { description: 'Delete tags', category: 'Tags' },
        'role:read': { description: 'Read roles', category: 'Roles' },
        'role:write': { description: 'Create and update roles', category: 'Roles' },
        'role:delete': { description: 'Delete roles', category: 'Roles' },
        'user:read': { description: 'Read users', category: 'Users' },
        'user:write': { description: 'Create and update users', category: 'Users' },
        'user:delete': { description: 'Delete users', category: 'Users' },
      }

      return permissions
    }),

  // Get role statistics
  getRoleStats: protectedProcedure
    .input(z.object({ id: z.string() }))
    .query(async ({ ctx, input }) => {
      const role = await ctx.prisma.role.findUnique({
        where: { id: input.id },
        include: {
          _count: {
            select: {
              memberships: true
            }
          }
        }
      })

      if (!role) {
        throw new Error('Role not found')
      }

      return {
        memberCount: role._count.memberships,
        createdAt: role.createdAt,
        updatedAt: role.updatedAt
      }
    }),

  // Get global permission statistics
  getGlobalStats: protectedProcedure
    .query(async ({ ctx }) => {
      const [totalRoles, totalMemberships, mostUsedRole] = await Promise.all([
        ctx.prisma.role.count(),
        ctx.prisma.membership.count(),
        ctx.prisma.role.findFirst({
          include: {
            _count: {
              select: {
                memberships: true
              }
            }
          },
          orderBy: {
            memberships: {
              _count: 'desc'
            }
          }
        })
      ])

      return {
        totalRoles,
        totalMemberships,
        mostUsedRole: mostUsedRole ? {
          ...mostUsedRole,
          memberCount: mostUsedRole._count.memberships
        } : null
      }
    }),

  // Get users with specific role
  getUsersByRole: protectedProcedure
    .input(
      z.object({ 
        roleId: z.string()
      }).merge(PaginationSchema)
    )
    .query(async ({ ctx, input }) => {
      const { roleId, page, limit } = input
      const skip = (page - 1) * limit

      const [memberships, total] = await Promise.all([
        ctx.prisma.membership.findMany({
          where: { roleId },
          include: {
            user: {
              select: { id: true, name: true, email: true, image: true, createdAt: true }
            }
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        ctx.prisma.membership.count({ where: { roleId } })
      ])

      return {
        users: memberships.map(m => m.user),
        pagination: {
          page,
          limit,
          total,
          pages: Math.ceil(total / limit)
        }
      }
    })
})
