# Authentication and RBAC Setup

This document describes the authentication and role-based access control (RBAC) system implemented in the Kuya Art application.

## Overview

The system uses Auth.js (NextAuth.js) with both email/password and Google OAuth authentication, Prisma adapter for session management, and a comprehensive RBAC system with object-level ACL.

## Features

- ✅ Email/password authentication with bcrypt password hashing
- ✅ Google OAuth integration
- ✅ Prisma adapter for session management
- ✅ Role-based access control (RBAC) with 4 roles: viewer, commenter, editor, admin
- ✅ Object-level ACL with visibility settings (PRIVATE, UNLISTED, PUBLIC)
- ✅ User and group-based permissions
- ✅ Middleware for route protection
- ✅ Search integration with ACL filtering

## Authentication Setup

### 1. Environment Variables

Add these to your `.env.local` file:

```env
# NextAuth.js
NEXTAUTH_URL=http://localhost:3000
NEXTAUTH_SECRET=your-secret-key

# Google OAuth (optional)
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Admin user (for seeding)
ADMIN_EMAIL=admin@kuya-art.com
ADMIN_PASSWORD=admin123
```

### 2. Database Migration

Run the database migration to add the new fields:

```bash
cd packages/db
pnpm db:migrate
```

### 3. Seed the Database

Create default roles and admin user:

```bash
cd packages/db
pnpm db:seed
```

## Role Hierarchy

The system implements a role hierarchy where higher roles inherit permissions from lower roles:

1. **Viewer** (Level 1)
   - Can view public and accessible content
   - Cannot comment, edit, or delete

2. **Commenter** (Level 2)
   - All viewer permissions
   - Can comment on accessible content

3. **Editor** (Level 3)
   - All commenter permissions
   - Can edit accessible content

4. **Admin** (Level 4)
   - All editor permissions
   - Can delete content
   - Can manage users and roles
   - Full system access

## Object Visibility and ACL

Objects have three visibility levels:

- **PUBLIC**: Visible to everyone, commenters+ can comment
- **UNLISTED**: Only visible to explicitly allowed users
- **PRIVATE**: Only visible to explicitly allowed users, editors+ can edit

### ACL Fields

Each object includes:
- `visibility`: PRIVATE | UNLISTED | PUBLIC
- `allowedUserIds`: Array of user IDs with access
- `allowedGroupIds`: Array of group IDs with access (for future group support)

## Usage Examples

### 1. Protecting API Routes

```typescript
import { requireAuth, requireRole, ROLES } from '@/lib/middleware'

// Require authentication
export const GET = requireAuth(async (request, context) => {
  return Response.json({ user: context.user })
})

// Require specific role
export const POST = requireRole(ROLES.EDITOR, async (request, context) => {
  return Response.json({ message: 'Editor access granted' })
})
```

### 2. Checking Object Permissions

```typescript
import { createAuthContext } from '@/lib/middleware'

const authContext = await createAuthContext(request)

// Check if user can view an object
const canView = await authContext.canView(objectId)

// Check if user can edit an object
const canEdit = await authContext.canEdit(objectId)
```

### 3. Search with ACL Filtering

```typescript
import { searchWithACL } from '@/lib/search-with-acl'

const results = await searchWithACL(searchBackend, 'objects', {
  user: authContext.user,
  query: 'search term',
  pagination: { page: 1, limit: 20 }
})
```

### 4. User Registration

```typescript
// POST /api/auth/register
{
  "email": "user@example.com",
  "password": "password123",
  "name": "John Doe" // optional
}
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - User registration
- `POST /api/auth/signin` - Sign in (handled by NextAuth.js)
- `GET /api/auth/signin` - Sign in page
- `POST /api/auth/signout` - Sign out

### Protected Routes
- `GET /api/example-protected` - Requires authentication
- `POST /api/example-protected` - Requires admin role

## Frontend Components

### Sign In Form
The sign-in form supports both email/password and Google authentication:

```tsx
import { SignInForm } from '@/components/signin-form'

<SignInForm />
```

### Registration Page
Users can register at `/auth/register` with email and password.

## Security Considerations

1. **Password Hashing**: Uses bcrypt with 12 rounds
2. **Session Management**: JWT tokens with Prisma session storage
3. **Role Validation**: Server-side role checking on all protected routes
4. **ACL Enforcement**: Object-level permissions checked on every access
5. **Input Validation**: Zod schemas for all user inputs

## Database Schema

### User Model
```prisma
model User {
  id            String    @id @default(cuid())
  email         String    @unique
  name          String?
  image         String?
  password      String?   // For email/password auth
  emailVerified DateTime?
  // ... other fields
}
```

### Object Model
```prisma
model Object {
  id               String   @id @default(cuid())
  // ... other fields
  visibility       Visibility @default(PRIVATE)
  allowedUserIds   String[] // ACL field
  allowedGroupIds  String[] // ACL field
  // ... other fields
}
```

### Role Models
```prisma
model Role {
  id          String   @id @default(cuid())
  name        String   @unique
  description String?
  permissions Json     // Role permissions
}

model Membership {
  id     String @id @default(cuid())
  userId String
  roleId String
  // Relations
  user User @relation(fields: [userId], references: [id])
  role Role @relation(fields: [roleId], references: [id])
}
```

## Development

### Adding New Roles
1. Add role to `ROLES` constant in `middleware.ts`
2. Update role hierarchy in `roleHierarchy` object
3. Seed the new role in `seed-roles.ts`

### Adding New Permissions
1. Update permission checking functions in `middleware.ts`
2. Update ACL utility functions in `acl-utils.ts`
3. Update search filtering logic if needed

### Testing
- Use the seeded admin user: `admin@kuya-art.com` / `admin123`
- Test user: `test@example.com` (commenter role)

## Troubleshooting

### Common Issues

1. **Session not persisting**: Check `NEXTAUTH_SECRET` is set
2. **Google OAuth not working**: Verify client ID and secret
3. **Permission denied**: Check user roles and object ACL settings
4. **Database errors**: Ensure migrations are up to date

### Debug Mode
Set `NEXTAUTH_DEBUG=true` in your environment for detailed auth logs.
