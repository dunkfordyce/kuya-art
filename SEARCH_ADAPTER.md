# Search Adapter Implementation

This document describes the implementation of a flexible search adapter that supports multiple search backends with runtime switching capabilities.

## Overview

The search adapter provides a unified interface for search operations across different search engines, currently supporting:

- **MeiliSearch**: Fast, typo-tolerant search engine
- **OpenSearch**: Distributed search and analytics engine (Elasticsearch-compatible)

## Features

- ✅ **Runtime Backend Switching**: Switch between search backends without restarting the application
- ✅ **ACL Filtering**: Built-in access control list filtering for secure search
- ✅ **Field Weighting**: Configurable field weights for relevance scoring
- ✅ **Highlights**: Search result highlighting (OpenSearch only)
- ✅ **Pagination**: Built-in pagination support
- ✅ **Error Handling**: Comprehensive error handling with typed exceptions
- ✅ **Health Checks**: Backend health monitoring
- ✅ **Bulk Operations**: Efficient bulk indexing and deletion

## Architecture

### Core Components

1. **SearchBackendInterface**: Common interface for all search backends
2. **MeiliSearchBackend**: MeiliSearch implementation
3. **OpenSearchBackend**: OpenSearch implementation
4. **SearchAdapter**: Main adapter with runtime switching
5. **SearchService**: High-level service with business logic
6. **Search Types**: Comprehensive TypeScript types and schemas

### File Structure

```
packages/types/src/
├── search.ts                    # Search adapter types and schemas

apps/worker/src/lib/search/
├── meilisearch-backend.ts       # MeiliSearch implementation
├── opensearch-backend.ts        # OpenSearch implementation
├── search-adapter.ts            # Main adapter with switching
├── search-service.ts            # High-level service
└── index.ts                     # Module exports

apps/web/src/server/api/routers/
└── search-adapter.ts            # tRPC router for search adapter

apps/worker/src/queues/
└── indexing.ts                  # Updated indexing queue
```

## Configuration

### Environment Variables

```bash
# Search Backend Configuration
SEARCH_BACKEND=meilisearch  # or 'opensearch'

# MeiliSearch Configuration
MEILISEARCH_URL=http://localhost:7700
MEILISEARCH_KEY=masterKey
MEILISEARCH_OBJECTS_INDEX=objects
MEILISEARCH_MEDIA_INDEX=media
MEILISEARCH_COMMENTS_INDEX=comments
MEILISEARCH_TAGS_INDEX=tags

# OpenSearch Configuration
OPENSEARCH_URL=http://localhost:9200
OPENSEARCH_USERNAME=
OPENSEARCH_PASSWORD=
OPENSEARCH_OBJECTS_INDEX=objects
OPENSEARCH_MEDIA_INDEX=media
OPENSEARCH_COMMENTS_INDEX=comments
OPENSEARCH_TAGS_INDEX=tags
```

### Docker Compose

Both search engines are configured in `docker-compose.yml`:

```yaml
# MeiliSearch
meilisearch:
  image: getmeili/meilisearch:v1.5
  environment:
    MEILI_MASTER_KEY: ${MEILISEARCH_KEY:-masterKey}
    MEILI_ENV: production

# OpenSearch
opensearch:
  image: opensearchproject/opensearch:2.11.0
  environment:
    - cluster.name=kuya-art-cluster
    - node.name=kuya-art-node
    - discovery.type=single-node
    - DISABLE_SECURITY_PLUGIN=true
```

## Usage

### Basic Search Operations

```typescript
import { getSearchService } from '@kuya-art/worker/lib/search/search-service'

const searchService = getSearchService(prisma)

// Search objects
const results = await searchService.searchObjects({
  q: 'artwork',
  pagination: { page: 1, limit: 20 },
  aclFilter: {
    userId: 'user123',
    visibility: ['PUBLIC', 'UNLISTED']
  }
})

// Global search across all entities
const globalResults = await searchService.globalSearch({
  q: 'painting',
  pagination: { page: 1, limit: 10 }
})
```

### Runtime Backend Switching

```typescript
// Switch to OpenSearch
searchService.switchBackend('opensearch')

// Check current backend
const currentBackend = searchService.getCurrentBackend()
console.log(`Current backend: ${currentBackend}`)
```

### Indexing Operations

```typescript
// Index a single object
await searchService.indexObject('object-id')

// Index media asset
await searchService.indexMediaAsset('media-id')

// Full reindex
await searchService.reindexAll()
```

### Advanced Search with Field Weights and Highlights

```typescript
const results = await searchService.searchObjects({
  q: 'renaissance painting',
  fieldWeights: [
    { field: 'title', weight: 10 },
    { field: 'summary', weight: 8 },
    { field: 'tags', weight: 5 }
  ],
  highlights: [
    { field: 'title' },
    { field: 'summary' }
  ],
  pagination: { page: 1, limit: 20 }
})
```

## API Endpoints

The search adapter is exposed through tRPC endpoints:

### Search Operations

- `searchAdapter.global` - Global search across all entities
- `searchAdapter.objects` - Search objects only
- `searchAdapter.media` - Search media assets
- `searchAdapter.comments` - Search comments
- `searchAdapter.tags` - Search tags
- `searchAdapter.suggestions` - Get search suggestions

### Backend Management

- `searchAdapter.backend.getCurrent` - Get current backend
- `searchAdapter.backend.switch` - Switch backend
- `searchAdapter.backend.health` - Health check

### Indexing

- `searchAdapter.reindex` - Reindex entities

## Field Weighting

Field weights are configured per entity type and backend:

### MeiliSearch
Uses ranking rules for field prioritization:
```typescript
const rankingRules = fieldWeights
  .sort((a, b) => b.weight - a.weight)
  .map(fw => `words:${fw.field}`)
```

### OpenSearch
Uses field boost values:
```typescript
const mappings = {
  properties: {
    title: { type: 'text', boost: 10 },
    summary: { type: 'text', boost: 8 }
  }
}
```

## ACL Filtering

Access control is implemented at the query level:

```typescript
const aclFilter = {
  userId: 'user123',           // User-specific access
  visibility: ['PUBLIC'],      // Visibility levels
  ownerIds: ['owner1', 'owner2'] // Specific owners
}
```

## Highlights

OpenSearch supports rich highlighting:

```typescript
const highlights = {
  fields: {
    title: {
      fragment_size: 150,
      number_of_fragments: 3,
      pre_tags: ['<em>'],
      post_tags: ['</em>']
    }
  }
}
```

## Error Handling

The adapter provides typed error handling:

```typescript
import { SearchAdapterError, SearchIndexError, SearchQueryError } from '@kuya-art/types'

try {
  await searchService.searchObjects(query)
} catch (error) {
  if (error instanceof SearchIndexError) {
    console.error(`Index error: ${error.message}`)
  } else if (error instanceof SearchQueryError) {
    console.error(`Query error: ${error.message}`)
  }
}
```

## Performance Considerations

### MeiliSearch
- Fast typo-tolerant search
- Built-in faceting and filtering
- Optimized for real-time search
- Lower memory footprint

### OpenSearch
- Distributed and scalable
- Rich analytics capabilities
- Advanced query features
- Higher memory requirements

## Migration Guide

### From Legacy MeiliSearch

1. Update environment variables:
   ```bash
   SEARCH_BACKEND=meilisearch
   MEILISEARCH_URL=http://localhost:7700
   MEILISEARCH_KEY=masterKey
   ```

2. Update API calls to use new endpoints:
   ```typescript
   // Old
   const results = await api.search.global.useQuery(query)
   
   // New
   const results = await api.searchAdapter.global.useQuery(query)
   ```

3. Initialize search service in worker:
   ```typescript
   const searchService = getSearchService(prisma)
   await searchService.initialize()
   ```

### Switching to OpenSearch

1. Update environment variables:
   ```bash
   SEARCH_BACKEND=opensearch
   OPENSEARCH_URL=http://localhost:9200
   ```

2. Start OpenSearch container:
   ```bash
   docker-compose up opensearch
   ```

3. Switch backend at runtime:
   ```typescript
   searchService.switchBackend('opensearch')
   ```

## Monitoring and Health Checks

### Health Check Endpoint

```typescript
const health = await api.searchAdapter.backend.health.useQuery()
console.log(`Backend: ${health.backend}, Healthy: ${health.healthy}`)
```

### Logging

The adapter provides comprehensive logging:

```typescript
console.log(`Search backend: ${searchService.getCurrentBackend()}`)
console.log(`Indexed ${results.total} results`)
```

## Future Enhancements

- [ ] **Vector Search**: Add support for semantic search
- [ ] **Multi-language**: Enhanced language support
- [ ] **Analytics**: Search analytics and metrics
- [ ] **Caching**: Query result caching
- [ ] **Federated Search**: Multiple backend queries
- [ ] **Real-time Updates**: WebSocket-based real-time search

## Troubleshooting

### Common Issues

1. **Backend Connection Failed**
   - Check environment variables
   - Verify search engine is running
   - Check network connectivity

2. **Index Not Found**
   - Run `searchService.initialize()` to create indexes
   - Check index naming configuration

3. **Permission Denied**
   - Verify API keys and credentials
   - Check ACL filter configuration

4. **Performance Issues**
   - Monitor memory usage
   - Check query complexity
   - Consider pagination limits

### Debug Mode

Enable debug logging:

```typescript
process.env.DEBUG = 'search:*'
```

## Contributing

When adding new search backends:

1. Implement `SearchBackendInterface`
2. Add configuration types
3. Update factory function
4. Add Docker configuration
5. Update documentation
6. Add tests

## License

This search adapter implementation is part of the Kuya Art project and follows the same licensing terms.
