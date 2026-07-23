# NostrBridge Master Development Checklist

This document tracks the step-by-step development roadmap for NostrBridge. Mark items as completed as we progress.

---

## Phase 1: Monorepo Workspace & Shared Package Setup

- [x] **Configure Monorepo Infrastructure**
  - [x] Initialize `package.json` in the root workspace with standard workspaces config.
  - [x] Create `pnpm-workspace.yaml` defining `apps/*` and `packages/*`.
  - [x] Create `.nvmrc` specifying Node.js v20.x (upgraded to v22.11.0).
  - [x] Setup root `.gitignore` excluding `node_modules`, `.wrangler`, and build outputs.
- [x] **Setup Shared Configurations (`packages/config`)**
  - [x] Create `packages/config/typescript` with a base `tsconfig.json` optimized for Cloudflare Workers (edge) and React/Astro.
  - [x] Create shared ESLint config `packages/config/eslint` enforcing strict type checking and formatting rules.
  - [x] Create shared Tailwind preset configuration in `packages/config/tailwind`.
- [x] **Develop Core Shared Package (`packages/shared`)**
  - [x] Initialize `packages/shared/package.json` pointing to `src/index.ts`.
  - [x] Define Zod schemas for webhook Rules, Users, WebhookLogs, and Invoices.
  - [x] Export TypeScript types generated from Zod schemas for use in both frontend and backend.
- [x] **Develop Cryptography & Nostr Utility Package (`packages/nostr`)**
  - [x] Initialize `packages/nostr/package.json`.
  - [x] Implement AES-256-GCM encryption/decryption functions for encrypting user `nsec` at rest.
  - [x] Build NIP-98 authentication event builder and verifier helpers.
  - [x] Implement Nostr event signer (ephemeral key generation, user `nsec` signature, and remote NIP-46 client).

---

## Phase 2: Cloudflare D1 Database Schema & Hono API Boilerplate

- [x] **Initialize Hono Worker App (`apps/api`)**
  - [x] Run Hono worker initialization inside `apps/api`.
  - [x] Setup `wrangler.toml` binding D1 databases (`DB`), KV namespaces (`CACHE_KV`), and Durable Objects (`LIMITER_DO`).
  - [x] Configure dev scripts utilizing `nvm use` and `wrangler dev`.
- [x] **Design & Apply D1 Database Migrations**
  - [x] Create schema migration file for the `users` table (fields: `pubkey`, `credit_balance`, `subscription_tier` (FREE/PREMIUM/PAY_GO), `total_shares_count`, `total_endpoints_count`, `created_at`, `updated_at`).
  - [x] Create schema migration file for the `rules` table (fields: `id`, `user_pubkey`, `name`, `signing_type`, `encrypted_nsec`, `bot_pubkey`, `bot_privkey`, `template`, `condition_filter`, `target_relays`, `active`, `created_at`).
  - [x] Create schema migration file for `webhook_logs` table (fields: `id`, `rule_id`, `status`, `incoming_payload`, `generated_event`, `delivery_details`, `credits_deducted`, `created_at`).
  - [x] Create schema migration file for `zap_invoices` table (fields: `payment_hash`, `user_pubkey`, `amount_sats`, `status`, `created_at`).
  - [x] Apply migrations to local SQLite environment (`wrangler d1 migrations apply DB --local`).
- [x] **Implement Hono Core API Routes**
  - [x] Configure global middlewares: CORS, logger, and central error handler.
  - [x] Write NIP-98 validation middleware checking signed `Authorization` headers.
  - [x] Implement auth controller: verify NIP-98 signature, fetch/upsert user in D1, and generate a JWT token.
  - [x] Implement CRUD endpoints for rules (authenticated dashboard access).

---

## Phase 3: Webhook Engine & Relay Broadcaster

- [x] **Develop Payload Mapping Engine**
  - [x] Implement JSONPath extraction helper to parse specific values from incoming raw payloads.
  - [x] Integrate template compiler (Liquid or Handlebars lightweight parser) to format the final event content/tags.
  - [x] Build condition validator checking client-configured expressions (e.g. `action == "published"`).
- [x] **Create Signing Hub**
  - [x] Write logic to read rule's signing preference.
  - [x] Implement Ephemeral signing (using raw keypair from D1).
  - [x] Implement Encrypted User `nsec` signing (decrypt private key using `ENCRYPTION_KEY` environment secret, then sign).
  - [x] Implement NIP-46 remote signature request flow via Durable Objects websocket connection.
- [x] **Build WebSocket Relay Broadcaster**
  - [x] Implement dynamic client connection pool to keep active WebSocket links to popular relays.
  - [x] Build concurrent publisher writing events to target relays with timeout handler.
  - [x] Return structured logging information (status of each relay connection/publish request).
- [x] **Integrate Webhook Endpoint (`POST /v1/wh/:rule_id`)**
  - [x] Create route to handle raw webhook payloads without authentication.
  - [x] Read rule configurations from cache (KV) or database (D1).
  - [x] Execute billing checks (reject if user credit <= 0).
  - [x] Process mapping, generate signed event, and broadcast to relays using `c.executionCtx.waitUntil()` to avoid blocking response.
  - [x] Write final execution records to `webhook_logs` table in D1.


---

## Phase 4: Zap Billing Engine (LNURL / NIP-57 Receipts)

- [x] **Define Pricing Models & Credit System**
  - [x] Implement three-tier pricing model logic:
    - [x] **Free**: 100 max shares (notes), 2 max webhooks.
    - [x] **Premium**: $10 (converted to Lightning Sats at invoice creation), 5,000 max shares, 10 max webhooks. Track monthly 30-day subscription expiration.
    - [x] **Pay-Go (Prepaid Wallet)**: 10 sats per successfully shared note, 100 sats per new webhook endpoint creation. Users load their wallet with prepaid credits in advance.
  - [x] Build USD-to-Sats conversion rate helper fetching dynamic exchange rate from a public oracle/API (cached in KV).
- [x] **Expose LNURL-pay Compatibility**
  - [x] Create endpoint `GET /.well-known/lnurlp/:pubkey` returning standard LNURL-pay metadata targeting `delirehberi@emre.xyz`.
  - [x] Create invoice callback endpoint `GET /api/v1/zap/callback` generating a Bolt11 invoice based on requested Satoshis or selected package ($10 Premium upgrade).
- [x] **Implement Zap Receipt Event Verifier**
  - [x] Create endpoint `POST /api/v1/zap/verify` processing incoming `Kind 9735` (Zap Receipt) events.
  - [x] Verify the cryptographic signatures of the Zap Receipt.
  - [x] Validate receipt's description hash against the generated Lightning invoice preimage.
  - [x] Calculate invoice amount/upgrade type and update D1 user table balance (adding prepaid credits for Pay-Go users) or subscription status atomically.
- [x] **Integrate Tier Checks & Deductions in Request Lifecycle**
  - [x] Write hook/middleware to check user's tier constraints before webhook execution or rule creation:
    - [x] Reject webhook trigger if Free tier matches or exceeds 100 notes.
    - [x] Reject webhook trigger if Premium tier matches or exceeds 5,000 notes.
    - [x] Deduct 10 sats from credit balance on Pay-Go execution; reject if balance is under 10 sats.
    - [x] Reject rule creation if Free tier exceeds 2 rules or Premium tier exceeds 10 rules.
    - [x] Deduct 100 sats from credit balance on Pay-Go rule creation; reject if balance is under 100 sats.


---

## Phase 5: React + TailAdmin Client Dashboard Implementation

- [x] **Setup React Dashboard (`apps/dashboard`)**
  - [x] Initialize React + TypeScript SPA using Vite.
  - [x] Set up Tailwind CSS and configure the TailAdmin UI layout (Sidebar, Navbar, Cards).
  - [x] Integrate React Router for dashboard routing.
- [x] **Implement Client Authentication**
  - [x] Create Login page.
  - [x] Detect NIP-07 browser extensions (Alby, nos2x, Amber) and request signature for NIP-98 auth event.
  - [x] Exchange signed event for JWT and persist JWT in browser state/cookies.
- [x] **Build Rule Management UI**
  - [x] Design rule listing page showing rule name, endpoint path, trigger count, and active toggle.
  - [x] Design interactive Rule Creator/Editor wizard:
    - [x] Webhook URL copy block.
    - [x] Source payload input field for live template testing.
    - [x] Selector for Event Kind and Custom Tags mapping.
    - [x] Custom mapping template editor using template parameters.
    - [x] Relay checklist input.
    - [x] Signing preference toggle (Ephemeral bot key / user nsec input / NIP-46 connection string).
- [x] **Build Log Explorer & Billing UI**
  - [x] Build table component with pagination displaying recent webhook triggers from `webhook_logs`.
  - [x] Add slide-over panel displaying raw payload JSON, translated Nostr event, and relay delivery status logs.
  - [x] Create billing dashboard showcasing current credit balance/subscription tier, package selectors (Free, Premium, Pay-Go), usage progress indicators (e.g. "1/2 webhook endpoints used", "84/100 notes shared"), and top-up QR codes for Lightning.

---

## Phase 6: Astro.js Landing Page Development

- [x] **Setup Marketing Site (`apps/landing`)**
  - [x] Initialize Astro.js static marketing site.
  - [x] Apply Tailwind CSS and create an eye-catching, modern, dark-themed page layout.
- [x] **Create Landing Sections & Marketing Pages**
  - [x] Develop Hero section detailing the product concept and a visual flow of webhooks mapping to Nostr.
  - [x] Create Interactive Zap Calculator simulating cost savings, comparing Free, Premium ($10), and Pay-Go tiers.
  - [x] Build feature grids highlighting instant webhook delivery, multiple signing options, and custom mappings.
- [x] **Author Developer Documentation**
  - [x] Add static guide pages showing specific integration walk-throughs (e.g. GitHub Releases, Stripe webhooks, RSS feeds).

---

## Phase 7: End-to-End Testing & Cloudflare Deployment Scripts

- [x] **Write Automated Unit Tests**
  - [x] Implement unit tests for key utilities in `packages/nostr` (AES cipher, event builder, NIP-98 authentication, LNURL helper, signer and broadcaster).
  - [x] Implement Vitest integration tests for API mapping engine and zap verification.
- [x] **Setup Local Test Environment**
  - [x] Local launch scripts for Wrangler dev (`pnpm dev`, `wrangler d1 migrations apply DB --local`).
- [x] **Develop Deployment Workflows**
  - [x] Create deployment scripts compiling and deploying the D1 schema database (`pnpm migrate:remote`).
  - [x] Add Wrangler deploy command scripts in `apps/api/package.json` (`pnpm deploy:api`).
  - [x] Setup Pages deployment scripts in `apps/dashboard/package.json` (`pnpm deploy:dashboard`) and `apps/landing/package.json` (`pnpm deploy:landing`).

---

## Phase 8: Open-Source & Self-Hosting Readiness

- [x] **Non-Commercial Licensing**
  - [x] Add `LICENSE` file containing PolyForm Noncommercial License 1.0.0 (allows personal self-hosting, non-commercial use, academic research).
- [x] **Community & Contributor Guidelines**
  - [x] Add `CONTRIBUTING.md` with developer workflow (`nvm use`, `pnpm install`, local D1 Wrangler setup), monorepo boundaries, and **Supervised AI Policy (NO VIBE CODE)**.
  - [x] Add `CODE_OF_CONDUCT.md` (Contributor Covenant v2.1).
  - [x] Add `SECURITY.md` (vulnerability disclosure policy and cryptographic key safety).
- [x] **GitHub Templates**
  - [x] `.github/ISSUE_TEMPLATE/bug_report.yml` (structured YAML bug report).
  - [x] `.github/ISSUE_TEMPLATE/feature_request.yml` (structured YAML feature request).
  - [x] `.github/ISSUE_TEMPLATE/config.yml` (issue template routing).
  - [x] `.github/PULL_REQUEST_TEMPLATE.md` (PR checklist enforcing tests, build verification, and Supervised AI compliance).
- [x] **Environment & Git Hygiene**
  - [x] Update root `.gitignore` with comprehensive rules and `.dist` template whitelisting.
  - [x] Add `.env.dist` root template.
  - [x] Add `apps/api/.dev.vars.dist` Cloudflare Worker Wrangler local secret template.
  - [x] Add `apps/dashboard/.env.dist` Vite SPA environment template.
  - [x] Add `apps/landing/.env.dist` Astro marketing site environment template.
- [x] **Self-Hosting Documentation**
  - [x] Update `README.MD` with step-by-step self-hosting guide for Cloudflare Workers, D1, KV, and Durable Objects.

