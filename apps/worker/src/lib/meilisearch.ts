import { MeiliSearch } from 'meilisearch'

const meilisearchClient = new MeiliSearch({
  host: process.env.MEILISEARCH_URL || 'http://localhost:7700',
  apiKey: process.env.MEILISEARCH_KEY || 'masterKey',
})

export { meilisearchClient }

// Initialize indexes with proper settings
export async function initializeMeilisearchIndexes() {
  try {
    // Objects index
    await meilisearchClient.index('objects').updateSettings({
      searchableAttributes: [
        'title',
        'summary',
        'text_content',
        'tags',
        'type_category',
        'location',
        'medium',
        'style',
      ],
      filterableAttributes: [
        'type_category',
        'visibility',
        'year',
        'location',
        'medium',
        'style',
        'owner_id',
        'created_at',
        'updated_at',
      ],
      sortableAttributes: [
        'created_at',
        'updated_at',
        'year',
        'title',
      ],
      displayedAttributes: [
        'id',
        'title',
        'summary',
        'type_category',
        'visibility',
        'year',
        'location',
        'medium',
        'style',
        'owner_id',
        'created_at',
        'updated_at',
        'media_count',
        'media_types',
        'tags',
        'related_objects',
      ],
    })

    // Media index
    await meilisearchClient.index('media').updateSettings({
      searchableAttributes: [
        'text_content',
        'kind',
        'language',
        'object_title',
        'object_type',
      ],
      filterableAttributes: [
        'kind',
        'language',
        'object_id',
        'object_type',
        'created_at',
        'updated_at',
      ],
      sortableAttributes: [
        'created_at',
        'updated_at',
      ],
      displayedAttributes: [
        'id',
        'kind',
        'language',
        'storage_key',
        'object_id',
        'object_title',
        'object_type',
        'created_at',
        'updated_at',
      ],
    })

    console.log('Meilisearch indexes initialized successfully')
  } catch (error) {
    console.error('Failed to initialize Meilisearch indexes:', error)
    throw error
  }
}
