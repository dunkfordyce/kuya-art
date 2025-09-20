import { TRPCError } from '@trpc/server'
import { type Session } from 'next-auth'
import { prisma } from '@kuya-art/db'

export type Permission = 
  | 'object:read'
  | 'object:write'
  | 'object:delete'
  | 'relation:read'
  | 'relation:write'
  | 'relation:delete'
  | 'media:read'
  | 'media:write'
  | 'media:delete'
  | 'comment:read'
  | 'comment:write'
  | 'comment:delete'
  | 'suggestion:read'
  | 'suggestion:write'
  | 'suggestion:review'
  | 'version:read'
  | 'version:write'
  | 'tag:read'
  | 'tag:write'
  | 'tag:delete'
  | 'role:read'
  | 'role:write'
  | 'role:delete'
  | 'user:read'
  | 'user:write'
  | 'user:delete'

export interface PermissionContext {
  session: Session
  prisma: typeof prisma
}

/**
 * Check if a user has a specific permission
 */
export async function hasPermission(
  context: PermissionContext,
  permission: Permission,
  resourceId?: string
): Promise<boolean> {
  const { session, prisma } = context

  if (!session?.user?.id) {
    return false
  }

  // Get user's roles and permissions
  const userWithRoles = await prisma.user.findUnique({
    where: { id: session.user.id },
    include: {
      memberships: {
        include: {
          role: true,
        },
      },
    },
  })

  if (!userWithRoles) {
    return false
  }

  // Check if user has the permission through any of their roles
  for (const membership of userWithRoles.memberships) {
    const rolePermissions = membership.role.permissions as Record<string, boolean>
    if (rolePermissions[permission] === true) {
      return true
    }
  }

  // Check ownership-based permissions for specific resources
  if (resourceId) {
    return await checkOwnershipPermission(context, permission, resourceId)
  }

  return false
}

/**
 * Check ownership-based permissions
 */
async function checkOwnershipPermission(
  context: PermissionContext,
  permission: Permission,
  resourceId: string
): Promise<boolean> {
  const { session, prisma } = context

  if (!session?.user?.id) {
    return false
  }

  // Check object ownership
  if (permission.startsWith('object:')) {
    const object = await prisma.object.findUnique({
      where: { id: resourceId },
      select: { ownerId: true, visibility: true },
    })

    if (!object) {
      return false
    }

    // Owner has all permissions
    if (object.ownerId === session.user.id) {
      return true
    }

    // Public objects can be read by anyone
    if (permission === 'object:read' && object.visibility === 'PUBLIC') {
      return true
    }

    return false
  }

  // Check relation ownership (through source object)
  if (permission.startsWith('relation:')) {
    const relation = await prisma.relation.findUnique({
      where: { id: resourceId },
      include: {
        fromObject: {
          select: { ownerId: true, visibility: true },
        },
      },
    })

    if (!relation) {
      return false
    }

    // Source object owner has all permissions
    if (relation.fromObject.ownerId === session.user.id) {
      return true
    }

    // Public relations can be read by anyone
    if (permission === 'relation:read' && relation.fromObject.visibility === 'PUBLIC') {
      return true
    }

    return false
  }

  // Check media asset ownership (through object)
  if (permission.startsWith('media:')) {
    const mediaAsset = await prisma.mediaAsset.findUnique({
      where: { id: resourceId },
      include: {
        object: {
          select: { ownerId: true, visibility: true },
        },
      },
    })

    if (!mediaAsset?.object) {
      return false
    }

    // Object owner has all permissions
    if (mediaAsset.object.ownerId === session.user.id) {
      return true
    }

    // Public media can be read by anyone
    if (permission === 'media:read' && mediaAsset.object.visibility === 'PUBLIC') {
      return true
    }

    return false
  }

  // Check comment ownership
  if (permission.startsWith('comment:')) {
    const comment = await prisma.comment.findUnique({
      where: { id: resourceId },
      select: { authorId: true },
    })

    if (!comment) {
      return false
    }

    // Author has all permissions
    if (comment.authorId === session.user.id) {
      return true
    }

    // For read permissions, check if the associated object is public
    if (permission === 'comment:read') {
      const commentWithObject = await prisma.comment.findUnique({
        where: { id: resourceId },
        include: {
          object: {
            select: { visibility: true },
          },
        },
      })

      return commentWithObject?.object?.visibility === 'PUBLIC'
    }

    return false
  }

  // Check suggestion ownership
  if (permission.startsWith('suggestion:')) {
    const suggestion = await prisma.suggestion.findUnique({
      where: { id: resourceId },
      include: {
        object: {
          select: { ownerId: true, visibility: true },
        },
      },
    })

    if (!suggestion) {
      return false
    }

    // Author has read/write permissions
    if (suggestion.authorId === session.user.id) {
      return permission !== 'suggestion:review'
    }

    // Object owner can review suggestions
    if (permission === 'suggestion:review' && suggestion.object.ownerId === session.user.id) {
      return true
    }

    // Public suggestions can be read by anyone
    if (permission === 'suggestion:read' && suggestion.object.visibility === 'PUBLIC') {
      return true
    }

    return false
  }

  // Check version ownership (through object)
  if (permission.startsWith('version:')) {
    const version = await prisma.version.findUnique({
      where: { id: resourceId },
      include: {
        object: {
          select: { ownerId: true, visibility: true },
        },
      },
    })

    if (!version) {
      return false
    }

    // Object owner has all permissions
    if (version.object.ownerId === session.user.id) {
      return true
    }

    // Public versions can be read by anyone
    if (permission === 'version:read' && version.object.visibility === 'PUBLIC') {
      return true
    }

    return false
  }

  // Check tag permissions (tags are global, but object-tag relationships are object-specific)
  if (permission.startsWith('tag:')) {
    if (permission === 'tag:read') {
      return true // Tags are generally readable by everyone
    }

    // For write/delete, check if user owns any objects with this tag
    const objectTag = await prisma.objectTag.findFirst({
      where: { tagId: resourceId },
      include: {
        object: {
          select: { ownerId: true },
        },
      },
    })

    return objectTag?.object.ownerId === session.user.id
  }

  return false
}

/**
 * Enforce a permission - throws TRPCError if permission is denied
 */
export async function enforcePermission(
  context: PermissionContext,
  permission: Permission,
  resourceId?: string
): Promise<void> {
  const hasAccess = await hasPermission(context, permission, resourceId)
  
  if (!hasAccess) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: `Permission denied: ${permission}`,
    })
  }
}

/**
 * Get user's effective permissions for a resource
 */
export async function getUserPermissions(
  context: PermissionContext,
  resourceId?: string
): Promise<Permission[]> {
  const permissions: Permission[] = []
  
  const allPermissions: Permission[] = [
    'object:read', 'object:write', 'object:delete',
    'relation:read', 'relation:write', 'relation:delete',
    'media:read', 'media:write', 'media:delete',
    'comment:read', 'comment:write', 'comment:delete',
    'suggestion:read', 'suggestion:write', 'suggestion:review',
    'version:read', 'version:write',
    'tag:read', 'tag:write', 'tag:delete',
    'role:read', 'role:write', 'role:delete',
    'user:read', 'user:write', 'user:delete',
  ]

  for (const permission of allPermissions) {
    if (await hasPermission(context, permission, resourceId)) {
      permissions.push(permission)
    }
  }

  return permissions
}
