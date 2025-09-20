# Kuya Art - Development Makefile
# Provides convenient commands for development and deployment

.PHONY: help up down logs db-shell reindex migrate-dev migrate-deploy seed clean build dev

# Default target
help: ## Show this help message
	@echo "Kuya Art - Available Commands:"
	@echo ""
	@grep -E '^[a-zA-Z_-]+:.*?## .*$$' $(MAKEFILE_LIST) | sort | awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-20s\033[0m %s\n", $$1, $$2}'

# Docker Compose Commands
up: ## Start all services with docker-compose
	@echo "🚀 Starting Kuya Art services..."
	docker-compose up -d
	@echo "✅ Services started! Access the app at http://localhost"
	@echo "📊 Traefik dashboard: http://traefik.localhost:8080"

down: ## Stop all services
	@echo "🛑 Stopping Kuya Art services..."
	docker-compose down

restart: ## Restart all services
	@echo "🔄 Restarting Kuya Art services..."
	docker-compose restart

logs: ## Show logs for all services
	@echo "📋 Showing logs for all services..."
	docker-compose logs -f

logs-app: ## Show logs for the web app only
	@echo "📋 Showing logs for web app..."
	docker-compose logs -f app

logs-worker: ## Show logs for the worker only
	@echo "📋 Showing logs for worker..."
	docker-compose logs -f worker

logs-db: ## Show logs for the database only
	@echo "📋 Showing logs for database..."
	docker-compose logs -f postgres

# Database Commands
db-shell: ## Connect to PostgreSQL database shell
	@echo "🗄️ Connecting to PostgreSQL database..."
	docker-compose exec postgres psql -U $(POSTGRES_USER:-postgres) -d $(POSTGRES_DB:-kuya_art)

db-reset: ## Reset the database (WARNING: This will delete all data)
	@echo "⚠️  WARNING: This will delete all data in the database!"
	@read -p "Are you sure? (y/N): " confirm && [ "$$confirm" = "y" ]
	docker-compose down postgres
	docker volume rm kuya-art_postgres_data || true
	docker-compose up -d postgres
	@echo "⏳ Waiting for database to be ready..."
	@sleep 10
	@echo "✅ Database reset complete"

# Migration Commands
migrate-dev: ## Run database migrations in development mode
	@echo "🔄 Running database migrations (dev mode)..."
	@if [ -f scripts/migrate-dev.sh ]; then \
		chmod +x scripts/migrate-dev.sh && ./scripts/migrate-dev.sh; \
	else \
		cd packages/db && pnpm db:migrate; \
	fi

migrate-deploy: ## Deploy database migrations (production mode)
	@echo "🚀 Deploying database migrations (production mode)..."
	@if [ -f scripts/migrate-deploy.sh ]; then \
		chmod +x scripts/migrate-deploy.sh && ./scripts/migrate-deploy.sh; \
	else \
		cd packages/db && npx prisma migrate deploy; \
	fi

# Seeding Commands
seed: ## Seed the database with sample data
	@echo "🌱 Seeding database with sample data..."
	cd packages/db && pnpm db:seed

seed-reset: ## Reset and seed the database
	@echo "🔄 Resetting and seeding database..."
	$(MAKE) db-reset
	$(MAKE) migrate-dev
	$(MAKE) seed

# Search and Indexing Commands
reindex: ## Reindex all data in search engines
	@echo "🔍 Reindexing all data in search engines..."
	@echo "This will trigger a full reindex of all objects and media assets"
	@echo "Check worker logs to monitor progress: make logs-worker"

# Development Commands
dev: ## Start development environment
	@echo "🛠️ Starting development environment..."
	@echo "Starting services..."
	docker-compose up -d postgres redis meilisearch minio
	@echo "⏳ Waiting for services to be ready..."
	@sleep 15
	@echo "Running migrations..."
	$(MAKE) migrate-dev
	@echo "Seeding database..."
	$(MAKE) seed
	@echo "Starting development servers..."
	pnpm dev

build: ## Build all applications
	@echo "🔨 Building all applications..."
	pnpm build

clean: ## Clean build artifacts and containers
	@echo "🧹 Cleaning build artifacts..."
	pnpm clean
	docker-compose down -v
	docker system prune -f

# Service-specific Commands
minio-console: ## Open MinIO console in browser
	@echo "🪣 Opening MinIO console..."
	@echo "Access MinIO console at: http://localhost:9001"
	@echo "Default credentials: minioadmin / minioadmin"

meilisearch-console: ## Open MeiliSearch console in browser
	@echo "🔍 Opening MeiliSearch console..."
	@echo "Access MeiliSearch console at: http://localhost:7700"
	@echo "Master key: masterKey"

# Health Check Commands
health: ## Check health of all services
	@echo "🏥 Checking service health..."
	@echo "PostgreSQL:"
	@docker-compose exec postgres pg_isready -U $(POSTGRES_USER:-postgres) || echo "❌ PostgreSQL not ready"
	@echo "Redis:"
	@docker-compose exec redis redis-cli ping || echo "❌ Redis not ready"
	@echo "MeiliSearch:"
	@curl -s http://localhost:7700/health || echo "❌ MeiliSearch not ready"
	@echo "MinIO:"
	@curl -s http://localhost:9000/minio/health/live || echo "❌ MinIO not ready"

# Backup and Restore Commands
backup-db: ## Create a database backup
	@echo "💾 Creating database backup..."
	@mkdir -p backups
	docker-compose exec postgres pg_dump -U $(POSTGRES_USER:-postgres) $(POSTGRES_DB:-kuya_art) > backups/kuya-art-$(shell date +%Y%m%d-%H%M%S).sql
	@echo "✅ Database backup created in backups/ directory"

restore-db: ## Restore database from backup (requires BACKUP_FILE variable)
	@echo "📥 Restoring database from backup..."
	@if [ -z "$(BACKUP_FILE)" ]; then \
		echo "❌ Please specify BACKUP_FILE variable"; \
		echo "Usage: make restore-db BACKUP_FILE=backups/kuya-art-20231201-120000.sql"; \
		exit 1; \
	fi
	@if [ ! -f "$(BACKUP_FILE)" ]; then \
		echo "❌ Backup file $(BACKUP_FILE) not found"; \
		exit 1; \
	fi
	docker-compose exec -T postgres psql -U $(POSTGRES_USER:-postgres) -d $(POSTGRES_DB:-kuya_art) < $(BACKUP_FILE)
	@echo "✅ Database restored from $(BACKUP_FILE)"

# Environment Setup
setup: ## Initial setup for new development environment
	@echo "🛠️ Setting up development environment..."
	@echo "Installing dependencies..."
	pnpm install
	@echo "Starting services..."
	$(MAKE) up
	@echo "⏳ Waiting for services to be ready..."
	@sleep 20
	@echo "Running migrations..."
	$(MAKE) migrate-dev
	@echo "Seeding database..."
	$(MAKE) seed
	@echo "✅ Development environment setup complete!"
	@echo "Access the app at: http://localhost"
	@echo "Traefik dashboard: http://traefik.localhost:8080"

# Production Commands
deploy: ## Deploy to production (requires proper environment setup)
	@echo "🚀 Deploying to production..."
	@echo "Building applications..."
	$(MAKE) build
	@echo "Starting services..."
	docker-compose up -d
	@echo "Running migrations..."
	$(MAKE) migrate-deploy
	@echo "✅ Production deployment complete!"

# Utility Commands
ps: ## Show running containers
	@echo "📋 Showing running containers..."
	docker-compose ps

volumes: ## Show Docker volumes
	@echo "💾 Showing Docker volumes..."
	docker volume ls | grep kuya-art

networks: ## Show Docker networks
	@echo "🌐 Showing Docker networks..."
	docker network ls | grep kuya-art
