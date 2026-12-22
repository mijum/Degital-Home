# Digital Home Backend & Admin CMS

This folder contains the backend persistence, Supabase integration, authentication helpers, and local JSON fallback store for the Digital Home WordPress-style Admin CMS (`/admin`).

## Structure
- `lib/auth.ts` — HMAC-SHA256 signed session cookie helpers, Supabase Auth login, and `.env.local` `ADMIN_PASSWORD` local fallback.
- `lib/cms-store.ts` — Dual-mode CMS data engine (uses Supabase when `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set, otherwise reads/writes `backend/data/cms-store.json`).
- `lib/supabase-rest.ts` — Lightweight typed `fetch` wrapper for Supabase PostgREST with explicit `authMode` (`'anon' | 'user' | 'service'`) isolation.
- `supabase/schema.sql` — Canonical PostgreSQL schema with all tables, indexes, atomic RPCs, and RLS policies.
- `data/cms-store.json` — Auto-seeded local development store (created on first read/write).
- `data/audit-log.jsonl` — The admin activity log in local mode: one line per change, append-only and hash-chained. Git ignores it; `AUDIT_LOG_PATH` moves it.
- `handlers/` — The API's request handlers. Each `src/app/api/**/route.ts` only forwards to one of these and returns its response:
  - `handlers/admin/` — `auth.ts` (login, logout, password), `content.ts` (cache purge, FAQs, reviews, site settings, reset, backup), `products.ts`, `coupons.ts`, `orders.ts`, `media.ts`.
  - `handlers/auth/customer.ts` — customer login, logout, me, orders, password, signup and email callback.
  - `handlers/orders.ts` (public checkout and the closed order lookups) and `handlers/uploads.ts` (serving uploaded pictures).
  - `handlers/http.ts` — shared JSON body parsing, `{ error }` responses and route-context types.
- `services/` — Logic shared between handlers: `cms-revalidation.ts` (cache tags and paths per kind of change), `order-pricing.ts` (server-side cart pricing), `order-placement.ts` (saving an order, once per order even when it is submitted twice), `activity-log.ts` (who changed what in the admin panel; in Supabase mode the database triggers on `audit_events` keep it instead), `customer-session.ts` (session cookie responses), `media-library.ts` (the admin media list).

## Local Development & Production Auth Environment Variables
1. **`SESSION_SECRET`** (also accepts `ADMIN_SESSION_SECRET` for backward compatibility):
   - Used to sign and verify `dh_admin_session` HMAC-SHA256 cookies.
   - **Production requirement (`NODE_ENV=production`)**: Must be set to a cryptographically random secret of at least 32 characters. The server throws an error if it is missing, too short, or left at a development fallback value (never falls back to `ADMIN_PASSWORD`).
2. **`ADMIN_PASSWORD` & `ALLOW_LOCAL_ADMIN_FALLBACK`**:
   - Locally (`NODE_ENV !== 'production'`), `ADMIN_PASSWORD` in `.env.local` allows signing in at `/admin/login` without Supabase.
   - **Production requirement (`NODE_ENV=production`)**: Local `ADMIN_PASSWORD` fallback is **disabled by default** unless `ALLOW_LOCAL_ADMIN_FALLBACK=true` is explicitly set. Weak/default passwords (such as `admin123` or passwords under 12 characters) are rejected in production.

## Connecting Supabase & Admin JWT Claim Setup
1. Run `backend/supabase/schema.sql` in your Supabase SQL Editor (or apply `supabase/migrations/*.sql` via `supabase db push`).
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `.env.local` (and `SUPABASE_SERVICE_ROLE_KEY` only if trusted server-side routes explicitly require service-role access).
3. Create an admin user in Supabase Authentication and assign `app_metadata.role = 'admin'`:
   - RLS `"Admin all ..."` policies invoke `public.is_admin_user()`, which checks `((auth.jwt() -> 'app_metadata') ->> 'role') = 'admin'`. Generic `authenticated` users do **not** have admin read/write access.
   - **Security warning**: Always store the admin role in **`app_metadata`**, NEVER in `user_metadata` (authenticated users can edit their own `user_metadata`).
   - **Option A — Supabase Dashboard**: Authentication → Users → select the admin user → edit **App Metadata** to `{ "role": "admin" }`.
   - **Option B — Supabase SQL Editor**:
     ```sql
     update auth.users
     set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
     where email = 'admin@example.com';
     ```
   - **Re-authentication required**: After updating `app_metadata`, sign out and sign in again at `/admin/login` so Supabase issues a new JWT containing the updated `app_metadata.role` claim.

## `SUPABASE_SERVICE_ROLE_KEY` Isolation & `orders` RLS Behavior
- **`SUPABASE_SERVICE_ROLE_KEY` is strictly server-only**:
  - Never prefix `SUPABASE_SERVICE_ROLE_KEY` (or `SESSION_SECRET` / `ADMIN_PASSWORD`) with `NEXT_PUBLIC_`.
  - Never import `backend/*` or `SUPABASE_SERVICE_ROLE_KEY` into `'use client'` components or client-reachable modules.
  - `supabaseRest()` in `backend/lib/supabase-rest.ts` accepts `authMode?: 'anon' | 'user' | 'service'`:
    - When `authMode` is omitted, it defaults to `'user'` if `authToken` is provided, and otherwise `'anon'` — it **never** silently falls back to `SUPABASE_SERVICE_ROLE_KEY`.
    - `authMode: 'service'` uses `SUPABASE_SERVICE_ROLE_KEY` only when explicitly requested by trusted server-side code, and fails closed (`status: 500`) if the key is missing.
- **`public.orders` is insert-only for public callers**:
  - `anon` and non-admin `authenticated` users can only `INSERT` pending orders (`status = 'pending' and n8n_webhook_dispatched = false`), with **zero** public `SELECT`, `UPDATE`, or `DELETE` policies.
  - Because `anon` callers cannot `SELECT` from `orders`, any `anon` PostgREST insert must send `Prefer: return=minimal` (not `return=representation`), or be executed server-side with `authMode: 'service'` after validation.
