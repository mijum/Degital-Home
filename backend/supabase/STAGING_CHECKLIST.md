# Digital Home — Staging Environment Configuration Checklist (Milestone 4)

Use this checklist **only** with a dedicated, non-production Supabase staging project.  
**Never** modify `.env.local`, expose credentials in chat/logs/commits, migrate live/local production data prematurely, or disable Row Level Security (RLS).

---

## 1. Staging Project & Auth Prerequisites

- [ ] **Dedicated Staging Supabase Project Created** (explicitly approved by project owner; completely separate from production and local JSON dev).
- [ ] **Schema Migration Applied on Empty Staging DB:**
  - Execute [`supabase/migrations/20261204000001_initial_schema.sql`](../../supabase/migrations/20261204000001_initial_schema.sql) in the staging Supabase SQL Editor (or via `supabase link` + `supabase db push`).
- [ ] **Read-Only Schema Verification Executed:**
  - Run [`backend/supabase/verify_staging.sql`](./verify_staging.sql) in the staging SQL Editor and confirm every check matches expected counts (`7` tables with `rowsecurity = true`, `34` columns on `site_settings`, `13` indexes, `3` `updated_at` triggers, `0` permissive policies).
- [ ] **Admin Auth User Created in Staging:**
  - Create a dedicated staging admin account in Supabase Auth with **both**:
    - `app_metadata.role = 'admin'` (set via Supabase Dashboard or Auth Admin API using `service_role`; never `user_metadata`).
    - Email listed in `ADMIN_EMAILS` (if `ADMIN_EMAILS` is configured).
- [ ] **Non-Admin Auth User Created for Negative RLS Testing (Recommended):**
  - Create a second standard user in Supabase Auth **without** `app_metadata.role = 'admin'` (optionally with spoofed `user_metadata: { "role": "admin" }`) to verify both `/api/admin/auth/login` rejection and Postgres RLS denial.

---

## 2. Isolated Staging Environment Variables (Never in `.env.local`)

Store staging test variables in a gitignored `.env.staging.local` file (`.gitignore` already ignores `.env*.local`) or pass them strictly in-memory for the staging test process. **Do not overwrite `.env.local`.**

| Variable | Required? | Staging Rule / Expected Format | Verified Against |
| --- | --- | --- | --- |
| `NODE_ENV` | Yes | `production` (tests full production guardrails) | `backend/lib/env.ts` |
| `SESSION_SECRET` | Yes | >= 32 high-entropy characters (unique to staging) | `validateProductionEnv()` |
| `ADMIN_SESSION_SECRET` | Optional | Matches `SESSION_SECRET` if legacy var checked | `backend/lib/env.ts` |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | `https://<staging-project-ref>.supabase.co` (HTTPS only) | `getValidatedServerEnv()` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Staging project `anon` / publishable key | `supabase-rest.ts` |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Staging `service_role` secret (required for checkout `findActiveCouponByCode()`; server-only) | `cms-store.ts`, `validateProductionEnv()` |
| `ALLOW_LOCAL_ADMIN_FALLBACK` | Yes (`false`) | **Must be `false` or unset** whenever Supabase is enabled | `assertProductionEnvReady()` |
| `ADMIN_EMAILS` | Recommended | Comma-separated staging admin email(s) | `auth.ts` |
| `ADMIN_TOTP_SECRET` | Optional | Omit unless testing 2FA (`>= 16` Base32 chars if set) | `totp.ts` |
| `APP_URL` | Conditional | Omit for `127.0.0.1` local staging test runs, or `https://...` if remote staging host | `env.ts`, `url-canonical.ts` |
| `STAGING_SUPABASE_APPROVED` | Test Gate | Must be `"true"` before `tests/staging/supabase-staging.mjs` will connect | `tests/staging/supabase-staging.mjs` |
| `STAGING_ADMIN_EMAIL` | Test Runner | Staging admin email for `/api/admin/auth/login` test | `tests/staging/supabase-staging.mjs` |
| `STAGING_ADMIN_PASSWORD` | Test Runner | Staging admin password for `/api/admin/auth/login` test | `tests/staging/supabase-staging.mjs` |
| `STAGING_NON_ADMIN_EMAIL` | Optional Test | Standard non-admin Supabase Auth user email for negative RLS check | `tests/staging/supabase-staging.mjs` |
| `STAGING_NON_ADMIN_PASSWORD` | Optional Test | Standard non-admin Supabase Auth user password | `tests/staging/supabase-staging.mjs` |

---

## 3. Known Architecture Notes to Verify During Staging

1. **Supabase Access Token Lifetime vs. Session Cookie TTL (`backend/lib/auth.ts:528-535`):**
   - `authenticateAdminCredentials()` embeds Supabase Auth `access_token` inside `dh_admin_session` (`DEFAULT_TTL_SECONDS = 8h`), while Supabase JWTs default to `1h` (`3600s`) without refresh-token renewal. Verify session validity during active testing; plan JWT expiry or refresh-token support before long-lived admin sessions in production.
2. **Allowlisted Email vs. RLS `app_metadata.role` (`backend/lib/auth.ts:516-519`):**
   - App login allows `app_metadata.role === 'admin'` OR `ADMIN_EMAILS` membership, whereas database RLS **requires** `app_metadata.role = 'admin'`. Always provision `app_metadata.role = 'admin'` for every Supabase admin account.
3. **`public.media` Metadata vs. Local Binary Uploads (`src/app/api/admin/media/route.ts`):**
   - Database table `public.media` and its RLS policies (`Public read media`, `Admin all media`) are provisioned in PostgreSQL, while `/api/admin/upload` & `/api/admin/media` currently read/write local `backend/data/uploads/`. Staging tests verify `public.media` metadata & RLS directly via PostgREST alongside the local upload security checks.
4. **Local Data Isolation:**
   - Capture SHA-256 hash of `backend/data/cms-store.json` before and after running `tests/staging/supabase-staging.mjs` to guarantee local JSON data is never read, modified, or migrated.
