# Security Summary

This walkthrough documents the 6-phase OWASP ASVS 5.0.0 Level 2/3 & 2026 Technical SEO hardening and verification of **Digital Home** (`Next.js 16.4.6` + `React 19.3.0` + `TypeScript` + `Tailwind CSS v4` + `Supabase / Local CMS`).

## Vulnerabilities & Architectural Gaps Addressed

1. **CVE-2025-29927 & Middleware/Proxy Bypass Defense (`src/proxy.ts`)**:
   - **Root Cause**: External requests carrying spoofed `x-middleware-subrequest` headers can attempt to short-circuit middleware execution in unpatched setups.
   - **Fix**: Verified patched `next@16.4.6` (`>= 16.4.5`), `sharp@0.35.6` (`>= 0.35.5`), and `node@22.23.5` (`>= 22.23.4`), pinned `.nvmrc` to `22.23.5`, added `.github/workflows/security-ci.yml` (`gitleaks`, `semgrep`, `CodeQL`, `npm audit --omit=dev`), and added an immediate `403 Forbidden` gate in `src/proxy.ts` rejecting any incoming `x-middleware-subrequest` header. Also fixed `proxy()` to properly `await verifyAdminSession(token)`.

2. **CSP Level 3 Per-Request Nonces, `'strict-dynamic'`, and SEO-Safe Headers (`src/lib/csp.ts`, `src/proxy.ts`, `next.config.ts`)**:
   - **Root Cause**: Static `Content-Security-Policy` headers previously allowed `'unsafe-inline'` in `script-src`, and `Cross-Origin-Resource-Policy: same-origin` on `/(.*)` blocked third-party social preview scrapers (WhatsApp, Facebook, X/Twitter, Discord) from loading public OpenGraph/brand images.
   - **Fix**: Implemented per-request cryptographic base64 nonces (`Buffer.from(crypto.randomUUID()).toString('base64')`) in `src/proxy.ts` with `script-src 'self' 'nonce-${nonce}' 'strict-dynamic' 'sha256-...'` (zero `'unsafe-inline'`, and zero `'unsafe-eval'` in production), exact SHA-256 hashes for deterministic anti-FOUC theme initialization scripts, `Strict-Transport-Security: max-age=63072000; includeSubDomains; preload`, `Cross-Origin-Opener-Policy: same-origin-allow-popups`, `Cross-Origin-Resource-Policy: same-origin` on private `/api/*` routes, and `Cross-Origin-Resource-Policy: cross-origin` on public brand/product/upload/OG image assets. Configured `config.matcher` to exclude `/robots.txt`, `/sitemap.xml`, `/manifest.webmanifest`, `/opengraph-image`, `/twitter-image`, static image assets, and prefetch requests.

3. **Server-Only DAL, `__Host-` Session Cookies, SHA-256 Token Revocation & TOTP Replay Prevention (`src/lib/dal/index.ts`, `backend/lib/auth.ts`, `backend/lib/customer-auth.ts`, `backend/lib/totp.ts`)**:
   - **Root Cause**: Session cookies lacked `__Host-` prefix binding and server-side token hash revocation on logout; TOTP verification lacked single-use time-step replay prevention within the 30-second window and scrypt-hashed recovery codes.
   - **Fix**: Created `src/lib/dal/index.ts` guarded by `import 'server-only'` and React tainting (`experimental: { taint: true }`) with narrow DTO projection functions (`projectCustomerOrderDto` stripping `admin_note`). Added `__Host-dh_admin_session` (`Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/`, no `Domain`) and `__Host-dh_customer_session` (`Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/`), SHA-256 session token hash revocation (`revokeAdminSessionToken`), CSPRNG Base32 secret generation (`generateTotpSecret`), per-user time-step replay tracking (`verifyTotpCodeWithReplayGuard`), and scrypt-hashed single-use recovery codes (`generateMfaRecoveryCodes`, `verifyAndConsumeRecoveryCode`).

4. **SSRF, `net.BlockList` & Connect-Time DNS Rebinding Guard (`backend/lib/ssrf.ts`)**:
   - **Root Cause**: Static URL string checks do not prevent DNS rebinding TOCTOU attacks, multi-record DNS responses mixing public and private IPs, or cross-origin redirect header leakage.
   - **Fix**: Implemented `createNonGlobalIpBlockList()` using Node's `net.BlockList` covering all non-globally-routable IPv4/IPv6 subnets (`0.0.0.0/8`, `10.0.0.0/8`, `100.64.0.0/10` CGNAT, `127.0.0.0/8`, `169.254.0.0/16` Cloud IMDS, `172.16.0.0/12`, `192.168.0.0/16`, `224.0.0.0/4`, `240.0.0.0/4`, `::1`, `::`, `fc00::/7`, `fe80::/10`, `ff00::/8`, plus IPv4-mapped IPv6 `::ffff:0:0/96` and decimal/hex/octal IP encodings). Built `safeFetch()` resolving all DNS A/AAAA records (`{ all: true }`), rejecting if ANY record hits the blocklist, re-verifying DNS at connect time, enforcing `redirect: 'manual'` (max 3 hops) with hop re-validation, stripping `Authorization`/`Cookie`/`Proxy-Authorization` on cross-host redirects, and enforcing strict timeout and response byte limits.

5. **Database Fortress, 3-Layer Append-Only Audit Log, CGNAT Rate Limiting & Claim-First Payment Idempotency (`supabase/migrations/20261208000002_security_fortress.sql`, `backend/lib/audit-log.ts`, `backend/lib/rate-limit.ts`, `backend/lib/turnstile.ts`, `backend/lib/idempotency.ts`, `src/app/api/orders/route.ts`)**:
   - **Root Cause**: High-risk tables needed immutable audit logging, automatic RLS enforcement on DDL `CREATE TABLE`, CGNAT-safe per-user rate-limit buckets, and atomic claim-first payment idempotency + normalized duplicate TrxID rejection.
   - **Fix**: Added PostgreSQL DDL Event Trigger `ensure_rls_on_ddl`, `public.audit_events` with 3 append-only layers (`BEFORE UPDATE OR DELETE FOR EACH ROW` trigger, `BEFORE TRUNCATE FOR EACH STATEMENT` trigger, `REVOKE UPDATE, DELETE, TRUNCATE`) + SHA-256 hash chain (`AppendOnlyAuditLog`), `public.idempotency_keys` + `claimOrAwaitIdempotencyKey()`, unique normalized `(payment_method, upper(btrim(transaction_id)))` index and repository enforcement, CGNAT-safe composite per-user rate limiting (`consumeUserRateLimit`) with explicit fail-open/fail-closed resilience and structured warning logs, and Cloudflare Turnstile single-use token verification (`verifyTurnstileToken`).

6. **2026 Technical SEO, Core Web Vitals & XSS-Safe JSON-LD (`next.config.ts`, `src/app/sitemap.ts`, `src/app/robots.ts`, `src/lib/seo-jsonld.ts`, `src/components/seo/JsonLd.tsx`)**:
   - **Fix**: Configured `htmlLimitedBots: /.*/` in `next.config.ts` so all search and social crawlers receive blocking `<head>` metadata in initial HTML; created cached `src/app/sitemap.ts` (`'use cache'` + `cacheLife('hours')`) and `src/app/robots.ts`; added `noindex, nofollow` metadata on `/admin/*`, `/checkout`, `/account`, `/auth/callback`; and created `JsonLd` escaping `<` as `\u003c` and emitting 2026 Schema.org graphs (`WebSite` without retired `SearchAction`, `OnlineStore`, `FAQPage`, `BreadcrumbList`, and `Product` with `BDT` `Offer`, `MerchantReturnPolicy`, and `AggregateRating`).

---

## PoC Verification

All security and Technical SEO invariants were verified via automated self-pentest suites (`backend/lib/phase6-pentest.test.ts` and `backend/lib/store/contract.test.ts`):

- **Command**:
  ```bash
  node --import ./tests/register-loader.mjs --experimental-strip-types --test backend/lib/store/contract.test.ts backend/lib/phase6-pentest.test.ts
  ```
- **Results (`16/16` passed, `0` failed)**:
  - **Phase 6.2 (Database Fortress & Audit Log)**: Verified DDL auto-RLS trigger, 3-layer append-only SQL triggers/grants, SHA-256 hash chain integrity, and confirmed `auditLog.update()`, `auditLog.delete()`, and `auditLog.truncate()` throw `AuditLogImmutableError` (`AUDIT_LOG_IMMUTABLE`).
  - **Phase 6.3 (SSRF & DNS Rebinding)**: Verified `safeFetch()` blocks `127.0.0.1`, `localhost`, `2130706433`, `0x7f000001`, `0177.0.0.1`, `[::1]`, `[::ffff:7f00:1]`, `169.254.169.254`, `100.64.0.1`, `file:///etc/passwd`, open redirects to `127.0.0.1`, multi-record DNS responses containing a private IP, and connect-time DNS rebinding TOCTOU flips, while stripping `Authorization` and `Cookie` headers on cross-host redirects.
  - **Phase 6.4 (CGNAT Rate Limiting, TOTP/Turnstile Replay & Payment Idempotency)**: Verified two users sharing CGNAT IP `100.64.88.14` receive isolated rate-limit budgets; store failure logs structured warning and honors fail-open/fail-closed modes; TOTP and Turnstile tokens block single-use replay; 5 concurrent duplicate checkout requests with the same `Idempotency-Key` execute order creation strictly once (`executionCount === 1`); and duplicate case-insensitive bKash/Nagad `transaction_id` submissions are rejected with `409 Conflict`.
  - **Phase 6.5 (CSP3 Nonce, `__Host-` Sessions & Technical SEO)**: Verified `x-middleware-subrequest` spoofing returns `403`, per-request CSP nonces are unique with zero `'unsafe-inline'` in `script-src`, `__Host-dh_admin_session` tokens are immediately invalidated upon SHA-256 hash revocation, and JSON-LD escapes `</script>` payloads as `\u003c/script>`.
