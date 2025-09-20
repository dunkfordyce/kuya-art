# Kuya Art

A self-hosted art management platform built with modern web technologies. Kuya Art provides a comprehensive solution for managing, organizing, and processing digital artwork collections.

## Features

- **Artwork Management**: Upload, organize, and manage your digital art collection
- **Image Processing**: Automatic thumbnail generation, metadata extraction, and image optimization
- **OCR Support**: Extract text from images using Tesseract OCR
- **Search**: Full-text search powered by MeiliSearch
- **Authentication**: Secure authentication with NextAuth.js and Google OAuth
- **Real-time Collaboration**: Y.js integration for collaborative editing
- **Document Processing**: Apache Tika integration for document metadata extraction
- **Object Storage**: MinIO for scalable file storage
- **Background Processing**: BullMQ for reliable job processing

## Architecture

This is a Docker-first monorepo built with:

- **Frontend**: Next.js 14 with App Router, tRPC, and Tailwind CSS
- **Backend**: Node.js with TypeScript, Prisma ORM, and PostgreSQL
- **Worker**: Node.js background worker with BullMQ, Sharp, ExifTool, and Tesseract
- **Infrastructure**: Docker Compose with Traefik, Redis, MeiliSearch, MinIO, and more

## Quick Start

### Prerequisites

- Docker and Docker Compose
- pnpm (for local development)
- Node.js 18+ (for local development)

### 1. Clone and Setup

```bash
git clone <repository-url>
cd kuya-art
cp infra/env.example .env
```

### 2. Configure Environment Variables

Edit `.env` file with your configuration:

```bash
# Required: Generate a secure secret
NEXTAUTH_SECRET=your-secret-key-here

# Required: Google OAuth credentials
GOOGLE_CLIENT_ID=your-google-client-id
GOOGLE_CLIENT_SECRET=your-google-client-secret

# Optional: Customize database credentials
POSTGRES_PASSWORD=your-secure-password
REDIS_PASSWORD=your-redis-password
```

### 3. Start Services

```bash
# Start all services
docker compose up -d

# View logs
docker compose logs -f
```

### 4. Run Database Migrations

```bash
# Generate Prisma client and run migrations
docker compose exec app pnpm db:generate
docker compose exec app pnpm db:migrate
```

### 5. Access the Application

- **Web App**: http://localhost
- **Traefik Dashboard**: http://localhost:8080
- **MinIO Console**: http://localhost:9001 (minioadmin/minioadmin)

## Development

### Local Development Setup

```bash
# Install dependencies
pnpm install

# Start development servers
pnpm dev

# Run database operations
pnpm db:generate
pnpm db:push
pnpm db:studio
```

### Available Scripts

```bash
# Build all packages
pnpm build

# Run linting
pnpm lint

# Type checking
pnpm type-check

# Clean build artifacts
pnpm clean

# Database operations
pnpm db:generate    # Generate Prisma client
pnpm db:push        # Push schema to database
pnpm db:migrate     # Run migrations
pnpm db:studio      # Open Prisma Studio
```

## Project Structure

```
kuya-art/
├── apps/
│   ├── web/                 # Next.js web application
│   │   ├── src/
│   │   │   ├── app/         # App Router pages
│   │   │   ├── components/  # React components
│   │   │   ├── lib/         # Utilities and configurations
│   │   │   └── server/      # tRPC routers and API
│   │   └── Dockerfile
│   └── worker/              # Background worker
│       ├── src/
│       │   ├── queues/      # BullMQ queue definitions
│       │   ├── processors/  # Job processors
│       │   └── index.ts
│       └── Dockerfile
├── packages/
│   ├── db/                  # Prisma schema and client
│   │   ├── prisma/
│   │   └── src/
│   └── types/               # Shared Zod schemas
│       └── src/
├── infra/                   # Infrastructure configuration
│   ├── traefik/            # Traefik configuration
│   └── env.example         # Environment variables template
├── docker-compose.yml      # Docker services
├── package.json            # Root package.json
├── pnpm-workspace.yaml     # pnpm workspace configuration
├── turbo.json             # Turborepo configuration
└── README.md
```

## Services

### Core Services

- **app**: Next.js web application (port 3000)
- **worker**: Background job processor
- **postgres**: PostgreSQL database (port 5432)
- **redis**: Redis for job queues (port 6379)

### Supporting Services

- **traefik**: Reverse proxy and load balancer (ports 80, 443, 8080)
- **meilisearch**: Full-text search engine (port 7700)
- **minio**: S3-compatible object storage (ports 9000, 9001)
- **yjs**: Y.js WebSocket server for collaboration (port 1234)
- **tika**: Apache Tika for document processing (port 9998)
- **tesseract**: Tesseract OCR server (port 8081)

## Environment Variables

### Required

- `NEXTAUTH_SECRET`: Secret key for NextAuth.js
- `GOOGLE_CLIENT_ID`: Google OAuth client ID
- `GOOGLE_CLIENT_SECRET`: Google OAuth client secret

### Optional

- `POSTGRES_PASSWORD`: Database password (default: postgres)
- `REDIS_PASSWORD`: Redis password (default: redis)
- `MINIO_ROOT_PASSWORD`: MinIO admin password (default: minioadmin)
- `MEILISEARCH_MASTER_KEY`: MeiliSearch master key (default: masterKey)
- `DOMAIN`: Domain for production deployment (default: localhost)
- `ACME_EMAIL`: Email for Let's Encrypt certificates

## Production Deployment

### 1. Configure Production Environment

```bash
# Set production domain
DOMAIN=your-domain.com
ACME_EMAIL=your-email@example.com

# Use secure passwords
POSTGRES_PASSWORD=secure-db-password
REDIS_PASSWORD=secure-redis-password
MINIO_ROOT_PASSWORD=secure-minio-password
MEILISEARCH_MASTER_KEY=secure-search-key
```

### 2. Enable HTTPS

The Traefik configuration includes Let's Encrypt support. Ensure your domain points to your server and Traefik will automatically provision SSL certificates.

### 3. Deploy

```bash
docker compose up -d
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions, please open an issue on GitHub.
