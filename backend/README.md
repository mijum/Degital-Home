# Digital Home Backend & Admin CMS

This folder contains the backend persistence, Supabase integration, authentication helpers, and local JSON fallback store for the Digital Home WordPress-style Admin CMS (`/admin`).

## Structure
- `lib/auth.ts` — HMAC-SHA256 signed session cookie helpers, Supabase Auth login, and `.env.local` `ADMIN_PASSWORD` local fallback.
- `lib/cms-store.ts` — Dual-mode CMS data engine (uses Supabase when `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set, otherwise reads/writes `backend/data/cms-store.json`).
- `lib/supabase-rest.ts` — Lightweight typed `fetch` wrapper for Supabase PostgREST with explicit `authMode` (`'anon' | 'user' | 'service'`) isolation.
- `supabase/schema.sql` — Canonical PostgreSQL schema with all tables, indexes, atomic RPCs, and RLS policies.
- `data/cms-store.json` — Auto-seeded local development store (created on first read/write).
- `lib/schemas/runway.ts` — Validation for the home page's Bundle Runway (`site_settings.bundle_runway`), edited in Admin > Pages & Sections. Defaults: `src/data/bundle-runway.ts`.
- `data/audit-log.jsonl` — The admin activity log in local mode: one line per change, append-only and hash-chained. Git ignores it; `AUDIT_LOG_PATH` moves it.
- `handlers/` — The API's request handlers. Each `src/app/api/**/route.ts` only forwards to one of these and returns its response:
  - `handlers/admin/` — `auth.ts` (login, logout, password), `content.ts` (cache purge, FAQs, reviews, site settings, reset, backup), `products.ts`, `coupons.ts`, `orders.ts`, `media.ts`.
  - `handlers/auth/customer.ts` — customer login, logout, me, orders, password, signup and email callback.
  - `handlers/orders.ts` (public checkout and the closed order lookups) and `handlers/uploads.ts` (serving uploaded pictures).
  - `handlers/http.ts` — shared JSON body parsing, `{ error }` responses and route-context types.
- `services/` — Logic shared between handlers: `cms-revalidation.ts` (cache tags and paths per kind of change), `order-pricing.ts` (server-side cart pricing), `order-placement.ts` (saving an order, once per order even when it is submitted twice), `activity-log.ts` (who changed what in the admin panel; in Supabase mode the database triggers on `audit_events` keep it instead), `customer-session.ts` (session cookie responses), `media-library.ts` (the admin media list).

## Local Development & Production Auth Environment Variables
1. **`SESSION_SECRET`** (also accepts `ADMIN_SESSION_SECRET` for backward compatibility):
   - Used to sign the admin and customer session cookies. Each kind has its own key derived from it (`lib/session-token.ts`), so a customer's cookie can never open the admin.
   - **Production requirement (`NODE_ENV=production`)**: Must be set to a cryptographically random secret of at least 32 characters. The server throws an error if it is missing, too short, or left at a development fallback value (never falls back to `ADMIN_PASSWORD`).
2. **`ADMIN_PASSWORD` & `ALLOW_LOCAL_ADMIN_FALLBACK`**:
   - Locally (`NODE_ENV !== 'production'`), `ADMIN_PASSWORD` in `.env.local` allows signing in at `/admin/login` without Supabase.
   - **Production requirement (`NODE_ENV=production`)**: Local `ADMIN_PASSWORD` fallback is **disabled by default** unless `ALLOW_LOCAL_ADMIN_FALLBACK=true` is explicitly set. Weak/default passwords (such as `admin123` or passwords under 12 characters) are rejected in production.

## Connecting Supabase & Admin JWT Claim Setup
1. Run `backend/supabase/schema.sql` in your Supabase SQL Editor (or apply `supabase/migrations/*.sql` via `supabase db push`).
2. Add `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` to `.env.local` and `SUPABASE_SERVICE_ROLE_KEY`. The service-role key is required: without it customers cannot place orders, use coupons, see their orders or delete their account, picture uploads fail, and limits are counted per server instance.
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
- **Only the server writes `public.orders`**:
  - There is no public `INSERT` policy: with one, anybody holding the public key could skip the price, coupon and login checks. `anon` cannot read or write orders; signed-in customers can read their own.
  - Orders are created by `create_order_with_coupon_atomic`, which only the service role may call. It also enforces the coupon limit and one use per customer.
  - Existing databases need `supabase/migrations/20261222000002_orders_server_only.sql`.

## Hosting
The shop runs on a small server (`deploy/`, set-up steps: `backend/supabase/DEPLOYMENT_GUIDE.md`, step 5). It keeps nothing important there: in Supabase mode, files and counters live in Supabase (`supabase/migrations/20261222000003_storage_and_limits.sql`), so a restart, an update or a second server changes nothing.
- **Build** (`deploy/deploy.mjs`): on the owner's computer, as Next.js "standalone" output. Only this script switches that on (`BUILD_STANDALONE`); `npm run build` and `npm start` work as before. It stops if the bundle holds shop data, settings or secrets.
- **Port guard** (`deploy/server/guard.mjs`): only the host's HTTPS proxy may connect. Otherwise visitors could invent the address that login limits count by.
- **Uploaded pictures** (`lib/media-storage.ts`): private bucket `uploads`, read and written with the service role. The address stays `/api/uploads/[filename]`, so the server's own headers (locked-down CSP, `nosniff`) always apply. Limit: 4 MB. Local mode: `backend/data/uploads/`.
- **Limits** (`lib/rate-limit.ts`): table `rate_limits`, reachable only through the service role, with hashed keys. Local mode, or while Supabase cannot be reached: counted in memory.
- **Used 2FA codes** (`handlers/admin/auth.ts`): remembered in the same table, so a code works once, also after a restart.
- **Still in memory**: the double-submit guard for orders (`lib/idempotency.ts`). After a restart the database rule remains, which allows each payment transaction ID only once. In local mode also the signed-out admin tokens (`lib/auth.ts`).

## Login protection
Database part: `supabase/migrations/20261222000004_login_protection.sql`. Settings that only the owner can make in Supabase: `supabase/DEPLOYMENT_GUIDE.md`, step 6.
- **Wrong passwords** (`services/login-guard.ts`, `beginLogin` in `lib/rate-limit.ts`), for admins and customers: 3 free tries, then waits of 2, 4, 8, ... up to 120 seconds for that address. From 3 failures on an account, whatever addresses they came from, every try also needs the Turnstile check. Nobody can lock an account on purpose. Without Turnstile keys a customer account waits at most 10 seconds between tries, and admin tries are slowed per address only. Failures are forgotten 15 minutes after the last one.
- **Supabase's own limit per address** (`lib/supabase-auth.ts`): the visitor's address is passed on as `Sb-Forwarded-For`. Needs an `sb_secret_...` key and "IP address forwarding".
- **Sessions**: in Supabase mode every request with a login cookie asks Supabase whether the session still exists. Signing out, changing the password or removing the admin role therefore works at once on every server. If Supabase cannot answer, nobody counts as signed in.
- **Email links** (`/auth/callback`): opening a link signs nobody in. The page shows whose account it is and asks first, so a link with somebody else's login cannot swap accounts unnoticed.
- **No hints about accounts**: login, sign-up and "Forgot password?" give the same answer in the same time, whether the email has an account or not. For sign-up this needs "Confirm email" in Supabase; in local mode sign-up refuses a registered email. The admin login never checks the password of an email that is not in `ADMIN_EMAILS`.
- **Login log** (`services/auth-log.ts`): table `auth_events` (30 days, shortened emails) and one `[DigitalHome:login]` line in the server log; in local mode `data/audit-log.jsonl`.
- **Local passwords** (`lib/password-hash.ts`): scrypt with N=32768, r=8, p=3. Older records are upgraded at the next login.
