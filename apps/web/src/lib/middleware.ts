import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from './auth'
import { prisma } from '@kuya-art/db'

// Role hierarchy: admin > editor > commenter > viewer
export const ROLES = {
  VIEWER: 'viewer',
  COMMENTER: 'commenter', 
  EDITOR: 'editor',
  ADMIN: 'admin'
} as const

export type Role = typeof ROLES[keyof typeof ROLES]

export interface UserWithRoles {
  id: string
  email: string
  name: string | null
  image: string | null
  roles: string[]
}

export interface AuthContext {
  user: UserWithRoles | null
  isAuthenticated: boolean
  hasRole: (role: Role) => boolean
  hasAnyRole: (roles: Role[]) => boolean
  canView: (objectId: string) => Promise<boolean>
  canEdit: (objectId: string) => Promise<boolean>
  canComment: (objectId: string) => Promise<boolean>
  canDelete: (objectId: string) => Promise<boolean>
}

// Role hierarchy check
const roleHierarchy: Record<Role, number> = {
  [ROLES.VIEWER]: 1,
  [ROLES.COMMENTER]: 2,
  [ROLES.EDITOR]: 3,
  [ROLES.ADMIN]: 4
}

export function hasRolePermission(userRoles: string[], requiredRole: Role): boolean {
  if (userRoles.includes(ROLES.ADMIN)) return true
  
  const userMaxLevel = Math.max(
    ...userRoles.map(role => roleHierarchy[role as Role] || 0)
  )
  
  return userMaxLevel >= roleHierarchy[requiredRole]
}

export async function createAuthContext(request: NextRequest): Promise<AuthContext> {
  const session = await getServerSession(authOptions)
  
  if (!session?.user) {
    return {
      user: null,
      isAuthenticated: false,
      hasRole: () => false,
      hasAnyRole: () => false,
      canView: async () => false,
      canEdit: async () => false,
      canComment: async () => false,
      canDelete: async () => false,
    }
  }

  const userRoles = (session.user as any).roles || []
  const user: UserWithRoles = {
    id: session.user.id!,
    email: session.user.email!,
    name: session.user.name,
    image: session.user.image,
    roles: userRoles
  }

  return {
    user,
    isAuthenticated: true,
    hasRole: (role: Role) => hasRolePermission(userRoles, role),
    hasAnyRole: (roles: Role[]) => roles.some(role => hasRolePermission(userRoles, role)),
    canView: async (objectId: string) => {
      return checkObjectPermission(objectId, user.id, userRoles, 'view')
    },
    canEdit: async (objectId: string) => {
      return checkObjectPermission(objectId, user.id, userRoles, 'edit')
    },
    canComment: async (objectId: string) => {
      return checkObjectPermission(objectId, user.id, userRoles, 'comment')
    },
    canDelete: async (objectId: string) => {
      return checkObjectPermission(objectId, user.id, userRoles, 'delete')
    },
  }
}

async function checkObjectPermission(
  objectId: string, 
  userId: string, 
  userRoles: string[], 
  action: 'view' | 'edit' | 'comment' | 'delete'
): Promise<boolean> {
  // Admin can do everything
  if (userRoles.includes(ROLES.ADMIN)) return true

  try {
    const object = await prisma.object.findUnique({
      where: { id: objectId },
      select: {
        id: true,
        ownerId: true,
        visibility: true,
        allowedUserIds: true,
        allowedGroupIds: true
      }
    })

    if (!object) return false

    // Owner can do everything
    if (object.ownerId === userId) return true

    // Check visibility
    if (object.visibility === 'PUBLIC') {
      // Public objects: anyone can view, commenters+ can comment
      if (action === 'view') return true
      if (action === 'comment') return hasRolePermission(userRoles, ROLES.COMMENTER)
      return false
    }

    if (object.visibility === 'UNLISTED') {
      // Unlisted objects: only allowed users can view
      if (!object.allowedUserIds.includes(userId)) return false
      if (action === 'view') return true
      if (action === 'comment') return hasRolePermission(userRoles, ROLES.COMMENTER)
      return false
    }

    if (object.visibility === 'PRIVATE') {
      // Private objects: only allowed users can access
      if (!object.allowedUserIds.includes(userId)) return false
      
      if (action === 'view') return true
      if (action === 'comment') return hasRolePermission(userRoles, ROLES.COMMENTER)
      if (action === 'edit') return hasRolePermission(userRoles, ROLES.EDITOR)
      if (action === 'delete') return hasRolePermission(userRoles, ROLES.ADMIN)
    }

    return false
  } catch (error) {
    console.error('Error checking object permission:', error)
    return false
  }
}

// Middleware wrapper for API routes
export function withAuth(
  handler: (request: NextRequest, context: AuthContext) => Promise<NextResponse>
) {
  return async (request: NextRequest) => {
    const authContext = await createAuthContext(request)
    return handler(request, authContext)
  }
}

// Middleware wrapper for API routes that require authentication
export function requireAuth(
  handler: (request: NextRequest, context: AuthContext) => Promise<NextResponse>
) {
  return async (request: NextRequest) => {
    const authContext = await createAuthContext(request)
    
    if (!authContext.isAuthenticated) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }
    
    return handler(request, authContext)
  }
}

// Middleware wrapper for API routes that require specific roles
export function requireRole(
  requiredRole: Role,
  handler: (request: NextRequest, context: AuthContext) => Promise<NextResponse>
) {
  return async (request: NextRequest) => {
    const authContext = await createAuthContext(request)
    
    if (!authContext.isAuthenticated) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }
    
    if (!authContext.hasRole(requiredRole)) {
      return NextResponse.json(
        { error: `Role '${requiredRole}' required` },
        { status: 403 }
      )
    }
    
    return handler(request, authContext)
  }
}

// Middleware wrapper for API routes that require any of the specified roles
export function requireAnyRole(
  requiredRoles: Role[],
  handler: (request: NextRequest, context: AuthContext) => Promise<NextResponse>
) {
  return async (request: NextRequest) => {
    const authContext = await createAuthContext(request)
    
    if (!authContext.isAuthenticated) {
      return NextResponse.json(
        { error: 'Authentication required' },
        { status: 401 }
      )
    }
    
    if (!authContext.hasAnyRole(requiredRoles)) {
      return NextResponse.json(
        { error: `One of these roles required: ${requiredRoles.join(', ')}` },
        { status: 403 }
      )
    }
    
    return handler(request, authContext)
  }
}
