# Digital Home

Bangladesh digital subscription storefront with BDT (`৳`) pricing, **Bright Apple Glossy Glass** UI, dynamic **Shared Profile vs. Private / Personal Account** plan details, and a built-in WordPress-style **Admin CMS** (`/admin`).

> Note: Checkout links/order recording do **not** process online payment gateways; plans are verified manually via bKash/Nagad or WhatsApp support.

---

## Tech Stack

- **Framework:** Next.js `16.4.6` (App Router, Turbopack, `cacheComponents`, `partialPrefetching`)
- **UI & Motion:** React `19.3.0`, TypeScript `5`, Tailwind CSS `4.3.3`, Framer Motion `14.14.0`, Lucide React
- **Data & Auth:** Dual-mode CMS engine (`Supabase` PostgREST + RLS **or** atomic local JSON fallback in `backend/data/cms-store.json`), HMAC-SHA256 `dh_admin_session` cookies, `scrypt` local password hashing, optional RFC 6238 TOTP 2FA.

---

## Project Structure

- `src/app/` — Storefront pages (`/`, `/products`, `/products/[slug]`, `/why-us`, `/reviews`), Admin Portal (`/admin/*`), and API routes (`/api/admin/*`, `/api/orders`, `/api/uploads/[filename]`).
- `src/components/` — Storefront sections, Liquid Glass components, and Admin CMS builders (Products, Media Library, Pages, Appearance & Theme Studio, Content, Orders, Coupons, Users & Security, Tools & Backup).
- `src/lib/` — Caching/session bridge (`cms.ts`), theme registry & CSS variable generator (`themes.ts`), and Liquid Glass helpers.
- `backend/lib/` — Auth & session verification, CSRF origin checks, SSRF & upload magic-byte validators, canonical URL/host guard (`url-canonical.ts`), parameterized Supabase query builder, rate limiter, redacted logger, and webhook signature verification.
- `backend/supabase/schema.sql` — Canonical PostgreSQL schema, atomic RPCs, and Row-Level Security policies for all 7 tables (`site_settings`, `products`, `orders`, `reviews`, `faqs`, `coupons`, `media`), paired with additive migrations in `supabase/migrations/`.
- `public/brands/` & `public/products/` — Official brand SVGs and 16:10 showcase PNG banners.

---

## Getting Started

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env.local` and set strong local/development values (`SESSION_SECRET`, `ADMIN_PASSWORD`, plus Supabase keys if connecting to Supabase):
   ```bash
   cp .env.example .env.local
   ```
   Without Supabase keys, the app automatically uses `backend/data/cms-store.json` locally. See [`backend/README.md`](backend/README.md) for Supabase RLS and `app_metadata.role = 'admin'` setup instructions.

3. **Run development server:**
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) for the storefront and [http://localhost:3000/admin](http://localhost:3000/admin) for the Admin CMS.

---

## Verification Commands

- **Typecheck:** `npx tsc --noEmit`
- **Lint:** `npm run lint`
- **Production Build:** `npm run build`
- **Production Start:** `npm run start`
- **Dependency Audit:** `npm audit`
