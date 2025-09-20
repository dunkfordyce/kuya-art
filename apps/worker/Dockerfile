# Multi-stage build for Node.js worker
FROM node:18-alpine AS base

# Install system dependencies
RUN apk add --no-cache \
    tesseract-ocr \
    tesseract-ocr-data-eng \
    imagemagick \
    exiftool

# Install dependencies only when needed
FROM base AS deps
WORKDIR /app

# Install pnpm
RUN npm install -g pnpm

# Copy package files
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml* ./
COPY apps/worker/package.json ./apps/worker/
COPY packages/db/package.json ./packages/db/
COPY packages/types/package.json ./packages/types/

# Install dependencies
RUN pnpm install --frozen-lockfile

# Build the application
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

# Install pnpm
RUN npm install -g pnpm

# Build packages
RUN pnpm --filter @kuya-art/types build
RUN pnpm --filter @kuya-art/db build

# Generate Prisma client
RUN pnpm --filter @kuya-art/db db:generate

# Build worker
RUN pnpm --filter @kuya-art/worker build

# Production image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV production

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 worker

# Copy built application
COPY --from=builder --chown=worker:nodejs /app/apps/worker/dist ./dist
COPY --from=builder --chown=worker:nodejs /app/node_modules ./node_modules
COPY --from=builder --chown=worker:nodejs /app/packages ./packages

# Create directories for file processing
RUN mkdir -p /app/uploads /app/thumbnails /app/optimized
RUN chown -R worker:nodejs /app/uploads /app/thumbnails /app/optimized

USER worker

CMD ["node", "dist/index.js"]
