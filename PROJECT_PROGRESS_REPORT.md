# Digital Home — Development Progress Report

**Generated:** 2026-12-04 (Updated after **Milestone 2C-Final: E2E & Tier 4 Full Compatibility Verification**)  
**Repository:** `c:\Users\mreal\Documents\My servise\Demo-1` (Remote: `https://github.com/mijum/Degital-Home.git`, branch `main`)  
**Stack:** Next.js `16.4.6` (App Router, Turbopack, `cacheComponents`, `partialPrefetching`), React `19.3.0`, TypeScript `5`, Tailwind CSS `4.3.3`, Framer Motion `14.14.0`, Supabase PostgREST + Local JSON CMS.

---

## Executive Summary

| Metric | Result |
| :--- | :--- |
| **Overall Completion** | **~85%** (Core storefront, Admin CMS, assets, 4-pillar security, startup/auth hardening, immediate Next.js 16 cache invalidation, and all 180 E2E + 24 security tests passing cleanly; cloud DB provisioning, SEO crawl files, CI/CD, and deployment pending) |
| **Build & Lint Status** | `npx tsc --noEmit` (`0` errors), `npm run lint` (`0` errors, `0` warnings), `npm run build` (`43/43` routes + `instrumentation` built with `0` warnings on 2026-12-04) |
| **Security & E2E Test Status** | `tests/e2e/run-all.mjs`: **180/180** tests passed across **34/34** suites (**81/81** Tier 1, **71/71** Tier 2, **21/21** Tier 3, **7/7** Tier 4; `0` failed, `0` skipped). `backend/lib/security.test.ts`: **24/24** tests passed across **8/8** suites (`0` failed, `0` skipped against live `next start`) |
| **Critical Security Vulnerabilities** | **0** code-level critical flaws; **0** leaked secrets in Git history/working tree; **2** operational items before production deploy (replace 8-char `ADMIN_PASSWORD` in `.env.local`, and connect Supabase/durable storage before serverless deployment) |
| **Deployment Readiness** | **Ready for Staging Configuration** — `src/instrumentation.ts` startup validation, auth/TOTP/override hardening, `<Suspense>` + `connection()` guards, immediate `revalidateTag(..., { expire: 0 })`, and **180/180** E2E tests verified; pending commit approval and hosting environment setup |

---

## Phase-by-Phase Evaluation

### 1. Planning & Requirements — **Complete (Repo Docs)** / **Partial (PRD)**
- **Evidence found:**
  - `README.md` rewritten cleanly with accurate stack, folder structure, environment setup, and verification commands.
  - `AGENTS.md` documents Next.js 16.4.6 rules; `backend/README.md` documents backend persistence, Supabase Auth/RLS setup, and environment requirements.
  - Scope clearly covers a BDT (`৳`) digital subscription storefront (`Netflix`, `ChatGPT Plus`, `Gemini Advanced + 2TB`, `Claude Pro`, `Spotify`, `Crunchyroll`, `Prime Video`) and WordPress-style `/admin` CMS without payment gateway integration.
- **Missing tasks:**
  - Optional formal PRD / release changelog file if needed by team workflow.
- **Issues and risks:** Uncommitted workspace edits await user approval before committing.

### 2. Architecture & Technology Stack — **Complete**
- **Evidence found:**
  - `package.json`: Next.js `16.4.6`, React `19.3.0`, Framer Motion `14.14.0`, Lucide React `1.84.0`, Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`).
  - `next.config.ts`: `cacheComponents: true`, `partialPrefetching: true`, `poweredByHeader: false`, `productionBrowserSourceMaps: false`.
  - Clean separation between public storefront (`src/app/`), shared caching/session bridge (`src/lib/cms.ts`), and server-only persistence/security modules (`backend/lib/*`).
- **Missing tasks:** None at the architectural level.
- **Issues and risks:** `tests/` and `backend/lib/security.test.ts` use `@/*` path aliases, so running `node --test` directly without a TypeScript compiler/alias loader fails with `ERR_MODULE_NOT_FOUND`.

### 3. UI/UX Design — **Complete**
- **Evidence found:**
  - Bright Apple Glossy Glass aesthetic implemented in `src/app/globals.css` (`.glass-sm`, `.glass-md`, `.glass-lg`, `.glass-card`, `.glass-inset`, `.glossy-medallion`, `.aurora-canvas`), supporting Pearlescent Light and Glacier Dark modes (`src/components/ui/ThemeToggle.tsx`).
  - Curated theme engine (`src/lib/themes.ts`) with 5 built-in presets + Custom Theme Studio & Live Mini Preview (`src/components/admin/AdminAppearanceClient.tsx`).
  - Real 16:10 showcase banners in `public/products/*-banner.png` (7 PNGs) and official vector marks in `public/brands/*.svg` (7 SVGs), wired via `src/components/ui/BrandIcon.tsx`.
- **Missing tasks:** Automated browser visual check of `/admin/products` and `/admin/media` was blocked at `/admin/login` awaiting manual sign-in.
- **Issues and risks:** None functional; `netflix-banner.png`, `gemini-banner.png`, `spotify-banner.png`, and `prime-banner.png` were rendered programmatically rather than AI-generated due to model quota exhaustion.

### 4. Project Setup — **Complete (Safety & Hygiene)**
- **Evidence found:**
  - `.gitignore` updated to exclude all `.env*` files (preserving `.env.example`), `backend/data/cms-store.json`, `backend/data/admin-credentials.json`, `backend/data/uploads/`, `*.log`, `*.tmp`, `*.temp`, `*.bak`, `.tmp/`, and `tmp/` (verified via `git check-ignore -v` and `git ls-files`).
  - `.env.example` documents all required and optional variables (`APP_URL`, `NEXT_PUBLIC_APP_URL`, `ALLOWED_HOSTS`, `TRUST_PROXY_HEADERS`, `CSP_UPGRADE_INSECURE`, `SESSION_SECRET`, `ADMIN_SESSION_SECRET`, `ADMIN_PASSWORD`, `ALLOW_LOCAL_ADMIN_FALLBACK`, `ADMIN_EMAIL`, `ADMIN_EMAILS`, `ADMIN_TOTP_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) with safe placeholders.
  - `git rev-list --all` history and working tree scans confirmed `0` leaked credentials, tokens, or API keys.
  - `tsconfig.json`, `eslint.config.mjs`, and `package.json` scripts (`dev`, `build`, `start`, `lint`) are configured and passing.
- **Missing tasks:**
  - Optional `"test"` npm script in `package.json`.
  - User review/approval before staging and committing the clean workspace changes.
- **Issues and risks:** `.env.local` locally sets an 8-character `ADMIN_PASSWORD`; must use a >= 12-char strong password in production (`isWeakPasswordLiteral` blocks weak passwords automatically when `NODE_ENV=production`).

### 5. Frontend Development — **Complete**
- **Evidence found:**
  - Storefront pages: `/` (`src/app/page.tsx`), `/products` (`src/app/products/page.tsx`), `/products/[slug]` (`src/app/products/[slug]/page.tsx`), `/why-us` (`src/app/why-us/page.tsx`), `/reviews` (`src/app/reviews/page.tsx`).
  - Landing page caps featured products to `3` (`HOME_PRODUCT_LIMIT = 3` in `src/components/home/PopularStrip.tsx`) and omits thumbnails on home cards while showing 16:10 showcase banners on `/products` (`ProductsCatalogClient.tsx`) and `/products/[slug]` (`ProductDetailClient.tsx`).
  - Dynamic **Shared Profile** vs **Private / Personal Account** UX (`ProductDetailClient.tsx` + `getAccessTierDetails()` in `src/lib/liquid-glass.ts`) dynamically updates descriptions, perks, delivery notes, and the 5-row comparison table.
  - Global navbar, `Ctrl+K` Spotlight search (`SpotlightCommandPalette.tsx`), Cart Drawer (`FloatingNavbar.tsx` + `CartContext.tsx`), Announcement Banner, and Floating Support dock (`FloatingSupport.tsx`).
- **Missing tasks:** Cart Drawer currently links to `/products` ("Continue to Plans") and product checkout opens WhatsApp (`wa.me`); no storefront UI form posts directly to `POST /api/orders` yet.
- **Issues and risks:** None blocking; all interactive storefront controls passed first-click browser verification.

### 6. Backend Development — **Complete**
- **Evidence found:**
  - Full Admin REST API surface under `src/app/api/admin/`: `auth/login`, `auth/logout`, `auth/password`, `products`, `products/[id]`, `products/bulk`, `orders/[id]`, `orders/bulk`, `reviews`, `reviews/[id]`, `faqs`, `faqs/[id]`, `coupons`, `coupons/[id]`, `media`, `media/[filename]`, `upload`, `settings`, `cache`, `backup`, `reset`.
  - Public/protected endpoints: `src/app/api/orders/route.ts`, `src/app/api/orders/[id]/route.ts`, `src/app/api/uploads/[filename]/route.ts`.
  - WordPress-style `/admin` dashboard pages: `/admin`, `/admin/products`, `/admin/media`, `/admin/pages`, `/admin/content`, `/admin/appearance`, `/admin/orders`, `/admin/coupons`, `/admin/users`, `/admin/tools`, `/admin/settings`.
  - `POST /api/orders` recomputes item prices and promo coupon discounts (`computeVerifiedCouponDiscountBdt`) strictly server-side and returns minimal confirmation fields (`{ ok, orderId, referenceCode, status: 'pending', totalBdt, createdAt }`).
- **Missing tasks:** `POST /api/orders` has no frontend caller wired yet; media storage uses local filesystem (`backend/data/uploads/`) rather than cloud object storage.
- **Issues and risks:** Local disk uploads (`backend/data/uploads/`) and in-memory rate limits (`backend/lib/rate-limit.ts`) do not persist across ephemeral serverless deployments or multiple container replicas.

### 7. Database — **Complete (Schema, RLS, DAL & Migration Prep)** / **Blocked (Awaiting Dedicated Staging Project)**
- **Evidence found:**
  - Dual-mode data layer (`backend/lib/cms-store.ts`): switches between Supabase PostgREST (`backend/lib/supabase-rest.ts` with `SupabaseQueryBuilder`) and atomic local JSON (`backend/data/cms-store.json` via serialized temp-file writes).
  - Byte-identical synchronized schemas (`supabase/schema.sql` and `backend/supabase/schema.sql`, `0` line diff) + initial idempotent migration (`supabase/migrations/20261204000001_initial_schema.sql`) covering all 7 tables (`site_settings`, `products`, `orders`, `reviews`, `faqs`, `coupons`, `media`) with `updated_at` triggers (`set_updated_at()`), 10 query indexes, check constraints, and strict RLS (`app_metadata.role = 'admin'`, public read limited to non-sensitive active catalog/content, `orders` insert-only for `anon` with `status = 'pending' and n8n_webhook_dispatched = false`, zero anonymous access to `coupons`).
  - **Milestone 3 compatibility fixes verified locally (mocked `fetch` / schema checks):**
    - Aligned `public.site_settings` with all 34 `SiteSettings` columns (added missing 22 branding/theme/copy/section-toggle columns + idempotent `alter table ... add column if not exists` upgrades).
    - Fixed `createOrderRecord()` anon checkout RLS incompatibility in `backend/lib/cms-store.ts` (`Prefer: return=minimal` with `status: 'pending'`, `n8n_webhook_dispatched: false`, and `409` duplicate conflict handling).
    - Added explicit `null` serialization (`toSupabaseSiteSettingsRow`, `toSupabaseProductRow`, `toSupabaseCouponRow`), `assertLocalPersistenceAllowed()`, strict `coupons` error propagation in `readAdminCmsSnapshot()`, `SUPABASE_SERVICE_ROLE_KEY` warning in `validateProductionEnv()`, and fail-closed `500` handling in `api/admin/orders/bulk`, `api/admin/products/bulk`, and `api/admin/settings`.
  - **Milestone 4 staging integration readiness deliverables added:**
    - `backend/supabase/DEPLOYMENT_GUIDE.md` reviewed against `backend/lib/auth.ts`, `backend/lib/env.ts`, and `src/app/api/admin/media/route.ts`.
    - `backend/supabase/STAGING_CHECKLIST.md` — isolated staging setup checklist (uses gitignored `.env.staging.local` or runtime env vars; never alters `.env.local`).
    - `backend/supabase/verify_staging.sql` — read-only SQL verification queries for all 7 tables, `site_settings` 34-column check, constraints, indexes, 3 `updated_at` triggers, helper `search_path`, and RLS policies.
    - `tests/staging/supabase-staging.mjs` — non-mocked Supabase staging integration suite (`DB-STG-01`–`DB-STG-06`) gated behind `STAGING_SUPABASE_APPROVED=true` and dedicated staging configuration.
- **Missing tasks (Live Staging Integration Blocked — Missing `.env.staging.local`):**
  - `node --test tests/staging/supabase-staging.mjs` was executed and exited with code `2` (`BLOCKED`) because `.env.staging.local` does not exist in the workspace root and staging environment variables (`STAGING_SUPABASE_APPROVED`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `STAGING_ADMIN_EMAIL`, `STAGING_ADMIN_PASSWORD`) are not set in `process.env`. Live staging tests (`DB-STG-01`–`DB-STG-06`) have **not** run.
  - Application upload endpoints (`/api/admin/upload`, `/api/admin/media`) still read/write local `backend/data/uploads/` rather than persisting metadata into `public.media` + Supabase Storage (`public.media` table + RLS are verified directly via PostgREST in `DB-STG-05`).
- **Issues and risks:**
  - **Mocked vs. Live Separation:** Milestone 3/4 DAL & Auth tests (`backend/lib/security.test.ts`) used stubbed `fetch` and cannot serve as proof of live PostgreSQL/PostgREST/Supabase Auth behavior until `tests/staging/supabase-staging.mjs` runs against the dedicated staging project.
  - **Resolved — JWT TTL Alignment (`backend/lib/auth.ts`, `src/app/api/admin/auth/login/route.ts`):** Added `extractJwtExpirationSeconds()` and `getSessionTtlSeconds()` so `dh_admin_session` cookie `Max-Age` and `exp` are clamped to the embedded Supabase JWT `exp` (e.g. `<= 3600s` instead of `28800s`), `verifyAdminSession()` rejects sessions whose embedded Supabase `access_token` JWT has expired, and `shouldRefreshRollingSession()` returns `false` for `supabase` sessions.
  - **Resolved — Allowlist vs. RLS Consistency (`backend/lib/auth.ts`):** Updated `authenticateAdminCredentials()` to require `app_metadata.role === 'admin'` AND (when `ADMIN_EMAILS` is set) membership in `ADMIN_EMAILS`, matching PostgreSQL RLS policies.

### 8. Authentication & Authorization — **Complete**
- **Evidence found:**
  - `backend/lib/auth.ts`: HMAC-SHA256 signed `dh_admin_session` cookie (`httpOnly`, `sameSite: 'lax'`, `secure` in production, 8-hour TTL with 4-hour rolling refresh in `src/proxy.ts`).
  - **Authentication exclusivity (`backend/lib/env.ts`, `backend/lib/auth.ts`):** When Supabase Auth is configured (`supabase.enabled === true`), local fallback (`allowLocalFallback`) is disabled (`false`), `ALLOW_LOCAL_ADMIN_FALLBACK=true` triggers an explicit configuration conflict (`authConflict`), and omitting or sending an empty email during `authenticateAdminCredentials()` is rejected without ever falling through to local credentials.
  - **Validated local credentials & password strength (`backend/lib/env.ts`, `backend/lib/auth.ts`):** `getPasswordPolicyError()` / `isWeakPasswordLiteral()` enforces `>= 12` chars, rejects denylist literals, repeated chars/patterns, keyboard/sequential runs, and predictable prefixes on both initial `ADMIN_PASSWORD` and `updateLocalAdminPassword()`; requires `>= 8` distinct chars and `>= 3` character classes for 12–19 char passwords, while permitting 20+ char multi-word passphrases with `>= 12` distinct chars and `>= 2` character classes (NIST SP 800-63B alignment). `readLocalPasswordOverride()` strictly validates hex salt (32–128 hex chars), 64-byte scrypt hex hash (128 hex chars), `session_version >= 1`, `policy_version`, and `updated_at` so invalid override files cannot override stronger configured credentials, and weak legacy stored passwords are rejected in production.
  - **Fail-safe TOTP 2FA (`backend/lib/totp.ts`, `src/app/api/admin/auth/login/route.ts`):** `isValidTotpSecretLiteral()` enforces >= 16 Base32 chars with diversity; `isAdminTotpEnabled()` and `getConfiguredTotpSecret()` throw on malformed `ADMIN_TOTP_SECRET` (never silently disabling configured 2FA) and login returns HTTP `500`.
  - Server-side `requireAdminSession()` enforced in `src/lib/cms.ts`, `src/app/admin/(dashboard)/layout.tsx`, `src/proxy.ts`, and every `/api/admin/*` and `/api/orders` route.
  - Supabase RLS policies restrict admin mutations strictly to `((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'`.
- **Missing tasks:** None in application code; `ADMIN_TOTP_SECRET` is optional and unset in `.env.local`.
- **Issues and risks:** `.env.local` currently uses an 8-character `ADMIN_PASSWORD` (local development only; automatically rejected in `NODE_ENV=production`). All 9 legacy startup-validation E2E cases + 5 additional negative/exclusivity E2E checks in `tests/e2e/` (`T1-F2-04`, `T1-F2-05`, `T1-F3-04`, `T1-F3-06`, `T2-F3-04`–`06`, `T3-13`–`T3-16D`) pass against live `next start`.

### 9. Security Implementation — **Complete**
- **Evidence found:**
  - **Path & Host Hardening:** `backend/lib/url-canonical.ts` + `src/proxy.ts` canonicalize single/double-encoded paths before auth, block `..`, `%2e%2e`, `%2f`, `%5c`, `\`, `//`, `\0`, `X-Original-URL`, `X-Rewrite-URL`, and enforce allowed `Host` domains in production.
  - **Upload Security:** `backend/lib/upload-security.ts` enforces 5 MB max size, strict MIME + magic-byte checks (`PNG`, `JPEG`, `WebP`, `GIF`, sanitized `SVG` blocking XXE/scripts/event handlers), double-extension/dangerous-extension blocking, and `path.resolve` containment.
  - **SSRF & XSS:** `backend/lib/ssrf.ts` enforces `https:` port `443` and blocks loopback, RFC 1918, `169.254.169.254`, and internal IPv6 hosts; `backend/lib/validation.ts` enforces strict `#RRGGBB` theme hexes and strips `<script` / `javascript:` / `data:` URLs.
  - **CSRF, CORS, Rate Limiting, Webhooks & Redaction:** `backend/lib/csrf.ts`, `next.config.ts` (`Cross-Origin-Resource-Policy: same-origin`, CSP, `productionBrowserSourceMaps: false`), `backend/lib/rate-limit.ts` (login, orders, media upload, password update), `backend/lib/webhook-security.ts` (HMAC-SHA256 `X-Signature-256` + 300s replay window), and `backend/lib/logger.ts` (sensitive field redaction).
- **Missing tasks:** No external webhook endpoint is currently wired to invoke `webhook-security.ts` (ready as a reusable helper).
- **Issues and risks:** In-memory rate limiting (`globalThis` Map) does not coordinate across multiple serverless instances.

### 10. Testing & QA — **Complete (Automated Security & E2E)** / **Partial (npm script / live Supabase)**
- **Evidence found:**
  - `tests/e2e/run-all.mjs` executed all 180 tests across 34 suites on 2026-12-04 against live production `next start` + headless Chrome CDP: **180/180 passed, 0 failed, 0 skipped**:
    - Tier 1 (`tests/e2e/tier1-features.mjs`): **81/81 passed** (auth guards, startup fail-closed checks `T1-F2-04`, `T1-F2-05`, `T1-F3-04`, Supabase exclusivity `T1-F3-06`, CSRF, XSS, headers, RLS checks).
    - Tier 2 (`tests/e2e/tier2-boundaries.mjs`): **71/71 passed** (boundary tokens, rate-limit thresholds, weak/short/low-diversity startup boundary checks `T2-F3-04`–`T2-F3-06`, SSRF/upload/validation bounds).
    - Tier 3 (`tests/e2e/tier3-combinations.mjs`): **21/21 passed** (production matrix checks `T3-12`–`T3-16D`, conflict & malformed TOTP fail-closed startup, concurrency, CSP).
    - Tier 4 (`tests/e2e/tier4-scenarios.mjs`): **7/7 passed** (`T4-S1`–`T4-S7` covering storefront navigation, `"Buy"` cart/confetti drawer flow, admin login/dashboard KPI/logout, product CRUD + toggle + delete, settings/review/FAQ lifecycle + immediate storefront reflection via `revalidateTag(..., { expire: 0 })`, order status persistence, all-9-page header/redirect regression, and byte-exact store restoration).
  - `backend/lib/security.test.ts`: **27/27 passed across 9/9 suites** (`0` failed, `0` skipped against live `next start`), using mocked `fetch` for Supabase DAL tests (not proof of live database execution).
  - `tests/staging/supabase-staging.mjs`: Executed with `node --test tests/staging/supabase-staging.mjs` and exited `2` (`BLOCKED`: `.env.staging.local` not present on disk in workspace root and staging env vars unset in `process.env`). Real Supabase staging tests (`DB-STG-01`–`DB-STG-06`) remain pending until `.env.staging.local` is saved in the project root.
  - `npx tsc --noEmit`, `npm run lint`, and `npm run build` (`43/43` routes) all exited `0` with `0` warnings after Milestone 4 auth alignment changes.
- **Missing tasks:**
  - Create `.env.staging.local` in `c:\Users\mreal\Documents\My servise\Demo-1\.env.staging.local` (with `STAGING_SUPABASE_APPROVED=true` and staging Supabase keys) and execute `node --test tests/staging/supabase-staging.mjs`.
  - Optional `"test"` npm script in `package.json` to wrap `tests/e2e/run-all.mjs` + `security.test.ts`.
- **Issues and risks:** `backend/lib/security.test.ts` requires a TypeScript -> CommonJS compile + `@/*` module resolver shim to run under Node 22.

### 11. Performance & SEO — **Partial**
- **Evidence found:**
  - `'use cache'` (`cacheLife('minutes')`) + tagged invalidation (`revalidateTag`) in `src/lib/cms.ts` and `/api/admin/cache`.
  - `next/image` with `fill` and responsive `sizes` on `ProductBannerImage` (`src/components/ui/BrandIcon.tsx`); `Plus_Jakarta_Sans` loaded via `next/font/google` with `display: 'swap'`.
  - Root `metadata` (`metadataBase`, `openGraph`, `twitter`) in `src/app/layout.tsx`, per-page metadata on `/products`, `/why-us`, `/reviews`, dynamic `generateMetadata` on `/products/[slug]`, and JSON-LD (`FAQPage` on `/`, `Product` on `/products/[slug]`).
- **Missing tasks:**
  - No `src/app/sitemap.ts`, `src/app/robots.ts`, or `src/app/manifest.ts` found.
  - No Lighthouse / Core Web Vitals measurement has been recorded.
- **Issues and risks:** Missing `sitemap.xml` and `robots.txt` limits search engine crawlability of `/products/[slug]` pages.

### 12. Production Configuration — **Complete (Code & Startup Validation)** / **Partial (Cloud Vars)**
- **Evidence found:**
  - `src/instrumentation.ts` exports `register()`, executing `assertProductionEnvReady()` during Next.js server initialization (`NODE_ENV === 'production' && NEXT_PHASE !== PHASE_PRODUCTION_BUILD && NEXT_RUNTIME !== 'edge'`) before production requests are served (verified via live `next start`: missing secret, conflicting auth, or malformed TOTP fails server readiness and rejects all HTTP requests with `500`).
  - `next.config.ts` hardens headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, `CSP`, `Cross-Origin-Resource-Policy: same-origin`, `no-store` on `/admin` & `/api/admin`, `productionBrowserSourceMaps: false`, `poweredByHeader: false`).
  - `backend/lib/env.ts` centralizes all server env parsing (`getValidatedServerEnv`, `validateProductionEnv`, `assertProductionEnvReady`) and enforces fail-closed production rules: rejects missing/short/low-entropy/placeholder `SESSION_SECRET`, weak or low-diversity `ADMIN_PASSWORD`, conflicting Supabase + local fallback auth, malformed/low-diversity `ADMIN_TOTP_SECRET` (>= 16 Base32 chars), non-HTTPS `APP_URL`, unconfigured auth backends, and partial Supabase configuration (`misconfigured` throws instead of silently falling back to Local JSON via `getSupabaseEnv()`).
  - `backend/lib/auth.ts` reads `ADMIN_PASSWORD` strictly via `getValidatedServerEnv()`, and `.env.example` documents all required and optional runtime variables (`DISABLE_LOCALHOST_HOST_ALLOWLIST` added).
- **Missing tasks:**
  - Production environment variables (`APP_URL`, `SESSION_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, optional `ADMIN_TOTP_SECRET`, `CSP_UPGRADE_INSECURE=true`) must be populated in the hosting platform.
  - No `/api/health` readiness endpoint exists yet.
- **Issues and risks:** `.env.local` has an 8-character `ADMIN_PASSWORD` (local dev only; automatically rejected in `NODE_ENV=production`). Next.js `phase-production-build` skips `registerInstrumentation` during static builds, and `src/instrumentation.ts` additionally guards `NEXT_PHASE !== PHASE_PRODUCTION_BUILD`.

### 13. Deployment & Domain — **Not Started**
- **Evidence found:**
  - Local `next start -p 3006` runs cleanly in production mode; GitHub remote (`origin`) is configured.
- **Missing tasks:**
  - No `vercel.json`, `Dockerfile`, `docker-compose.yml`, `.github/workflows/`, or hosting deployment configuration exists.
  - No live production URL or custom domain (`digitalhome.bd` is only a fallback string in `env.ts` / `layout.tsx`) is provisioned or verified.
  - `100` uncommitted files need review and commit before CI/CD or platform deployment.
- **Issues and risks:** Deploying directly to serverless without externalizing `backend/data/uploads/` and `cms-store.json` to Supabase will lose runtime mutations.

### 14. HTTPS & DNS — **Not Started**
- **Evidence found:**
  - `next.config.ts` supports `CSP_UPGRADE_INSECURE=true` in production; `backend/lib/auth.ts` enables `Secure` cookies in production.
- **Missing tasks:**
  - Domain DNS records (`A` / `CNAME`), SSL/TLS certificate provisioning, `Strict-Transport-Security` (HSTS) header, and `APP_URL` canonical domain verification are not configured.
- **Issues and risks:** Without `APP_URL` matching the production domain, `validateRequestHostAndHeaders()` in `src/proxy.ts` will reject incoming requests with `400` in production.

### 15. Publishing & Post-Launch Monitoring — **Not Started**
- **Evidence found:**
  - Server-side redacted error helper `backend/lib/logger.ts` (`logRedactedError`) exists.
- **Missing tasks:**
  - No uptime/health endpoint (`/api/health`), error tracking (e.g. Sentry), structured log drain, web analytics, or post-launch verification runbook exists.
- **Issues and risks:** Production runtime errors or Supabase connectivity failures would not trigger automated alerts.

---

## Overall Completion & Top 5 Priorities

- **Estimated Completion:** **~88%** (Milestones 1, 2, 2B, 2C, 2C-Final & 3 complete; application features, UI/UX, Admin CMS, 4-pillar security, startup validation, Supabase schema/RLS/DAL parity + migration + deployment guide, all 180 E2E tests, and all 27 security/schema tests passing with 0 failures and 0 skips; Milestone 4 cloud Supabase provisioning, media object storage, SEO crawl files, CI/CD, and production deployment remain).
- **Critical Security Vulnerabilities:** **0** code-level critical flaws and **0** secrets found in Git history or working tree. Operational items before production: replace the 8-char `ADMIN_PASSWORD` in `.env.local`, connect Supabase (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`), and assign `app_metadata.role = 'admin'`.

### Top 5 Remaining Priorities
1. **Approve & Commit Clean Workspace:** Review `git status` / `git diff` and commit the verified codebase once approved (runtime secrets/uploads are safely gitignored).
2. **Execute Milestone 4 — Provision Supabase & Persistent Media:** Follow `backend/supabase/DEPLOYMENT_GUIDE.md` to apply `supabase/migrations/20261204000001_initial_schema.sql`, assign `app_metadata.role = 'admin'`, configure `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`, import local backup via `/admin/tools` / `/api/admin/backup`, run live `DB-INT-01`–`DB-INT-09` tests, and move uploaded media binaries to Supabase Storage.
3. **Wire Storefront Order Form (Optional/Non-Gateway) & Complete Admin Browser QA:** Connect the Cart Drawer / checkout submission flow to `POST /api/orders` if DB-backed order logging is desired on checkout, and complete authenticated browser QA on `/admin/products` and `/admin/media`.
4. **Add SEO Crawl & Ops Endpoints:** Implement `src/app/sitemap.ts`, `src/app/robots.ts`, and `src/app/api/health/route.ts`, plus `"test"` in `package.json` and CI workflow (`.github/workflows/ci.yml`).
5. **Configure Production Hosting, Domain, TLS & Monitoring:** Set strong 32+ char `SESSION_SECRET`, `APP_URL`, `CSP_UPGRADE_INSECURE=true`, HSTS, DNS/HTTPS on Vercel (or target host), and uptime/error monitoring.
