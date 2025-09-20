import { NextRequest } from 'next/server'
import { requireAuth, requireRole, ROLES } from '@/lib/middleware'

// Example: Protected route that requires authentication
export const GET = requireAuth(async (request: NextRequest, context) => {
  return Response.json({
    message: 'This is a protected route',
    user: context.user,
    isAuthenticated: context.isAuthenticated
  })
})

// Example: Admin-only route
export const POST = requireRole(ROLES.ADMIN, async (request: NextRequest, context) => {
  return Response.json({
    message: 'This is an admin-only route',
    user: context.user
  })
})
