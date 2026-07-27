# NostrBridge — Master Pitch Deck

> **Bridging Web2 Webhooks to the Decentralized Nostr Protocol**  
> _Zero-Infrastructure SaaS Transformer hosted on Cloudflare Workers with Native Lightning Zap Billing._

---

## 📌 Executive Summary

**NostrBridge** is an edge-native, rule-based SaaS gateway that automatically ingests incoming HTTP webhooks from traditional web applications (such as GitHub, Stripe, IMDb, Goodreads, RSS feeds, and custom microservices), formats the payload according to customizable templates, cryptographically signs the generated events, and publishes them across the global Nostr relay network.

---

## 🎯 Slide 1: Title & Vision

### Slide Content

- **Title**: NostrBridge
- **Subtitle**: Connect Any Web Event to the Decentralized Nostr Protocol in Seconds.
- **Tagline**: The Zero-Infrastructure Bridge between Web2 APIs and Decentralized Social Networks.
- **Presenter**: NostrBridge Core Team

### 🎙️ Speaker Notes

> "Welcome everyone. Today we are introducing NostrBridge — the missing connective tissue between traditional Web2 webhooks and the decentralized Nostr network. Whether you are an open-source maintainer publishing release notes, a reader sharing Goodreads updates, a movie buff posting IMDb ratings, or a business tracking Stripe sales, NostrBridge handles payload parsing, cryptographic signing, relay publishing, and lightning billing at the edge with sub-100ms latency."

---

## 🚨 Slide 2: The Problem

### Slide Content

- **1. Activity Trapped in Centralized Silos**
  - Millions of creators, developers, and avid consumers build data on Web2 platforms (GitHub, IMDb, Goodreads, Spotify, Stripe).
  - Cross-posting or syndicating this data to decentralized protocols like Nostr currently requires writing custom backend daemons and running 24/7 server infrastructure.
- **2. Key Management & Security Vulnerabilities**
  - Automated bot accounts often require managing `nsec` private keys on self-hosted servers, exposing users to key theft.
- **3. Lack of Native Protocol Monetization**
  - Existing automation tools (e.g. Zapier, Make) rely on subscription credit card billing and lack native support for open protocols and micro-payments.

### 🎙️ Speaker Notes

> "Centralized social media networks locked our data inside walled gardens. Nostr liberated social data with open relays and public key cryptography. However, connecting existing Web2 services to Nostr is friction-heavy. If a developer wants GitHub release notes or a book reviewer wants Goodreads status updates auto-published to Nostr, they must spin up custom servers, manage private key security, and handle WebSocket pool connections. NostrBridge eliminates all of this friction."

---

## ⚡ Slide 3: The Solution (NostrBridge)

### Slide Content

- **Zero-Infrastructure SaaS Transformer**
  - Simple webhook endpoints (`POST /v1/wh/:rule_id`) that accept JSON payloads from any HTTP source.
- **Flexible JSONPath & Template Engine**
  - Transform complex JSON payloads into formatted markdown, tags, and Kind-specific Nostr events (Kind 1 notes, Kind 30023 long-form, etc.).
- **Multi-Tier Cryptographic Signing**
  - Supports **NIP-46** (Nostr Connect remote signing), **AES-256 Encrypted `nsec`**, or auto-generated **Ephemeral Bot Keys**.
- **Protocol-Native Micro-Billing**
  - Powered by Bitcoin Lightning Zaps (NIP-57 / LNURL-pay) for instant pay-per-execution micro-payments.

### 🎙️ Speaker Notes

> "NostrBridge turns complex HTTP payloads into signed Nostr events in milliseconds. Users create rules in a clean React dashboard, define JSONPath extraction filters, choose their signing preference — including zero-trust remote signing via NIP-46 — and let NostrBridge handle relay broadcasting automatically across Cloudflare's global edge network."

---

## 🌐 Slide 4: Key Target Use Cases

### Slide Content

| Vertical                    | Source Webhook           | Nostr Event Output      | Use Case Description                                                                                 |
| :-------------------------- | :----------------------- | :---------------------- | :--------------------------------------------------------------------------------------------------- |
| **Personal Life & Media**   | **IMDb & Goodreads**     | Kind 1 Note             | Auto-publish movie ratings (`"Rated 5/5 stars for Dune Part Two"`) or book reading progress updates. |
| **Personal Media**          | **Spotify & Letterboxd** | Kind 1 Note             | Broadcast music scrobbles or film review logs directly to follower feeds.                            |
| **Open Source**             | **GitHub & GitLab**      | Kind 1 / Kind 30023     | Auto-announce new release tags, critical issues, and repository milestones.                          |
| **E-Commerce & SaaS**       | **Stripe & Shopify**     | Kind 1 (Private/Public) | Send real-time merchant sale alerts or automated proof-of-purchase notifications.                    |
| **News & Publishing**       | **RSS & Substack**       | Kind 1 / Kind 30023     | Auto-syndicate blog posts, news feeds, and podcasts to decentralized Nostr clients.                  |
| **Developers & Automation** | **Custom HTTP APIs**     | Custom Kind Events      | Microservice monitoring, server alert dispatching, and IoT device triggers.                          |

### 🎙️ Speaker Notes

> "What makes NostrBridge versatile is its breadth of application. Individuals can use it for personal life syndication — broadcasting IMDb watchlists or Goodreads book reviews automatically. Developers use it for release announcements. Merchants use it for Stripe sales alerts. Everything connects via standard webhooks."

---

## 🛠️ Slide 5: How It Works (Engine & Workflow)

### Slide Content

```mermaid
flowchart LR
    A[Incoming Webhook\ne.g., IMDb / GitHub / Stripe] -->|JSON Payload| B[Cloudflare Edge Worker\nPOST /v1/wh/:rule_id]
    B -->|Check Rate Limit & Balance| C{D1 DB & KV Cache}
    C -->|Valid| D[JSONPath Mapping Engine]
    D -->|Format Content| E[Signing Hub\nNIP-46 / AES Encrypted / Ephemeral]
    E -->|Signed Nostr Event| F[Relay Broadcaster\nWebSocket Client Pool]
    F -->|Publish| G[Nostr Relays\ndamus, nos.lol, relay.primal.net]
```

1. **Ingest**: Webhook receiver verifies payload authenticity and rate limits via Durable Objects.
2. **Transform**: Extract fields using JSONPath (e.g. `$.movie.title`, `$.rating`) and render Liquid templates.
3. **Sign**: Cryptographically sign the Nostr event using the rule's preferred signing provider.
4. **Broadcast**: Concurrent WebSocket connections push the event to target relays with delivery logging.

### 🎙️ Speaker Notes

> "Under the hood, incoming webhooks hit our Hono API on Cloudflare Workers. We check user credit balances in KV and D1, extract variables using JSONPath, render custom templates, cryptographically sign the payload, and broadcast to configured Nostr relays in parallel using `waitUntil()` so the webhook response returns immediately."

---

## 💰 Slide 6: Business Model & Zap Billing

### Slide Content

- **Protocol-Native Payment Model**
  - Fully integrated with Bitcoin Lightning Zaps (NIP-57 / LNURL-pay). Users top up via Lightning wallets (e.g., Alby, Phoenix, Zeus, Mutiny).

| Tier              | Price                                 | Monthly Limit | Included Features                                            |
| :---------------- | :------------------------------------ | :------------ | :----------------------------------------------------------- |
| **Free**          | $0 / 0 Sats                           | 100 Notes     | 2 Webhook Endpoints, Ephemeral Signing, Basic Templates      |
| **Pay-As-You-Go** | 10 Sats / note<br>100 Sats / endpoint | Unlimited     | Prepaid Lightning Wallet, All Signing Options, Custom Relays |
| **Premium**       | $10 / month<br>_(Paid in Sats)_       | 5,000 Notes   | 10 Webhook Endpoints, Priority Relays, Detailed Audit Logs   |

### 🎙️ Speaker Notes

> "Traditional SaaS billing requires credit cards and recurring merchant accounts. NostrBridge leverages Bitcoin Lightning Zaps (NIP-57). Pay-Go users pay 10 sats per successfully published note and 100 sats per new endpoint created. For power users, our Premium tier offers 5,000 notes for $10 per month, verified instantly on-chain via Kind 9735 Zap receipts."

---

## 🏗️ Slide 7: Technology Stack & Edge Architecture

### Slide Content

- **Edge Router**: Hono.js running on Cloudflare Workers (sub-100ms global latency).
- **Relational Data & Cache**: Cloudflare D1 (SQLite at edge) & Cloudflare KV (low-latency lookup).
- **Concurrency & State**: Cloudflare Durable Objects for rate-limiting and NIP-46 socket coordination.
- **Frontend Dashboard**: Single Page Application built with Vite, React, TailAdmin, and Tailwind CSS.
- **Marketing Site**: Static/SSR Astro.js site deployed on Cloudflare Pages.
- **Cryptographic Engine**: `nostr-tools`, NIP-98 (HTTP Auth), NIP-57 (Zaps), NIP-46 (Remote Signer), AES-256-GCM encryption.

### 🎙️ Speaker Notes

> "NostrBridge is built entirely on modern edge technology. By running on Cloudflare Workers with D1, KV, and Durable Objects, we achieve zero server maintenance, high availability across 300+ edge nodes globally, and sub-100ms processing times while keeping operational costs minimal."

---

## 🏆 Slide 8: Competitive Advantage & Moat

### Slide Content

| Feature                           |         NostrBridge          |    Zapier / Make    |   Self-Hosted Scripts    |
| :-------------------------------- | :--------------------------: | :-----------------: | :----------------------: |
| **Nostr-Native Protocol Support** | ✅ Full (NIP-01, 57, 98, 46) |       ❌ None       | ⚠️ Manual implementation |
| **Zero Infrastructure Setup**     |    ✅ Ready in 2 minutes     |      ✅ Ready       | ❌ Server setup required |
| **Zero-Trust NIP-46 Signing**     |         ✅ Supported         |       ❌ N/A        |     ⚠️ Complex setup     |
| **Micro-Payment Support (Sats)**  |      ✅ Lightning Zaps       | ❌ Credit Card Only |          ❌ N/A          |
| **Global Edge Latency**           |          ✅ < 100ms          |   ❌ Multi-second   |     ⚠️ Varies by VPS     |

### 🎙️ Speaker Notes

> "Compared to general-purpose tools like Zapier, NostrBridge is built natively for the Nostr ecosystem. We support NIP-46 remote signing, native Lightning Zaps, and sub-second relay broadcasting. Compared to self-hosting scripts, we offer zero server maintenance and complete audit logs in a clean dashboard."

---

## 🚀 Slide 9: Development Status & Roadmap

### Slide Content

#### Completed Milestones (Phases 1 - 6)

- [x] **Phase 1**: Monorepo structure, `@nostrbridge/shared` types & `@nostrbridge/nostr` crypto wrappers.
- [x] **Phase 2**: Cloudflare D1 migrations (Users, Rules, WebhookLogs, Invoices) & Hono NIP-98 auth API.
- [x] **Phase 3**: Webhook transformation engine, JSONPath parser, Liquid templates, and relay broadcaster.
- [x] **Phase 4**: Lightning Zap billing engine (LNURL-pay, Kind 9735 receipt verification, tier checks).
- [x] **Phase 5**: React SPA Dashboard with rule builder, logs inspector, and top-up modal.
- [x] **Phase 6**: Astro marketing site, documentation guides, and E2E verification.

#### Upcoming Roadmap

- 🔮 **NIP-47 (Nostr Wallet Connect)**: Automated outbound zaps triggered by webhooks.
- 🔮 **Template Marketplace**: Pre-configured templates for IMDb, Goodreads, GitHub, Stripe, Shopify, and Spotify.
- 🔮 **Multi-Tenant Analytics**: Detailed metrics on relay delivery performance and payload processing times.

### 🎙️ Speaker Notes

> "All core phases of NostrBridge are complete and verified. The backend API, payment verifier, rule engine, React dashboard, and marketing site are production-ready. Our next milestones include template sharing marketplaces and NIP-47 Nostr Wallet Connect integration."

---

## 🎯 Slide 10: Strategic Vision & The Ask

### Slide Content

- **Vision**: Become the standard webhook automation layer for the decentralized web.
- **The Ask**:
  - **Relay Partners**: Collaborative relay pooling and performance optimization.
  - **Ecosystem Developers**: Integration with popular Nostr clients (Damus, Primal, Amethyst, Coracle).
  - **Community Growth**: Open-source contributions, rule template sharing, and user feedback.

### 🎙️ Speaker Notes

> "NostrBridge opens up infinite possibilities for connecting the decentralized web with existing digital workflows. We invite relay operators, client developers, and community members to partner with us as we expand Nostr's capabilities. Thank you!"
