# NostrBridge AI Agent Guidelines & Architecture Manual

Welcome, Agent. This document defines the engineering standards, architecture, security constraints, and coding patterns required to maintain and build NostrBridge. You must follow this manual without exception.

---

## 1. Architectural Blueprint & Technical Stack

NostrBridge is a rule-based webhook transformer that maps incoming HTTP POST payloads to signed Nostr protocol events and broadcasts them to relays. It operates in a low-latency, edge-computed environment using the Cloudflare stack.

```mermaid
graph TD
    Client[Webhook Source e.g. GitHub/Stripe] -->|HTTP POST JSON| API[api/ Hono Worker]
    API -->|Read Rule & Auth| D1[(Cloudflare D1 SQL)]
    API -->|Check Cache & Rate Limit| KV[(Cloudflare KV / Durable Objects)]
    API -->|Process Mapping| Engine[Payload Mapper - JSONPath & Liquid]
    Engine -->|Sign Event| Signer[Signing Hub: Ephemeral Bot Key / Encrypted nsec / NIP-46]
    Signer -->|Publish Event| Relays[WebSocket Pool - Nostr Relays]
    
    Dashboard[dashboard/ React SPA] -->|NIP-98 Auth / JWT| API
    Landing[landing/ Astro Site] -->|Static & Dynamic Pricing| Client
```

### Monorepo Boundaries & Package Structure
The repository is managed as a `pnpm` monorepo. Shared components, config setups, and utilities are housed in `packages/` to keep our application code clean, dry, and standardized.

*   **`apps/api` (Hono on Cloudflare Workers)**
    *   Exposes endpoints for the dashboard API (auth, rule management, logs).
    *   Exposes the public webhook endpoints: `/v1/wh/:rule_id`.
    *   Handles billing checks and runs the webhook execution engine.
*   **`apps/dashboard` (React + Vite + TailAdmin UI + Tailwind CSS)**
    *   Client SPA where users register, authenticate using NIP-07, construct webhook rules, view event delivery logs, and top up balance.
*   **`apps/landing` (Astro.js)**
    *   Marketing site optimized for page speed, SEO, and static deployment on Cloudflare Pages.
*   **`packages/shared`**
    *   Shared TypeScript interfaces, constants, and Zod schemas (e.g., validation rules for webhook payloads, API request schemas).
*   **`packages/nostr`**
    *   Shared Nostr utilities, event signing wrappers, NIP-05 validator helpers, and NIP-46 client helpers.
*   **`packages/config`**
    *   Shared configuration presets: `tsconfig.json`, Tailwind config extensions, and ESLint rule sets.

#### Rule of Isolation
- **No Circular Dependencies:** Under no circumstances should `packages/` import from `apps/`.
- **Stateless Shareable Logic:** Code in `packages/nostr` and `packages/shared` must be environment-agnostic (run on both edge Worker runtime and in browser environment).

---

## 2. Core Engineering & Operational Principles

### Security First: Private Key & nsec Handling
Handling cryptographic keys securely is our highest priority. Users may configure three levels of signing for their webhook rules:
1.  **Ephemeral Bot Keys:** Generated automatically per rule. The private key (`sec`) is stored in D1. *Must be generated securely using modern cryptographic web APIs (`crypto.getRandomValues`).*
2.  **User-provided `nsec` (Encrypted at Rest):** Users can input their own `nsec`. 
    *   Before storing, it **must** be encrypted in the Hono worker using `AES-256-GCM`.
    *   The encryption key must use a 256-bit environment secret (`ENCRYPTION_KEY`) bound via Wrangler.
    *   The initialization vector (IV) and tag must be stored alongside the encrypted payload in D1.
    *   *Never* expose `nsec` in API responses. The API must return only the public key (`npub`).
3.  **NIP-46 (Nostr Connect):** The worker initiates a signing request targeting a remote signer (e.g., user's mobile app or remote server).
    *   Use Cloudflare Durable Objects to manage the transient NIP-46 WebSocket subscription waiting for the signed response.

### Performance & Memory Optimization on the Edge
*   **KV Caching:** Webhook endpoints `/v1/wh/:rule_id` are high-throughput. Fetching rules directly from D1 on every request is inefficient. You must cache rule definitions and user credit balances in Cloudflare KV with appropriate TTLs (e.g., 5 minutes). Invalidate the KV cache on dashboard updates.
*   **Connection Reuse:** Use WebSocket connection pooling for relay broadcasting. Relays should not be disconnected immediately; instead, maintain persistent connections when rules fire in close succession, or use global state variables inside the worker context to hold connection references across execution lifecycles.
*   **Durable Objects for Rate Limiting:** Implement sliding window rate-limiting via Durable Objects for webhook paths to prevent spam and relay blacklisting.

### Zap-Based Billing Mechanics (NIP-57)
NostrBridge operates on a credit-based utility model. Users load credits by zapping the service's LNURL/Lightning address.
*   **Zap Verification Flow:**
    1.  Generate LNURL-pay endpoints dynamically matching user accounts.
    2.  User zaps the invoice.
    3.  A Nostr relay broadcasts the Zap Receipt (`Kind 9735`).
    4.  Our API exposes a webhook/polling listener checking for incoming `Kind 9735` events.
    5.  Verify the signature of the Zap Receipt, verify the description hash matches the invoice, and read the `bolt11` description to confirm payment amount.
    6.  Atomically increment user credit balance in D1.
*   **Pricing Tiers & Constraints:**
    1.  **Free:** Limited to a maximum of 2 webhook endpoints (rules) and a total lifetime of 100 Nostr shares (notes).
    2.  **Premium:** Costs $10 USD (dynamic conversion to Sats during invoice creation). Grants a maximum of 10 webhook endpoints (rules) and 5,000 Nostr shares (notes).
    3.  **Pay-Go:** No hard limit on endpoints or shares. Deducts 10 sats per successfully shared note, and 100 sats per new webhook endpoint created, taken directly from the user's prepaid wallet balance (which they load in advance via zaps).
*   **Execution Cost Verification:** Ensure check-constraint queries are executed during the rule creation and webhook execution lifecycles to validate the user's tier constraints. Stop processing early and write status failure logs if limits are exceeded or if credit balances fall below the threshold.

---

## 3. Coding Conventions & Standards

You must adhere to the following standards. Any deviations will fail CI linting or architectural reviews.

### TypeScript Strictness
- `"strict": true` is enforced. No `any` type annotations are allowed. Use `unknown` with type-guards if input structure is unverified.
- Use explicit return types for all public functions, API handlers, and database query methods.

### Zod Schema Validation
- All inputs (webhook bodies, API endpoints, environment variables) must be parsed and validated using Zod.
- Export Zod schemas from `packages/shared/schemas` so they can be consumed by both backend and frontend.

### Error Handling & Delivery Logs
- Webhook execution must be highly resilient. Wrap payload mapping and relay broadcasting in `try-catch` blocks.
- **Delivery Log Record:** Every execution must write an audit record to the `webhook_logs` table in D1.
    *   Columns: `id`, `rule_id`, `status` (Success, Failed, Partial), `incoming_payload` (JSON), `generated_event` (JSON), `delivery_details` (JSON array tracking relays and their response/errors), `credits_deducted`, `created_at`.
- Do not let relay connection failures block the worker's response to the client. Send the HTTP response immediately after sending the events to the background via `c.executionCtx.waitUntil()`.

### Code Styling & Formatting
- Use modern ES Modules (`import/export`).
- Use standard HTTP status codes. Use standard Hono helper responses (`c.json()`, `c.text()`).
- Use structured JSON logging on the worker:
  ```typescript
  console.log(JSON.stringify({ level: 'info', message: 'Webhook triggered', ruleId, payload }));
  ```
- **No placeholders:** Write clean, complete implementation logic. Do not insert comment stubs like `// TODO: Implement this later`.

---

## 4. Cloudflare Integration Conventions

### D1 Database Operations
- Maintain database migrations in `apps/api/migrations`.
- Use D1 bindings via Hono context: `c.env.DB`.
- Prefer parameterized queries to avoid SQL Injection:
  ```typescript
  const result = await c.env.DB.prepare("SELECT * FROM rules WHERE id = ?").bind(ruleId).first();
  ```

### Secrets Management
- Sensitive values like JWT secrets, private keys, database encryption keys, and relay passwords must be bound as Secrets in `wrangler.toml` under the `[vars]` block or loaded directly via `wrangler secret put`. Never hardcode keys or commit them to source control.
