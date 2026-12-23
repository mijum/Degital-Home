# Digital Home — Supabase Production Database Preparation Guide

This document covers Milestone 3 database provisioning, migration management, rollback procedures, schema verification, and the integration test plan before connecting a live Supabase project in Milestone 4.

---

## 1. Schema & Migration Artifacts

- Canonical schema:
  - `backend/supabase/schema.sql`
- Additive migrations:
  - `supabase/migrations/20261204000001_initial_schema.sql`
  - `supabase/migrations/20261208000001_customer_id_and_coupon_caps.sql`
  - `supabase/migrations/20261208000002_security_fortress.sql`
  - `supabase/migrations/20261222000001_bundle_runway.sql`
  - `supabase/migrations/20261222000002_orders_server_only.sql`
  - `supabase/migrations/20261222000003_storage_and_limits.sql`
  - `supabase/migrations/20261222000004_login_protection.sql`
  - `supabase/migrations/20261222000005_table_access.sql`

Besides the tables below, `public.rate_limits` counts login and request limits (only the service role can reach it), and `public.auth_events` is the login log (admins can read it, see step 6). Uploaded pictures are in the private Storage bucket `uploads`.

### Covered Tables (7)

| Table | Primary Key | Unique Constraints | Triggers | Public (`anon`) Access | Admin (`app_metadata.role = 'admin'`) |
| --- | --- | --- | --- | --- | --- |
| `public.site_settings` | `id` (`'default'`) | — | `trg_site_settings_updated_at` | `SELECT` | `ALL` |
| `public.products` | `id` | `slug` | `trg_products_updated_at` | `SELECT` (`is_active = true`) | `ALL` |
| `public.orders` | `id` | `order_number` | `trg_orders_updated_at` | **None** (server uses `service_role`) | `ALL` |
| `public.reviews` | `id` | — | — | `SELECT` | `ALL` |
| `public.faqs` | `id` | — | — | `SELECT` (`is_active = true`) | `ALL` |
| `public.coupons` | `id` | `code` | — | **None** (server uses `service_role`) | `ALL` |
| `public.media` | `id` | `filename` | — | `SELECT` | `ALL` |

---

## 2. Database Provisioning Guide

### Step 1: Create Supabase Project & Collect Credentials
1. Create a production Supabase project in the target region closest to Bangladesh (`ap-southeast-1` Singapore recommended).
2. In **Settings -> API Keys**, record:
   - `NEXT_PUBLIC_SUPABASE_URL` (`https://<project-ref>.supabase.co`)
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable/anon key)
   - `SUPABASE_SERVICE_ROLE_KEY`: a **secret key that starts with `sb_secret_`**, not the older `service_role` key. Only with the new kind can Supabase count login tries per visitor (step 6). (**server-only secret**; required for server-side coupon validation in `findActiveCouponByCode()` and admin provisioning).
3. Never configure `ALLOW_LOCAL_ADMIN_FALLBACK=true` alongside Supabase environment variables (`validateProductionEnv()` rejects conflicting auth modes).

### Step 2: Apply Schema / Migration
Choose **one** of the following methods:
- **Option A — Supabase CLI:**
  ```bash
  npx supabase@3.7.0 login
  npx supabase@3.7.0 link --project-ref <project-ref>
  npx supabase@3.7.0 db push --remote --dry-run
  npx supabase@3.7.0 db push --remote
  ```
- **Option B — Supabase Dashboard SQL Editor:**
  Paste the contents of `backend/supabase/schema.sql` and execute cleanly in one transaction. It is fully idempotent (`create table if not exists`, `alter table ... add column if not exists`, `drop policy if exists`, `drop trigger if exists`).

Stay with the method you started with. Option B keeps no list of the files it has applied, so run each new file from `supabase/migrations/` in the SQL Editor as well. If the project is linked to GitHub, "Deploy to production" (Settings -> Integrations) applies those files on every push to `main`: leave it off with option B.

### Step 3: Provision Admin User (`app_metadata.role = 'admin'`)
Row-Level Security strictly checks `(auth.jwt() -> 'app_metadata' ->> 'role') = 'admin'` — **not** user-editable `user_metadata`.

1. Create your admin user in **Authentication -> Users** (or via Auth Admin API).
2. Give that user the admin role. Run this in the **SQL Editor** with your admin email:
   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role": "admin"}'::jsonb
   where email = 'admin@example.com';
   ```
3. Configure `ADMIN_EMAILS=<admin-email>` (or `ADMIN_EMAIL`; an admin needs the role and must be on this list) and optional `ADMIN_TOTP_SECRET` in production environment variables.
4. Keep `ALLOW_LOCAL_ADMIN_FALLBACK` unset or `"false"`.

### Step 4: Seed or Migrate Existing Local CMS Data
1. Before switching `.env` to Supabase mode, sign in to the local `/admin` panel and export a full backup from **Admin -> Backup** (`GET /api/admin/backup`) to save `site_settings`, `products`, `reviews`, `faqs`, and `coupons`.
2. Deploy or start the application with valid Supabase credentials and sign in via Supabase Auth (`/admin/login`).
3. Import the exported JSON via **Admin -> Backup** (`POST /api/admin/backup`) so products, site settings, theme presets, reviews, FAQs, and coupons populate Supabase through `sanitizeSnapshot()` and server-side validation.
4. **Uploaded pictures** are not part of the backup file. Pictures in `backend/data/uploads/` on your computer have to be uploaded again in **Admin -> Media**, and chosen again on the products that used them.

### Step 5: Put the shop on the server
For the small server at tawhidvps.site (Debian 12, 1 CPU, 512 MB memory, about 2.8 GB free disk; the host's own HTTPS proxy in front). The shop is built on your computer, because the server is too small for that. Never run `npm run build` there.

All commands run in PowerShell, in the project folder. The ones that contact the server ask for its password once each. Never write that password into a file or a chat.

1. **Connect the domain.** In the host's panel, "Domains and SSL": send `tawhidvps.site` to port `30230` and turn SSL on. `30230` is the first of the ports the host assigned (30230-30239).
2. **Make the settings file:**
   ```powershell
   node deploy/deploy.mjs init
   ```
   Fill in the empty lines of `deploy/production.env`: server address, admin email, the three Supabase values, the WhatsApp number, the two Turnstile keys. Leave the proxy lines as they are. Git ignores this file. `ADMIN_PASSWORD` is not needed: with Supabase, the admin password is the one in Supabase Auth.
3. **Build and upload:**
   ```powershell
   node deploy/deploy.mjs build
   ```
   ```powershell
   node deploy/deploy.mjs upload
   ```
   The build reads the shop's content from Supabase, so do steps 2 and 3 first. Step 4, your own products, works from the running shop afterwards. The first upload also installs Node.js on the server, checked against its official checksum. It does not start the shop yet.
4. **Find the host's proxy:**
   ```powershell
   node deploy/deploy.mjs check-proxy
   ```
   See "Why the proxy matters" below. The command writes the result into `deploy/production.env`, or says what to ask the host.
5. **Upload again.** This starts the shop and tests it from outside:
   ```powershell
   node deploy/deploy.mjs upload
   ```

**Later:** after a code change, `build` and `upload`. After a change in `production.env`, `upload` is enough, except for names that start with `NEXT_PUBLIC_`: those are part of the build. If a new version does not answer, the server goes back to the one before by itself. `node deploy/deploy.mjs check` repeats the outside test at any time.

**Why the proxy matters.** Login limits count wrong passwords per visitor address, and the shop only learns that address from the host's proxy (`X-Forwarded-For`).
- Port 30230 has to be open for the proxy, so strangers can also reach it as `http://<server address>:30230`. There they could invent a new address for every guess. So the shop cuts off every connection that does not come from `PROXY_ADDRESSES` (`deploy/server/guard.mjs`), and does not start while that is empty.
- `TRUSTED_PROXY_HOPS` says how many proxies add an address. Too high: visitors can invent addresses. Too low: all visitors share one limit. The same address goes to Supabase for its own limit (step 6, "IP address forwarding"), so a wrong number breaks both.
- `check-proxy` sends requests with an invented address over the domain and directly to the port, and reads what arrives at the server.
- If the host changes its proxy, the shop stops answering, and the log names the refused address. Run `check-proxy` and `upload` again.
- If `check-proxy` says that this host cannot do it: a free Cloudflare Tunnel connects without any open port. Then set `HOSTNAME=127.0.0.1`, `PROXY_ADDRESSES=127.0.0.1` and `CLIENT_IP_HEADER=cf-connecting-ip` in `production.env`.

**On the server** (`ssh -p 20123 root@<server address>`):

| Command | Shows |
| --- | --- |
| `systemctl status digital-home` | whether the shop runs, and its memory |
| `journalctl -u digital-home -n 50` | the last log lines; `[DigitalHome:config]` names missing settings |
| `df -h /` | free disk space |

The program is in `/opt/digital-home` (this version and the one before), its settings are in `/etc/digital-home.env` (only root can read them). The shop runs as the user `digitalhome`, restarts by itself after a crash or reboot, and is restarted when it needs more than 320 MB, so it cannot freeze the server.

**How much this server can take:** measured on one CPU core, the shop needs about 190 MB with 5 pages loading at the same moment and about 300 MB with 20. That is the limit of a 512 MB server. It is fine for testing and the first customers. Before you advertise the shop, move to at least 1 GB of memory and raise `--max-old-space-size` and `MemoryMax` in `deploy/server/digital-home.service`.

**Test once:** upload a picture of 3 to 4 MB in **Admin -> Media**. If it fails with "413", the host's proxy allows only smaller uploads; ask the host to raise that to 5 MB.

### Step 6: Login settings in Supabase
The code cannot set these. Do them before the first customer signs up.

| Where in the Supabase dashboard | Setting | Why |
| --- | --- | --- |
| Authentication -> Emails -> SMTP Settings | Your own email service (custom SMTP) | **Without it customers get no emails.** Supabase's built-in service only writes to members of your Supabase team, 2 emails per hour. |
| Authentication -> URL Configuration | Site URL: `https://tawhidvps.site` | Links in emails lead to your shop. |
| Authentication -> URL Configuration | Redirect URLs: exactly `https://tawhidvps.site/auth/callback`, without `*` | A wildcard could send login links to other pages. |
| Authentication -> Providers -> Email | "Confirm email": on | Otherwise people can register with somebody else's address, and sign-up shows which emails have an account. |
| Authentication -> Providers -> Email | Email OTP expiration: `1800` seconds or less (at least `900`) | A reset link in an old email should not work for long. |
| Authentication -> Rate Limits | "Enable IP address forwarding": on | Supabase allows a limited number of logins per address. All of them come from the shop's server, so without this one attacker could block the login for everybody. Works only with an `sb_secret_...` key. |
| Authentication -> Rate Limits | Emails per hour: start with 30, raise it when the shop grows | When it is used up, new customers cannot sign up for a while. |
| Authentication -> Attack Protection | CAPTCHA protection: **off** | The shop checks Turnstile itself. A check can be used only once, so with both on every login would fail. |

**In Cloudflare** (Turnstile -> Add widget): host name `tawhidvps.site`, widget mode "Managed". The site key goes into `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, the secret key into `TURNSTILE_SECRET_KEY`. Then `build` and `upload`.

**The login log.** Table Editor -> `auth_events` shows failed, blocked and successful admin logins, failed and blocked customer logins, password changes and reset requests: time, address and a shortened email, counted per hour, for 30 days. The same lines are in the server's log for as long as its 100 MB last. Many `LOGIN_BLOCKED` rows mean somebody is guessing passwords.

**Test it once after going live:** sign up with a private email address, open the link in the email, sign out, use "Forgot password?", and look at `auth_events`. The address there must be your own, not one of the host's.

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
   - `orders`: `"Customer read own orders"` (`SELECT`, `authenticated`), `"Admin all orders"` (`ALL`, `authenticated`, `app_metadata.role = 'admin'`). No public `INSERT` policy.
   - `rate_limits`: no policies at all.
   - `auth_events`: only `"Admin read auth_events"` (`SELECT`).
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
| `DB-INT-04` | Signed-in customer's checkout via `POST /api/orders` | `service_role` (server) | `201 Created`; order saved with `status = 'pending'`, `n8n_webhook_dispatched = false` |
| `DB-INT-05` | Any direct `orders` insert with the public key | `anon` & `authenticated` | Rejected (`403` / `42501`) |
| `DB-INT-06` | Coupon verification during `POST /api/orders` (`findActiveCouponByCode`) | `service_role` | Valid active coupon applies exact server-calculated BDT discount without exposing coupons publicly |
| `DB-INT-07` | Admin full `site_settings` save + clearing optional `logo_url`/`favicon_url` | Admin JWT (`app_metadata.role = 'admin'`) | `200 OK`; all 34 columns round-trip; cleared `logo_url` becomes `NULL` and stays cleared on reload |
| `DB-INT-08` | Admin CRUD for `products`, `orders` (`PATCH` + bulk), `reviews`, `faqs`, `coupons` | Admin JWT | Create, read, update (`trg_*_updated_at` advances `updated_at`), delete, and duplicate slug/code `409` error handling verified |
| `DB-INT-09` | Production fail-closed startup/persistence (`NODE_ENV=production` without valid Supabase or explicit `ALLOW_LOCAL_ADMIN_FALLBACK=true`) | Server runtime | Throws startup/DAL error; never silently falls back to `backend/data/cms-store.json` |
