import { SearchQuery } from '@kuya-art/types'
import { UserWithRoles, ROLES, Role } from './middleware'

/**
 * Creates ACL filters for search queries based on user permissions
 */
export function createACLFilter(user: UserWithRoles | null): SearchQuery['aclFilter'] {
  if (!user) {
    // Unauthenticated users can only see public content
    return {
      visibility: ['PUBLIC']
    }
  }

  const { id: userId, roles } = user

  // Admin can see everything
  if (roles.includes(ROLES.ADMIN)) {
    return undefined // No ACL filtering for admins
  }

  // Build visibility filter based on user roles
  const visibilityFilter: string[] = ['PUBLIC']
  
  // Users with commenter+ roles can see unlisted content they have access to
  if (hasRolePermission(roles, ROLES.COMMENTER)) {
    visibilityFilter.push('UNLISTED')
  }

  return {
    userId,
    userRoles: roles,
    visibility: visibilityFilter,
    allowedUserIds: [userId], // Include objects where user is explicitly allowed
    ownerIds: [userId] // Include objects owned by the user
  }
}

/**
 * Checks if user has permission for a specific role
 */
function hasRolePermission(userRoles: string[], requiredRole: Role): boolean {
  if (userRoles.includes(ROLES.ADMIN)) return true
  
  const roleHierarchy: Record<Role, number> = {
    [ROLES.VIEWER]: 1,
    [ROLES.COMMENTER]: 2,
    [ROLES.EDITOR]: 3,
    [ROLES.ADMIN]: 4
  }
  
  const userMaxLevel = Math.max(
    ...userRoles.map(role => roleHierarchy[role as Role] || 0)
  )
  
  return userMaxLevel >= roleHierarchy[requiredRole]
}

/**
 * Transforms search results to include ACL metadata
 */
export function addACLMetadata<T extends Record<string, any>>(
  results: T[],
  user: UserWithRoles | null
): (T & { _acl: { canView: boolean; canEdit: boolean; canComment: boolean; canDelete: boolean } })[] {
  if (!user) {
    return results.map(result => ({
      ...result,
      _acl: {
        canView: result.visibility === 'PUBLIC',
        canEdit: false,
        canComment: false,
        canDelete: false
      }
    }))
  }

  return results.map(result => {
    const isOwner = result.owner_id === user.id
    const isAllowed = result.allowed_user_ids?.includes(user.id) || false
    const isPublic = result.visibility === 'PUBLIC'
    const isUnlisted = result.visibility === 'UNLISTED'
    const isPrivate = result.visibility === 'PRIVATE'

    // Determine permissions based on visibility and user roles
    let canView = false
    let canEdit = false
    let canComment = false
    let canDelete = false

    if (isOwner || user.roles.includes(ROLES.ADMIN)) {
      // Owner and admin have full permissions
      canView = canEdit = canComment = canDelete = true
    } else if (isPublic) {
      // Public objects: anyone can view, commenters+ can comment
      canView = true
      canComment = hasRolePermission(user.roles, ROLES.COMMENTER)
    } else if (isUnlisted && isAllowed) {
      // Unlisted objects: only allowed users can view
      canView = true
      canComment = hasRolePermission(user.roles, ROLES.COMMENTER)
    } else if (isPrivate && isAllowed) {
      // Private objects: only allowed users can access
      canView = true
      canComment = hasRolePermission(user.roles, ROLES.COMMENTER)
      canEdit = hasRolePermission(user.roles, ROLES.EDITOR)
      canDelete = hasRolePermission(user.roles, ROLES.ADMIN)
    }

    return {
      ...result,
      _acl: {
        canView,
        canEdit,
        canComment,
        canDelete
      }
    }
  })
}

/**
 * Filters search results based on user permissions
 */
export function filterResultsByACL<T extends Record<string, any>>(
  results: T[],
  user: UserWithRoles | null
): T[] {
  return results.filter(result => {
    if (!user) {
      return result.visibility === 'PUBLIC'
    }

    const isOwner = result.owner_id === user.id
    const isAllowed = result.allowed_user_ids?.includes(user.id) || false
    const isPublic = result.visibility === 'PUBLIC'
    const isUnlisted = result.visibility === 'UNLISTED'
    const isPrivate = result.visibility === 'PRIVATE'

    // Admin can see everything
    if (user.roles.includes(ROLES.ADMIN)) {
      return true
    }

    // Owner can see their own objects
    if (isOwner) {
      return true
    }

    // Public objects are visible to everyone
    if (isPublic) {
      return true
    }

    // Unlisted and private objects require explicit access
    if ((isUnlisted || isPrivate) && isAllowed) {
      return true
    }

    return false
  })
}
