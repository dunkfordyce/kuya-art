# Database Migration Guide

## Overview

This guide outlines the migration from the existing schema to the new object-centric model structure. The new schema provides a flexible foundation for managing various types of content (artworks, collections, projects, etc.) with rich metadata, relationships, and collaborative features.

## Schema Changes Summary

### New Models Added
- `Object` - Core entity model replacing `Artwork` and `Collection`
- `Relation` - Object-to-object relationships
- `MediaAsset` - File attachments with processing metadata
- `Comment` - Comments on objects and relations
- `Suggestion` - Collaborative editing suggestions
- `Version` - Object versioning and change tracking
- `Tag` & `ObjectTag` - Tagging system
- `Role` & `Membership` - RBAC system

### Models Removed
- `Artwork` - Migrated to `Object` with type="artwork"
- `Collection` - Migrated to `Object` with type="collection"
- `ProcessingJob` - Functionality moved to `MediaAsset` metadata

## Migration Steps

### 1. Backup Current Database
```bash
# Create backup before migration
pg_dump $DATABASE_URL > backup_$(date +%Y%m%d_%H%M%S).sql
```

### 2. Generate Initial Migration
```bash
cd packages/db
npx prisma migrate dev --name "object_centric_redesign"
```

### 3. Data Migration Script

Create a data migration script to transfer existing data:

```sql
-- Migrate Artworks to Objects
INSERT INTO objects (id, type, slug, title, summary, custom_fields, visibility, owner_id, created_at, updated_at)
SELECT 
  id,
  'artwork' as type,
  LOWER(REPLACE(REPLACE(title, ' ', '-'), '/', '-')) as slug,
  title,
  description as summary,
  jsonb_build_object(
    'filename', filename,
    'mimeType', "mimeType",
    'size', size,
    'width', width,
    'height', height,
    'metadata', metadata,
    'tags', to_jsonb(tags)
  ) as custom_fields,
  CASE WHEN "isPublic" THEN 'PUBLIC' ELSE 'PRIVATE' END as visibility,
  "userId" as owner_id,
  "createdAt" as created_at,
  "updatedAt" as updated_at
FROM artworks;

-- Migrate Collections to Objects
INSERT INTO objects (id, type, slug, title, summary, custom_fields, visibility, owner_id, created_at, updated_at)
SELECT 
  id,
  'collection' as type,
  LOWER(REPLACE(REPLACE(name, ' ', '-'), '/', '-')) as slug,
  name as title,
  description as summary,
  '{}'::jsonb as custom_fields,
  CASE WHEN "isPublic" THEN 'PUBLIC' ELSE 'PRIVATE' END as visibility,
  "userId" as owner_id,
  "createdAt" as created_at,
  "updatedAt" as updated_at
FROM collections;

-- Create MediaAssets from Artwork metadata
INSERT INTO media_assets (id, object_id, kind, storage_key, metadata, created_at, updated_at)
SELECT 
  gen_random_uuid()::text as id,
  id as object_id,
  CASE 
    WHEN "mimeType" LIKE 'image/%' THEN 'IMAGE'
    WHEN "mimeType" LIKE 'video/%' THEN 'VIDEO'
    WHEN "mimeType" LIKE 'audio/%' THEN 'AUDIO'
    ELSE 'OTHER'
  END as kind,
  filename as storage_key,
  jsonb_build_object(
    'mimeType', "mimeType",
    'size', size,
    'width', width,
    'height', height,
    'originalMetadata', metadata
  ) as metadata,
  "createdAt" as created_at,
  "updatedAt" as updated_at
FROM artworks;

-- Migrate Collection-Artwork relationships to Relations
INSERT INTO relations (id, from_id, to_id, type, created_at, updated_at)
SELECT 
  gen_random_uuid()::text as id,
  c.id as from_id,
  ca."artworkId" as to_id,
  'contains' as type,
  c."createdAt" as created_at,
  c."updatedAt" as updated_at
FROM collections c
JOIN "_CollectionToArtwork" ca ON c.id = ca."A";

-- Create initial roles
INSERT INTO roles (id, name, description, permissions, created_at, updated_at) VALUES
(gen_random_uuid()::text, 'admin', 'System Administrator', '{"all": true}'::jsonb, NOW(), NOW()),
(gen_random_uuid()::text, 'editor', 'Content Editor', '{"objects": {"create": true, "edit": true, "delete": true}}'::jsonb, NOW(), NOW()),
(gen_random_uuid()::text, 'viewer', 'Content Viewer', '{"objects": {"read": true}}'::jsonb, NOW(), NOW());

-- Assign admin role to existing users (optional)
INSERT INTO memberships (id, user_id, role_id, created_at, updated_at)
SELECT 
  gen_random_uuid()::text as id,
  u.id as user_id,
  r.id as role_id,
  NOW() as created_at,
  NOW() as updated_at
FROM users u
CROSS JOIN roles r
WHERE r.name = 'admin';
```

### 4. Update Application Code

#### Update TypeScript Types
```typescript
// packages/types/src/index.ts
export interface Object {
  id: string;
  type: string;
  slug: string;
  title: string;
  summary?: string;
  customFields?: Record<string, any>;
  visibility: 'PRIVATE' | 'UNLISTED' | 'PUBLIC';
  ownerId: string;
  year?: number;
  location?: string;
  medium?: string;
  style?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface MediaAsset {
  id: string;
  objectId?: string;
  kind: 'IMAGE' | 'VIDEO' | 'AUDIO' | 'DOCUMENT' | 'ARCHIVE' | 'OTHER';
  storageKey: string;
  metadata?: Record<string, any>;
  thumbUrls?: Record<string, string>;
  extractedText?: string;
  ocrText?: string;
  transcriptText?: string;
  language?: string;
  createdAt: Date;
  updatedAt: Date;
}
```

#### Update API Routes
```typescript
// apps/web/src/server/api/routers/artwork.ts
// Rename to object.ts and update to use new Object model
export const objectRouter = router({
  list: publicProcedure
    .input(z.object({
      type: z.string().optional(),
      visibility: z.enum(['PRIVATE', 'UNLISTED', 'PUBLIC']).optional(),
      year: z.number().optional(),
      location: z.string().optional(),
    }))
    .query(async ({ input, ctx }) => {
      return ctx.db.object.findMany({
        where: {
          ...(input.type && { type: input.type }),
          ...(input.visibility && { visibility: input.visibility }),
          ...(input.year && { year: input.year }),
          ...(input.location && { location: input.location }),
        },
        include: {
          mediaAssets: true,
          objectTags: {
            include: { tag: true }
          },
          owner: true,
        },
      });
    }),
});
```

### 5. Update Worker Processing

```typescript
// apps/worker/src/processors/metadata.ts
export async function processMetadata(job: Job) {
  const { objectId, mediaAssetId } = job.data;
  
  // Update MediaAsset with extracted metadata
  await db.mediaAsset.update({
    where: { id: mediaAssetId },
    data: {
      metadata: extractedMetadata,
      extractedText: textContent,
    },
  });
  
  // Update Object with indexed fields
  await db.object.update({
    where: { id: objectId },
    data: {
      year: extractedMetadata.year,
      location: extractedMetadata.location,
      medium: extractedMetadata.medium,
      style: extractedMetadata.style,
    },
  });
}
```

### 6. Environment Variables

Update your environment variables to include any new database configurations:

```env
# .env
DATABASE_URL="postgresql://user:password@localhost:5432/kuya_art"
```

### 7. Testing Migration

```bash
# Test the migration
cd packages/db
npx prisma db push
npx prisma generate

# Run seed script to populate initial data
npm run seed
```

## Post-Migration Tasks

### 1. Update Frontend Components
- Update `artwork-grid.tsx` to work with the new Object model
- Modify `upload-button.tsx` to create Objects instead of Artworks
- Update any hardcoded references to old model names

### 2. Update Search and Filtering
- Implement new filtering based on indexed fields (year, location, medium, style)
- Update search to work with the new Object structure
- Add support for relation-based queries

### 3. Performance Optimization
- Monitor query performance with new indexes
- Add additional indexes based on usage patterns
- Consider partitioning for large datasets

### 4. Data Validation
- Verify all existing data migrated correctly
- Check that relationships are preserved
- Validate that file references still work

## Rollback Plan

If issues arise, you can rollback using the backup:

```bash
# Restore from backup
psql $DATABASE_URL < backup_YYYYMMDD_HHMMSS.sql

# Or reset to previous migration
npx prisma migrate reset
```

## Key Benefits of New Schema

1. **Flexibility**: Single Object model can represent any content type
2. **Extensibility**: Custom fields allow for type-specific metadata
3. **Relationships**: Rich relationship modeling between objects
4. **Collaboration**: Built-in commenting and suggestion system
5. **Versioning**: Complete change tracking and rollback capability
6. **Performance**: Optimized indexes for common queries
7. **RBAC**: Role-based access control for enterprise features

## Next Steps

1. Run the migration in a development environment first
2. Test all existing functionality
3. Update application code to use new models
4. Deploy to staging for thorough testing
5. Schedule production migration during maintenance window
