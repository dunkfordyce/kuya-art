# Kuya Art - Scripts and Setup Guide

This document provides information about the scripts, Makefile targets, and setup procedures for the Kuya Art platform.

## 📋 Table of Contents

- [Prisma Migration Scripts](#prisma-migration-scripts)
- [Database Seeding](#database-seeding)
- [Makefile Targets](#makefile-targets)
- [Docker Compose Services](#docker-compose-services)
- [Traefik Configuration](#traefik-configuration)
- [Environment Setup](#environment-setup)
- [Development Workflow](#development-workflow)

## 🔄 Prisma Migration Scripts

### Development Migration (`scripts/migrate-dev.sh`)

Runs database migrations in development mode with interactive prompts.

```bash
# Using the script directly
./scripts/migrate-dev.sh

# Using npm/pnpm
pnpm migrate:dev

# Using Makefile
make migrate-dev
```

### Production Migration (`scripts/migrate-deploy.sh`)

Deploys database migrations in production mode without interactive prompts.

```bash
# Using the script directly
./scripts/migrate-deploy.sh

# Using npm/pnpm
pnpm migrate:deploy

# Using Makefile
make migrate-deploy
```

## 🌱 Database Seeding

### Seed Script (`scripts/seed.sh`)

Seeds the database with comprehensive sample data including:

- **Users**: Test user, artist, curator with appropriate roles
- **Objects**: Artworks, collections, and projects
- **Relations**: Object relationships (part_of, inspired_by, etc.)
- **Media Assets**: Sample images with metadata
- **Comments**: User comments on objects
- **Suggestions**: Pending and approved suggestions
- **Tags**: Art-related tags with colors
- **Object-Tag Relationships**: Tagged objects

```bash
# Using the script directly
./scripts/seed.sh

# Using npm/pnpm
pnpm seed

# Using Makefile
make seed
```

## 🛠️ Makefile Targets

### Core Commands

| Command | Description |
|---------|-------------|
| `make help` | Show all available commands |
| `make up` | Start all services with docker-compose |
| `make down` | Stop all services |
| `make logs` | Show logs for all services |
| `make db-shell` | Connect to PostgreSQL database shell |
| `make reindex` | Reindex all data in search engines |

### Database Commands

| Command | Description |
|---------|-------------|
| `make migrate-dev` | Run database migrations (dev mode) |
| `make migrate-deploy` | Deploy database migrations (production) |
| `make seed` | Seed database with sample data |
| `make seed-reset` | Reset and seed the database |
| `make db-reset` | Reset the database (⚠️ deletes all data) |
| `make backup-db` | Create a database backup |
| `make restore-db` | Restore database from backup |

### Development Commands

| Command | Description |
|---------|-------------|
| `make dev` | Start development environment |
| `make build` | Build all applications |
| `make clean` | Clean build artifacts and containers |
| `make setup` | Initial setup for new development environment |

### Service Management

| Command | Description |
|---------|-------------|
| `make logs-app` | Show logs for web app only |
| `make logs-worker` | Show logs for worker only |
| `make logs-db` | Show logs for database only |
| `make health` | Check health of all services |
| `make ps` | Show running containers |
| `make volumes` | Show Docker volumes |
| `make networks` | Show Docker networks |

### Service Consoles

| Command | Description |
|---------|-------------|
| `make minio-console` | Open MinIO console in browser |
| `make meilisearch-console` | Open MeiliSearch console in browser |

## 🐳 Docker Compose Services

### Core Services

- **postgres**: PostgreSQL database with persistent volume
- **redis**: Redis for BullMQ job queues with persistent volume
- **app**: Next.js web application
- **worker**: Background worker for processing jobs

### Search Engines

- **meilisearch**: Fast search engine with persistent volume
- **opensearch**: Elasticsearch-compatible search engine with persistent volume

### Object Storage

- **minio**: S3-compatible object storage with persistent volume

### Processing Services

- **tika**: Apache Tika for document processing
- **tesseract**: OCR server for text extraction
- **yjs**: Y.js server for collaborative editing

### Reverse Proxy

- **traefik**: Reverse proxy with automatic SSL and service discovery

## 🌐 Traefik Configuration

All HTTP services are configured with Traefik labels for automatic service discovery:

### Service URLs (Development)

| Service | URL | Description |
|---------|-----|-------------|
| Main App | `http://localhost` | Web application |
| Traefik Dashboard | `http://traefik.localhost:8080` | Traefik admin interface |
| MeiliSearch | `http://meilisearch.localhost` | Search engine console |
| OpenSearch | `http://opensearch.localhost` | Search engine console |
| MinIO API | `http://minio.localhost` | Object storage API |
| MinIO Console | `http://minio-console.localhost` | Object storage console |
| Y.js Server | `http://yjs.localhost` | Collaborative editing |
| Tika Server | `http://tika.localhost` | Document processing |
| Tesseract | `http://tesseract.localhost` | OCR processing |

### Production Configuration

For production, update the `DOMAIN` environment variable and configure SSL certificates:

```bash
DOMAIN=your-domain.com
LETSENCRYPT_EMAIL=your-email@example.com
```

## 🔧 Environment Setup

### 1. Copy Environment File

```bash
cp infra/env.example .env
```

### 2. Update Environment Variables

Edit `.env` file with your configuration:

```bash
# Required for production
NEXTAUTH_SECRET=your-secret-key-here
DOMAIN=your-domain.com

# Optional: Google OAuth
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret
```

### 3. Initial Setup

```bash
# Complete setup for new development environment
make setup
```

This will:
- Install dependencies
- Start all services
- Run database migrations
- Seed the database with sample data

## 🚀 Development Workflow

### Starting Development

```bash
# Start all services
make up

# Check service health
make health

# View logs
make logs
```

### Database Operations

```bash
# Run migrations
make migrate-dev

# Seed with sample data
make seed

# Connect to database
make db-shell
```

### Making Changes

```bash
# View specific service logs
make logs-app
make logs-worker

# Restart services after changes
make restart

# Clean and rebuild
make clean
make build
```

### Production Deployment

```bash
# Build applications
make build

# Deploy with production migrations
make deploy
```

## 📊 Sample Data

The seed script creates comprehensive sample data:

### Users
- **admin@example.com** - Admin user with full permissions
- **test@example.com** - Test user with commenter role
- **artist@example.com** - Artist user with artist role
- **curator@example.com** - Curator user with curator role

### Objects
- **Artworks**: Sunset Over Mountains, Abstract Composition #1, Digital Portrait Series
- **Collections**: Mountain Landscapes Collection, Contemporary Digital Art
- **Projects**: Identity Exploration Project

### Relations
- Object relationships showing how artworks belong to collections
- Inspiration relationships between artworks
- Project relationships

### Media Assets
- Sample images with metadata
- Thumbnail URLs for different sizes
- File information and dimensions

### Comments and Suggestions
- User comments on artworks
- Pending and approved suggestions for object modifications

### Tags
- Art-related tags with colors: abstract, portrait, landscape, digital, traditional, contemporary, sculpture, photography

## 🔍 Troubleshooting

### Common Issues

1. **Services not starting**: Check `make health` and `make logs`
2. **Database connection issues**: Verify `DATABASE_URL` in environment
3. **Permission errors**: Ensure scripts are executable (`chmod +x scripts/*.sh`)
4. **Port conflicts**: Check if ports 80, 443, 8080 are available

### Useful Commands

```bash
# Check service status
make ps

# View all logs
make logs

# Reset everything
make clean
make setup

# Database backup
make backup-db

# Restore from backup
make restore-db BACKUP_FILE=backups/kuya-art-20231201-120000.sql
```

## 📝 Notes

- All persistent data is stored in Docker volumes
- Services are configured with health checks
- Traefik provides automatic SSL in production
- The system supports both MeiliSearch and OpenSearch
- Background processing is handled by BullMQ with Redis
- Object storage is provided by MinIO (S3-compatible)
