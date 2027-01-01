# Cleave

Browser-based 3D multiplayer UGC game platform built with Next.js 15, Three.js, Zustand, Tailwind CSS, Supabase, and Cloudflare Workers (OpenNext).

## Local Setup

1. Copy `.env.example` to `.env.local` and fill in your Supabase keys.
2. Run `supabase/schema.sql`, then `supabase/migrations/001_v13_overhaul.sql` in the Supabase SQL Editor.
3. Install dependencies and start the dev server:
   - `npm install`
   - `npm run db:seed` (optional demo user)
   - `npm run dev`

## Checks & Deploy

- Typecheck: `npm run typecheck`
- Build web app: `npm run cf:build`
- Deploy web app: `npm run cf:deploy`
- Deploy optional Durable Objects room server: `cd room-worker && npx wrangler deploy`

## What's Included in v13

- **Auth & session hardening:** SHA-256 hashed session tokens, single-query auth lookups, multi-tab-safe logout, async Web Crypto PBKDF2 password hashing (with automatic upgrade for legacy `scrypt` hashes), and timing-safe login checks.
- **Abuse & moderation foundations:** `DECLINED` friend-request tracking, block ownership protection, `DELETE /api/friends/block/[userId]`, `POST /api/games/[id]/unpublish`, `DELETE /api/games/[id]`, `POST /api/reports`, sliding-window rate-limit helper (`src/lib/rate-limit.ts`), and chat sanitization (`src/lib/moderation.ts`).
- **Storage & scaling:** Autosave retention pruning (last 10 autosaves per game), R2 scene-storage helper (`src/lib/storage.ts`) with Postgres fallback, strict `scene-schema` bounds, `https://` or `/assets/` thumbnail checks, and Next.js security headers.
- **Multiplayer & scripting scaffolds:** Standalone Cloudflare Durable Objects WebSocket room server (`room-worker/`) and an isolated Web Worker script sandbox (`src/engine/scriptSandbox.ts`).
- **CI:** `.github/workflows/ci.yml` running `tsc --noEmit` and `npm run build`.
