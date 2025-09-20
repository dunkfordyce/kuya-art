import { z } from 'zod'

// ============================================================================
// ENUMS
// ============================================================================

export const VisibilitySchema = z.enum(['PRIVATE', 'UNLISTED', 'PUBLIC'])
export const MediaKindSchema = z.enum(['IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT', 'ARCHIVE', 'OTHER'])
export const SuggestionStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED', 'MERGED'])

// ============================================================================
// USER SCHEMAS
// ============================================================================

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().nullable(),
  image: z.string().nullable(),
  emailVerified: z.date().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const CreateUserSchema = z.object({
  email: z.string().email(),
  name: z.string().optional(),
  image: z.string().optional(),
})

export const UpdateUserSchema = z.object({
  name: z.string().optional(),
  image: z.string().optional(),
})

// ============================================================================
// OBJECT SCHEMAS
// ============================================================================

export const ObjectSchema = z.object({
  id: z.string(),
  type: z.string(),
  slug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  customFields: z.record(z.any()).nullable(),
  visibility: VisibilitySchema,
  ownerId: z.string(),
  year: z.number().nullable(),
  location: z.string().nullable(),
  medium: z.string().nullable(),
  style: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const CreateObjectSchema = z.object({
  type: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  summary: z.string().optional(),
  customFields: z.record(z.any()).optional(),
  visibility: VisibilitySchema.default('PRIVATE'),
  year: z.number().int().min(1000).max(new Date().getFullYear() + 10).optional(),
  location: z.string().optional(),
  medium: z.string().optional(),
  style: z.string().optional(),
})

export const UpdateObjectSchema = z.object({
  type: z.string().min(1).optional(),
  slug: z.string().min(1).optional(),
  title: z.string().min(1).optional(),
  summary: z.string().optional(),
  customFields: z.record(z.any()).optional(),
  visibility: VisibilitySchema.optional(),
  year: z.number().int().min(1000).max(new Date().getFullYear() + 10).optional(),
  location: z.string().optional(),
  medium: z.string().optional(),
  style: z.string().optional(),
})

// ============================================================================
// RELATION SCHEMAS
// ============================================================================

export const RelationSchema = z.object({
  id: z.string(),
  fromId: z.string(),
  toId: z.string(),
  type: z.string(),
  properties: z.record(z.any()).nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const CreateRelationSchema = z.object({
  fromId: z.string(),
  toId: z.string(),
  type: z.string().min(1),
  properties: z.record(z.any()).optional(),
})

export const UpdateRelationSchema = z.object({
  type: z.string().min(1).optional(),
  properties: z.record(z.any()).optional(),
})

// ============================================================================
// MEDIA ASSET SCHEMAS
// ============================================================================

export const MediaAssetSchema = z.object({
  id: z.string(),
  objectId: z.string().nullable(),
  kind: MediaKindSchema,
  storageKey: z.string(),
  metadata: z.record(z.any()).nullable(),
  thumbUrls: z.record(z.any()).nullable(),
  extractedText: z.string().nullable(),
  ocrText: z.string().nullable(),
  transcriptText: z.string().nullable(),
  language: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const CreateMediaAssetSchema = z.object({
  objectId: z.string().optional(),
  kind: MediaKindSchema,
  storageKey: z.string().min(1),
  metadata: z.record(z.any()).optional(),
  thumbUrls: z.record(z.any()).optional(),
  extractedText: z.string().optional(),
  ocrText: z.string().optional(),
  transcriptText: z.string().optional(),
  language: z.string().optional(),
})

export const UpdateMediaAssetSchema = z.object({
  objectId: z.string().optional(),
  kind: MediaKindSchema.optional(),
  storageKey: z.string().min(1).optional(),
  metadata: z.record(z.any()).optional(),
  thumbUrls: z.record(z.any()).optional(),
  extractedText: z.string().optional(),
  ocrText: z.string().optional(),
  transcriptText: z.string().optional(),
  language: z.string().optional(),
})

// ============================================================================
// COMMENT SCHEMAS
// ============================================================================

export const CommentSchema = z.object({
  id: z.string(),
  objectId: z.string().nullable(),
  relationId: z.string().nullable(),
  anchor: z.string().nullable(),
  authorId: z.string(),
  body: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const CreateCommentSchema = z.object({
  objectId: z.string().optional(),
  relationId: z.string().optional(),
  anchor: z.string().optional(),
  body: z.string().min(1),
})

export const UpdateCommentSchema = z.object({
  body: z.string().min(1),
})

// ============================================================================
// SUGGESTION SCHEMAS
// ============================================================================

export const SuggestionSchema = z.object({
  id: z.string(),
  objectId: z.string(),
  authorId: z.string(),
  patch: z.record(z.any()),
  status: SuggestionStatusSchema,
  reviewerId: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const CreateSuggestionSchema = z.object({
  objectId: z.string(),
  patch: z.record(z.any()),
})

export const UpdateSuggestionSchema = z.object({
  status: SuggestionStatusSchema,
  reviewerId: z.string().optional(),
})

// ============================================================================
// VERSION SCHEMAS
// ============================================================================

export const VersionSchema = z.object({
  id: z.string(),
  objectId: z.string(),
  actorId: z.string(),
  diff: z.record(z.any()),
  snapshot: z.record(z.any()).nullable(),
  message: z.string().nullable(),
  createdAt: z.date(),
})

export const CreateVersionSchema = z.object({
  objectId: z.string(),
  diff: z.record(z.any()),
  snapshot: z.record(z.any()).optional(),
  message: z.string().optional(),
})

// ============================================================================
// TAG SCHEMAS
// ============================================================================

export const TagSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  color: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const CreateTagSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  color: z.string().regex(/^#[0-9A-F]{6}$/i).optional(),
})

export const UpdateTagSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  color: z.string().regex(/^#[0-9A-F]{6}$/i).optional(),
})

export const ObjectTagSchema = z.object({
  id: z.string(),
  objectId: z.string(),
  tagId: z.string(),
})

export const CreateObjectTagSchema = z.object({
  objectId: z.string(),
  tagId: z.string(),
})

// ============================================================================
// ROLE & PERMISSION SCHEMAS
// ============================================================================

export const RoleSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  permissions: z.record(z.any()),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const CreateRoleSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  permissions: z.record(z.any()),
})

export const UpdateRoleSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  permissions: z.record(z.any()).optional(),
})

export const MembershipSchema = z.object({
  id: z.string(),
  userId: z.string(),
  roleId: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
})

export const CreateMembershipSchema = z.object({
  userId: z.string(),
  roleId: z.string(),
})

// ============================================================================
// SEARCH SCHEMAS
// ============================================================================

export const SearchQuerySchema = z.object({
  q: z.string().optional(),
  type: z.string().optional(),
  visibility: VisibilitySchema.optional(),
  year: z.number().int().optional(),
  location: z.string().optional(),
  medium: z.string().optional(),
  style: z.string().optional(),
  tags: z.array(z.string()).optional(),
  ownerId: z.string().optional(),
  sortBy: z.enum(['createdAt', 'updatedAt', 'title', 'year']).default('createdAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
})

// ============================================================================
// COMMON SCHEMAS
// ============================================================================

export const PaginationSchema = z.object({
  page: z.number().int().min(1).default(1),
  limit: z.number().int().min(1).max(100).default(20),
})

export const ApiResponseSchema = z.object({
  success: z.boolean(),
  data: z.any().optional(),
  error: z.string().optional(),
})

export const FileUploadSchema = z.object({
  name: z.string(),
  type: z.string(),
  size: z.number(),
})

// ============================================================================
// BULLMQ JOB SCHEMAS
// ============================================================================

export const IndexingJobTypeSchema = z.enum([
  'OBJECT_INDEX',
  'RELATION_INDEX',
  'MEDIA_INDEX',
  'COMMENT_INDEX',
  'SUGGESTION_INDEX',
  'VERSION_INDEX',
  'TAG_INDEX',
  'SEARCH_INDEX',
])

export const IndexingJobSchema = z.object({
  id: z.string(),
  type: IndexingJobTypeSchema,
  entityId: z.string(),
  entityType: z.string(),
  action: z.enum(['CREATE', 'UPDATE', 'DELETE']),
  data: z.record(z.any()).optional(),
  createdAt: z.date(),
})

export const CreateIndexingJobSchema = z.object({
  type: IndexingJobTypeSchema,
  entityId: z.string(),
  entityType: z.string(),
  action: z.enum(['CREATE', 'UPDATE', 'DELETE']),
  data: z.record(z.any()).optional(),
})

// ============================================================================
// SEARCH ADAPTER EXPORTS
// ============================================================================

export * from './search'

// ============================================================================
// TYPE EXPORTS
// ============================================================================

export type Visibility = z.infer<typeof VisibilitySchema>
export type MediaKind = z.infer<typeof MediaKindSchema>
export type SuggestionStatus = z.infer<typeof SuggestionStatusSchema>

export type User = z.infer<typeof UserSchema>
export type CreateUser = z.infer<typeof CreateUserSchema>
export type UpdateUser = z.infer<typeof UpdateUserSchema>

export type Object = z.infer<typeof ObjectSchema>
export type CreateObject = z.infer<typeof CreateObjectSchema>
export type UpdateObject = z.infer<typeof UpdateObjectSchema>

export type Relation = z.infer<typeof RelationSchema>
export type CreateRelation = z.infer<typeof CreateRelationSchema>
export type UpdateRelation = z.infer<typeof UpdateRelationSchema>

export type MediaAsset = z.infer<typeof MediaAssetSchema>
export type CreateMediaAsset = z.infer<typeof CreateMediaAssetSchema>
export type UpdateMediaAsset = z.infer<typeof UpdateMediaAssetSchema>

export type Comment = z.infer<typeof CommentSchema>
export type CreateComment = z.infer<typeof CreateCommentSchema>
export type UpdateComment = z.infer<typeof UpdateCommentSchema>

export type Suggestion = z.infer<typeof SuggestionSchema>
export type CreateSuggestion = z.infer<typeof CreateSuggestionSchema>
export type UpdateSuggestion = z.infer<typeof UpdateSuggestionSchema>

export type Version = z.infer<typeof VersionSchema>
export type CreateVersion = z.infer<typeof CreateVersionSchema>

export type Tag = z.infer<typeof TagSchema>
export type CreateTag = z.infer<typeof CreateTagSchema>
export type UpdateTag = z.infer<typeof UpdateTagSchema>
export type ObjectTag = z.infer<typeof ObjectTagSchema>
export type CreateObjectTag = z.infer<typeof CreateObjectTagSchema>

export type Role = z.infer<typeof RoleSchema>
export type CreateRole = z.infer<typeof CreateRoleSchema>
export type UpdateRole = z.infer<typeof UpdateRoleSchema>
export type Membership = z.infer<typeof MembershipSchema>
export type CreateMembership = z.infer<typeof CreateMembershipSchema>

export type SearchQuery = z.infer<typeof SearchQuerySchema>
export type Pagination = z.infer<typeof PaginationSchema>
export type ApiResponse<T = any> = z.infer<typeof ApiResponseSchema> & { data?: T }
export type FileUpload = z.infer<typeof FileUploadSchema>

export type IndexingJobType = z.infer<typeof IndexingJobTypeSchema>
export type IndexingJob = z.infer<typeof IndexingJobSchema>
export type CreateIndexingJob = z.infer<typeof CreateIndexingJobSchema>