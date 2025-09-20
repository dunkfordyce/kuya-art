#!/bin/bash

# Prisma migrate dev script
# This script runs database migrations in development mode

set -e

echo "🔄 Running Prisma migrate dev..."

# Check if DATABASE_URL is set
if [ -z "$DATABASE_URL" ]; then
    echo "❌ DATABASE_URL environment variable is not set"
    echo "Please set it to your PostgreSQL connection string"
    echo "Example: postgresql://user:password@localhost:5432/kuya_art"
    exit 1
fi

# Navigate to the db package directory
cd packages/db

# Install dependencies if node_modules doesn't exist
if [ ! -d "node_modules" ]; then
    echo "📦 Installing dependencies..."
    pnpm install
fi

# Generate Prisma client
echo "🔧 Generating Prisma client..."
pnpm db:generate

# Run migrations in development mode
echo "🚀 Running database migrations..."
pnpm db:migrate

echo "✅ Database migrations completed successfully!"
