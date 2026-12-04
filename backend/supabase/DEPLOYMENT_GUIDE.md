# Digital Home — Supabase Production Database Preparation Guide

This document covers Milestone 3 database provisioning, migration management, rollback procedures, schema verification, and the integration test plan before connecting a live Supabase project in Milestone 4.

---

## 1. Schema & Migration Artifacts

- Primary schema (kept byte-identical):
  - `supabase/schema.sql`
  - `backend/supabase/schema.sql`
- Initial idempotent migration:
  - `supabase/migrations/20261204000001_initial_schema.sql`

### Covered Tables (7)

| Table | Primary Key | Unique Constraints | Triggers | Public (`anon`) Access | Admin (`app_metadata.role = 'admin'`) |
| --- | --- | --- | --- | --- | --- |
| `public.site_settings` | `id` (`'default'`) | — | `trg_site_settings_updated_at` | `SELECT` | `ALL` |
| `public.products` | `id` | `slug` | `trg_products_updated_at` | `SELECT` (`is_active = true`) | `ALL` |
| `public.orders` | `id` | `order_number` | `trg_orders_updated_at` | `INSERT` only (`status = 'pending'`, `n8n_webhook_dispatched = false`) | `ALL` |
| `public.reviews` | `id` | — | — | `SELECT` | `ALL` |
| `public.faqs` | `id` | — | — | `SELECT` (`is_active = true`) | `ALL` |
| `public.coupons` | `id` | `code` | — | **None** (server uses `service_role`) | `ALL` |
| `public.media` | `id` | `filename` | — | `SELECT` | `ALL` |

---

## 2. Database Provisioning Guide

### Step 1: Create Supabase Project & Collect Credentials
1. Create a production Supabase project in the target region closest to Bangladesh (`ap-southeast-1` Singapore recommended).
2. In **Project Settings -> API**, record:
   - `NEXT_PUBLIC_SUPABASE_URL` (`https://<project-ref>.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable/anon key)
   - `SUPABASE_SERVICE_ROLE_KEY` (**server-only secret**; required for server-side coupon validation in `findActiveCouponByCode()` and admin provisioning).
3. Never configure `ALLOW_LOCAL_ADMIN_FALLBACK=true` alongside Supabase environment variables (`validateProductionEnv()` rejects conflicting auth modes).

### Step 2: Apply Schema / Migration
Choose **one** of the following methods:
- **Option A — Supabase CLI:**
  ```bash
  supabase link --project-ref <project-ref>
  supabase db push
  ```
- **Option B — Supabase Dashboard SQL Editor:**
  Paste the contents of `supabase/migrations/20261204000001_initial_schema.sql` (or `supabase/schema.sql`) and execute cleanly in one transaction. Both are idempotent (`create table if not exists`, `alter table ... add column if not exists`, `drop policy if exists`, `drop trigger if exists`).

### Step 3: Provision Admin User (`app_metadata.role = 'admin'`)
Row-Level Security strictly checks `(auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'` — **not** user-editable `user_metadata`.

1. Create your admin user in **Authentication -> Users** (or via Auth Admin API).
2. Assign `"role": "admin"` inside `app_metadata` using the Supabase Admin API (`service_role` key):
   ```bash
   curl -X PUT "https://<project-ref>.supabase.co/auth/v1/admin/users/<ADMIN_USER_UUID>" \
     -H "apikey: <SUPABASE_SERVICE_ROLE_KEY>" \
     -H "Authorization: Bearer <SUPABASE_SERVICE_ROLE_KEY>" \
     -H "Content-Type: application/json" \
     -d '{"app_metadata": {"role": "admin"}}'
   ```
3. Configure `ADMIN_EMAILS=<admin-email>` (or `ADMIN_EMAIL`) and optional `ADMIN_TOTP_SECRET` in production environment variables.
4. Keep `ALLOW_LOCAL_ADMIN_FALLBACK` unset or `"false"`.

### Step 4: Seed or Migrate Existing Local CMS Data
1. Before switching `.env` to Supabase mode, sign in to the local `/admin` panel and export a full backup from **Admin -> Backup** (`GET /api/admin/backup`) to save `site_settings`, `products`, `reviews`, `faqs`, and `coupons`.
2. Deploy or start the application with valid Supabase credentials and sign in via Supabase Auth (`/admin/login`).
3. Import the exported JSON via **Admin -> Backup** (`POST /api/admin/backup`) so products, site settings, theme presets, reviews, FAQs, and coupons populate Supabase through `sanitizeSnapshot()` and server-side validation.
4. **Media Uploads Operational Note:** `public.media` tracks uploaded media metadata and RLS, whereas `/api/admin/upload` currently writes binary files to local disk (`backend/data/uploads/`). For ephemeral serverless hosts (e.g., Vercel), store uploaded binaries in a Supabase Storage bucket (or external HTTPS CDN) and paste HTTPS URLs before Milestone 4 production deployment.

---

## 3. Rollback Strategy

### A. Pre-Cutover Rollback (Zero Data Loss)
If deployment smoke tests fail during Milestone 4 cutover:
1. Revert production environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) or switch back to the previous deployment revision.
2. No local data (`backend/data/cms-store.json`, `backend/data/uploads/`) is modified when running in Supabase mode.

### B. Schema Column/Trigger Rollback (Additive Upgrade Revert)
If reverting only the Milestone 3 schema additions on an existing Supabase database without dropping tables:
```sql
begin;
drop trigger if exists trg_site_settings_updated_at on public.site_settings;
drop trigger if exists trg_products_updated_at on public.products;
drop trigger if exists trg_orders_updated_at on public.orders;
drop function if exists public.set_updated_at();

drop index if exists public.idx_products_sort_order;
drop index if exists public.idx_orders_transaction_id;
drop index if exists public.idx_reviews_created_at;
drop index if exists public.idx_reviews_product_slug;
drop index if exists public.idx_faqs_sort_order;
drop index if exists public.idx_coupons_active_code;
drop index if exists public.idx_media_created_at;
commit;
```

### C. Full Clean-Slate Teardown (Staging Only — Destructive!)
> **WARNING:** Never run this against a live database with customer orders. Export `/api/admin/backup` and take a Postgres dump first.
```sql
begin;
drop table if exists public.media cascade;
drop table if exists public.coupons cascade;
drop table if exists public.faqs cascade;
drop table if exists public.reviews cascade;
drop table if exists public.orders cascade;
drop table if exists public.products cascade;
drop table if exists public.site_settings cascade;
drop function if exists public.is_admin_user();
drop function if exists public.set_updated_at();
commit;
```

---

## 4. Schema Verification Checklist

Run these SQL checks in Supabase SQL Editor after provisioning:

1. **Verify all 7 tables and RLS enabled:**
   ```sql
   select tablename, rowsecurity
   from pg_tables
   where schemaname = 'public'
     and tablename in ('site_settings', 'products', 'orders', 'reviews', 'faqs', 'coupons', 'media')
   order by tablename;
   ```
   Expected: 7 rows, all with `rowsecurity = true`.

2. **Verify `site_settings` has all 34 columns matching `SiteSettings`:**
   ```sql
   select count(*) as column_count
   from information_schema.columns
   where table_schema = 'public' and table_name = 'site_settings';
   ```
   Expected: `34`.

3. **Verify RLS policies (no public `SELECT` on `orders`, no public access on `coupons`):**
   ```sql
   select tablename, policyname, roles, cmd, qual, with_check
   from pg_policies
   where schemaname = 'public'
   order by tablename, policyname;
   ```
   Expected:
   - `orders`: `"Public insert orders"` (`INSERT`, `anon/authenticated`, `status = 'pending' AND n8n_webhook_dispatched = false`), `"Admin all orders"` (`ALL`, `authenticated`, `app_metadata.role = 'admin'`).
   - `coupons`: Only `"Admin all coupons"` (`ALL`, `authenticated`, `app_metadata.role = 'admin'`).

4. **Verify indexes and `updated_at` triggers:**
   ```sql
   select indexname, tablename from pg_indexes where schemaname = 'public' order by tablename, indexname;
   select trigger_name, event_object_table from information_schema.triggers where trigger_schema = 'public';
   ```
   Expected triggers on `site_settings`, `products`, and `orders`.

---

## 5. Supabase Integration Test Plan (Pre-Production Staging)

Execute against a disposable Supabase staging project in Milestone 4 before production traffic cutover:

| ID | Scenario | Actor / Auth Mode | Expected Result |
| --- | --- | --- | --- |
| `DB-INT-01` | Public storefront read (`site_settings`, active `products`, `reviews`, active `faqs`) | `anon` | `200 OK`; inactive products/FAQs hidden by RLS |
| `DB-INT-02` | Public enumeration attempt on `orders` or `coupons` via PostgREST | `anon` & non-admin `authenticated` | `orders` returns `401/403` (or 0 rows if `SELECT` blocked); `coupons` returns `401/403`/empty |
| `DB-INT-03` | Spoofed `user_metadata: { "role": "admin" }` JWT attempts mutation | `authenticated` non-admin | Rejected (`403` / `42501`) because policies check `app_metadata` only |
| `DB-INT-04` | Anon order checkout via `POST /api/orders` (`Prefer: return=minimal`) | `anon` | `201 Created`; order saved with `status = 'pending'`, `n8n_webhook_dispatched = false` |
| `DB-INT-05` | Anon direct `orders` insert forcing `status = 'delivered'` or `n8n_webhook_dispatched = true` | `anon` | Rejected by RLS `WITH CHECK` (`403` / `42501`) |
| `DB-INT-06` | Coupon verification during `POST /api/orders` (`findActiveCouponByCode`) | `service_role` | Valid active coupon applies exact server-calculated BDT discount without exposing coupons publicly |
| `DB-INT-07` | Admin full `site_settings` save + clearing optional `logo_url`/`favicon_url` | Admin JWT (`app_metadata.role = 'admin'`) | `200 OK`; all 34 columns round-trip; cleared `logo_url` becomes `NULL` and stays cleared on reload |
| `DB-INT-08` | Admin CRUD for `products`, `orders` (`PATCH` + bulk), `reviews`, `faqs`, `coupons` | Admin JWT | Create, read, update (`trg_*_updated_at` advances `updated_at`), delete, and duplicate slug/code `409` error handling verified |
| `DB-INT-09` | Production fail-closed startup/persistence (`NODE_ENV=production` without valid Supabase or explicit `ALLOW_LOCAL_ADMIN_FALLBACK=true`) | Server runtime | Throws startup/DAL error; never silently falls back to `backend/data/cms-store.json` |
