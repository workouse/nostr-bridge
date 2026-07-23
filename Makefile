.PHONY: dev tmux-dev build migrate-remote deploy deploy-api deploy-dashboard deploy-landing lint test format help

# Default target
.DEFAULT_GOAL := help

## tmux-dev: Launch development servers across 3 split panes in current tmux window
dev: tmux-dev
tmux-dev:
	@./scripts/tmux-dev.sh

## build: Build all workspace packages and applications
build:
	@pnpm build

## migrate-remote: Apply D1 database migrations to production remote database
migrate-remote:
	@pnpm migrate:remote

## deploy: Deploy all applications to production Cloudflare Worker and Pages
deploy:
	@pnpm run deploy:all

## deploy-api: Run remote migrations then deploy API Worker to api.bridge.workouse.com
deploy-api: migrate-remote
	@pnpm deploy:api

## deploy-dashboard: Deploy Dashboard SPA to app.bridge.workouse.com
deploy-dashboard:
	@pnpm deploy:dashboard

## deploy-landing: Deploy Landing site to bridge.workouse.com
deploy-landing:
	@pnpm deploy:landing

## lint: Run ESLint across all workspace packages
lint:
	@pnpm lint

## test: Run Vitest test suite
test:
	@pnpm test

## format: Format code with Prettier
format:
	@pnpm format

## help: Display available Makefile commands
help:
	@echo "NostrBridge Monorepo Tooling Commands:"
	@echo "  make tmux-dev         - Launch API, Dashboard, and Landing dev servers in 3 tmux split panes"
	@echo "  make dev              - Alias for make tmux-dev"
	@echo "  make build            - Build all packages and applications"
	@echo "  make migrate-remote   - Apply D1 database migrations to production remote database"
	@echo "  make deploy           - Deploy all applications to production Cloudflare Worker & Pages"
	@echo "  make deploy-api       - Run remote migrations then deploy API Worker (api.bridge.workouse.com)"
	@echo "  make deploy-dashboard - Deploy Dashboard SPA (app.bridge.workouse.com)"
	@echo "  make deploy-landing   - Deploy Landing Site (bridge.workouse.com)"
	@echo "  make lint             - Run linter across all projects"
	@echo "  make test             - Run automated tests"
	@echo "  make format           - Run Prettier formatting"
