import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  PROJECT_ROOT,
  getBaseUrl,
  getLocalEnvMap,
  getSecretValuesForLeakCheck,
  getTestAdminPassword,
  isServerProductionMode,
  isSpawnDisabled,
  parseEnvFile,
} from './lib/env.mjs';
import {
  createRunIpAllocator,
  decodeSessionToken,
  loginAsAdmin,
  request,
} from './lib/http.mjs';
import {
  isNextBuilt,
  spawnNextStart,
  spawnNextStartExpectValidationFailure,
} from './lib/prod-spawn.mjs';
import {
  captureStoreSnapshot,
  findLeftoverTempFiles,
  readStoreJsonSafe,
  restoreStoreSnapshot,
  withStoreSnapshot,
} from './lib/snapshot.mjs';

const BASE_URL = getBaseUrl();
const CAN_SPAWN_PROD = !isSpawnDisabled() && isNextBuilt();
// Own RFC 5737 range: tiers 2-4 use fixed 198.51.100.x addresses, which a locked-out IP here must not hit
const nextRunIp = createRunIpAllocator('192.0.2', 11);

let suiteSnapshot = null;
let adminSession = null;

before(async () => {
  suiteSnapshot = captureStoreSnapshot();
  const res = await loginAsAdmin(BASE_URL, { ip: nextRunIp() });
  if (res.response.status === 200 && res.cookieHeader) {
    adminSession = res;
  }
});

after(() => {
  restoreStoreSnapshot(suiteSnapshot);
});

function requireAuthCookie() {
  assert.ok(
    adminSession && adminSession.cookieHeader,
    `Admin login prerequisite failed (status=${adminSession?.response?.status ?? 'none'})`
  );
  return adminSession.cookieHeader;
}

describe('Tier 1 — F1: Shared requireAdminSession() & DAL Guard', () => {
  it('T1-F1-01: GET /api/admin/products returns 401 without session cookie', async () => {
    const res = await request(BASE_URL, '/api/admin/products');
    assert.equal(res.status, 401);
  });

  it('T1-F1-02: POST /api/admin/products returns 401 without session cookie', async () => {
    const res = await request(BASE_URL, '/api/admin/products', {
      method: 'POST',
      sameOrigin: true,
      body: { name: 'Unauth Plan', slug: 'unauth-plan' },
    });
    assert.equal(res.status, 401);
  });

  it('T1-F1-03: PATCH and DELETE /api/admin/products/[id] return 401 without session cookie', async () => {
    const patchRes = await request(BASE_URL, '/api/admin/products/prod_netflix', {
      method: 'PATCH',
      sameOrigin: true,
      body: { is_active: true },
    });
    const delRes = await request(BASE_URL, '/api/admin/products/prod_netflix', {
      method: 'DELETE',
      sameOrigin: true,
    });
    assert.equal(patchRes.status, 401);
    assert.equal(delRes.status, 401);
  });

  it('T1-F1-04: PATCH /api/admin/orders/[id] returns 401 without session cookie', async () => {
    const res = await request(BASE_URL, '/api/admin/orders/ord_1003', {
      method: 'PATCH',
      sameOrigin: true,
      body: { status: 'delivered' },
    });
    assert.equal(res.status, 401);
  });

  it('T1-F1-05: POST /api/admin/settings, faqs, reviews and DELETE faqs/reviews return 401 without cookie', async () => {
    const calls = await Promise.all([
      request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        sameOrigin: true,
        body: { hero_headline: 'Unauth' },
      }),
      request(BASE_URL, '/api/admin/faqs', {
        method: 'POST',
        sameOrigin: true,
        body: { question: 'Q', answer: 'A' },
      }),
      request(BASE_URL, '/api/admin/faqs/faq_1', {
        method: 'DELETE',
        sameOrigin: true,
      }),
      request(BASE_URL, '/api/admin/reviews', {
        method: 'POST',
        sameOrigin: true,
        body: { customer_name: 'X', comment: 'Y', rating: 5 },
      }),
      request(BASE_URL, '/api/admin/reviews/rev_1', {
        method: 'DELETE',
        sameOrigin: true,
      }),
    ]);
    for (const r of calls) {
      assert.equal(r.status, 401);
    }
  });

  it('T1-F1-06: Unauthenticated /admin pages redirect (307/302) to /admin/login', async () => {
    for (const route of ['/admin', '/admin/products', '/admin/orders', '/admin/content', '/admin/settings']) {
      const res = await request(BASE_URL, route, { redirect: 'manual' });
      assert.ok(res.status === 307 || res.status === 302, `Expected redirect for ${route}, got ${res.status}`);
      const loc = res.headers.get('location') || '';
      assert.ok(loc.includes('/admin/login'), `Expected redirect to /admin/login for ${route}, got ${loc}`);
    }
  });

  it('T1-F1-07: backend/lib/admin-session.ts defines requireAdminSession, src/lib/cms.ts re-exports it and guards getAdminCmsData', () => {
    const sessionSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'lib', 'admin-session.ts'), 'utf8');
    assert.match(sessionSrc, /^import 'server-only';/m);
    assert.match(sessionSrc, /export\s+async\s+function\s+requireAdminSession\b/);
    assert.match(sessionSrc, /status:\s*401/);

    const cmsSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'src', 'lib', 'cms.ts'), 'utf8');
    assert.match(cmsSrc, /export\s*\{[^}]*\brequireAdminSession\b[^}]*\}\s*from\s*['"]@backend\/lib\/admin-session['"]/);
    assert.doesNotMatch(cmsSrc, /function\s+requireAdminSession\b/, 'only one definition may exist');
    assert.match(cmsSrc, /getAdminCmsData[\s\S]*getAdminSession\(\)/);
    assert.match(cmsSrc, /redirect\(['"]\/admin\/login['"]\)/);
  });
});

describe('Tier 1 — F2: Production SESSION_SECRET & HMAC Token Expiry', () => {
  it('T1-F2-01: Login issues dh_admin_session token with 2 base64url parts', () => {
    requireAuthCookie();
    const parts = adminSession.token.split('.');
    assert.equal(parts.length, 2);
    assert.match(parts[0], /^[A-Za-z0-9_-]+$/);
    assert.match(parts[1], /^[A-Za-z0-9_-]+$/);
  });

  it('T1-F2-02: Session token payload contains numeric exp > now, sub string, and valid provider', () => {
    requireAuthCookie();
    const { payloadJson } = decodeSessionToken(adminSession.token);
    assert.ok(payloadJson && typeof payloadJson === 'object');
    const now = Math.floor(Date.now() / 1000);
    assert.equal(typeof payloadJson.exp, 'number');
    assert.ok(Number.isFinite(payloadJson.exp) && payloadJson.exp > now);
    assert.equal(typeof payloadJson.sub, 'string');
    assert.ok(payloadJson.sub.length > 0);
    assert.ok(payloadJson.provider === 'local' || payloadJson.provider === 'supabase');
  });

  it('T1-F2-03: Authenticated GET /api/admin/products returns 200 with products array', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/products', { cookie });
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.json?.products));
  });

  it('T1-F2-04: Production server rejects startup and fails closed when SESSION_SECRET and ADMIN_SESSION_SECRET are missing', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /SESSION_SECRET/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: '',
        ADMIN_SESSION_SECRET: '',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: 'StrongTestPassword!2026',
      },
      loginBody: { email: 'admin@digitalhome.local', password: 'StrongTestPassword!2026' },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500, `Expected fail-closed startup (500 or exit), got ${res.homeStatus}`);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400, `Expected login refusal without SESSION_SECRET, got ${res.loginStatus}`);
  });

  it('T1-F2-05: Production server rejects startup and fails closed when SESSION_SECRET is shorter than 32 chars', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /SESSION_SECRET/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: 'too-short-secret-under-32',
        ADMIN_SESSION_SECRET: '',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: 'StrongTestPassword!2026',
      },
      loginBody: { email: 'admin@digitalhome.local', password: 'StrongTestPassword!2026' },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500, `Expected fail-closed startup (500 or exit), got ${res.homeStatus}`);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400, `Expected login refusal for short SESSION_SECRET, got ${res.loginStatus}`);
  });
});

describe('Tier 1 — F3: Constant-Time Crypto & Local Fallback Gate', () => {
  it('T1-F3-01: POST /api/admin/auth/login with wrong password returns 401 and no cookie', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip: nextRunIp(),
      body: { email: 'admin@digitalhome.local', password: 'DefinitelyWrongPassword999!' },
    });
    assert.equal(res.status, 401);
    assert.equal(res.setCookies.find((c) => c.name === 'dh_admin_session' && c.value), undefined);
  });

  it('T1-F3-02: POST /api/admin/auth/login with missing password returns 400', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip: nextRunIp(),
      body: { email: 'admin@digitalhome.local' },
    });
    assert.equal(res.status, 400);
  });

  it('T1-F3-03: backend/lib/auth.ts implements timingSafeEqual and Supabase admin role/email verification', () => {
    const authSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'lib', 'auth.ts'), 'utf8');
    const envSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'lib', 'env.ts'), 'utf8');
    assert.match(authSrc, /timingSafeEqual/);
    assert.match(`${authSrc}\n${envSrc}`, /app_metadata|ADMIN_EMAIL/);
    assert.match(`${authSrc}\n${envSrc}`, /ALLOW_LOCAL_ADMIN_FALLBACK/);
  });

  it('T1-F3-04: Production server rejects startup when no auth backend is enabled (ALLOW_LOCAL_ADMIN_FALLBACK=false without Supabase)', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /No production admin authentication backend/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: 'prod-test-session-secret-with-more-than-40-chars-ok',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'false',
        ADMIN_PASSWORD: 'StrongTestPassword!2026',
      },
      loginBody: { email: 'admin@digitalhome.local', password: 'StrongTestPassword!2026' },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });

  it('T1-F3-05: Production server allows local login with ALLOW_LOCAL_ADMIN_FALLBACK=true and strong password', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const srv = await spawnNextStart({
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: 'prod-test-session-secret-with-more-than-40-chars-ok',
        NEXT_PUBLIC_SUPABASE_URL: '',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
        ADMIN_TOTP_SECRET: '',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: 'StrongTestPassword!2026',
      },
    });
    try {
      const res = await loginAsAdmin(srv.baseUrl, {
        password: 'StrongTestPassword!2026',
        ip: nextRunIp(),
      });
      assert.equal(res.response.status, 200);
      assert.equal(res.setCookie?.secure, true);
    } finally {
      await srv.stop();
    }
  });

  it('T1-F3-06: Production server with Supabase configured rejects empty-email local fallback (401)', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const srv = await spawnNextStart({
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: 'prod-test-session-secret-with-more-than-40-chars-ok',
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'false',
        ADMIN_PASSWORD: 'StrongTestPassword!2026',
        ADMIN_TOTP_SECRET: '',
      },
    });
    try {
      const res = await request(srv.baseUrl, '/api/admin/auth/login', {
        method: 'POST',
        sameOrigin: true,
        ip: nextRunIp(),
        body: { email: '', password: 'StrongTestPassword!2026' },
      });
      assert.equal(res.status, 401);
      assert.equal(
        res.setCookies.find((c) => c.name === 'dh_admin_session' && c.value),
        undefined
      );
    } finally {
      await srv.stop();
    }
  });
});

describe('Tier 1 — F4: Session Cookie Flags (dh_admin_session)', () => {
  it('T1-F4-01: Login sets dh_admin_session with HttpOnly flag', () => {
    requireAuthCookie();
    assert.equal(adminSession.setCookie?.httpOnly, true);
  });

  it('T1-F4-02: Login sets dh_admin_session with SameSite=Lax and Path=/', () => {
    requireAuthCookie();
    assert.equal(adminSession.setCookie?.sameSite?.toLowerCase(), 'lax');
    assert.equal(adminSession.setCookie?.path, '/');
  });

  it('T1-F4-03: Login sets dh_admin_session with positive Max-Age', () => {
    requireAuthCookie();
    assert.ok(typeof adminSession.setCookie?.maxAge === 'number' && adminSession.setCookie.maxAge > 0);
  });

  it('T1-F4-04: Login sets Secure cookie flag matching server NODE_ENV=production', () => {
    requireAuthCookie();
    assert.equal(adminSession.setCookie?.secure, isServerProductionMode());
  });

  it('T1-F4-05: Logout clears dh_admin_session with Max-Age=0, HttpOnly, SameSite=Lax, Path=/, Secure=prod', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/logout', {
      method: 'POST',
      sameOrigin: true,
    });
    assert.equal(res.status, 200);
    const cleared = res.setCookies.find((c) => c.name === 'dh_admin_session');
    assert.ok(cleared, 'Logout must emit Set-Cookie for dh_admin_session');
    assert.equal(cleared.maxAge, 0);
    assert.equal(cleared.httpOnly, true);
    assert.equal(cleared.sameSite?.toLowerCase(), 'lax');
    assert.equal(cleared.path, '/');
    assert.equal(cleared.secure, isServerProductionMode());
  });
});

describe('Tier 1 — F5: Admin Login Waits', () => {
  const rateIp = nextRunIp();

  it('T1-F5-01: First failed login attempt from isolated IP returns 401', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip: rateIp,
      body: { email: 'admin@digitalhome.local', password: 'bad-password-attempt-1' },
    });
    assert.equal(res.status, 401);
  });

  it('T1-F5-02: Attempts 2 and 3 return 401; after the 3rd a wait begins', async () => {
    for (let i = 2; i <= 3; i++) {
      const res = await request(BASE_URL, '/api/admin/auth/login', {
        method: 'POST',
        sameOrigin: true,
        ip: rateIp,
        body: { email: 'admin@digitalhome.local', password: `bad-password-attempt-${i}` },
      });
      assert.equal(res.status, 401, `Attempt ${i} should return 401, got ${res.status}`);
      assert.equal(res.json.retryAfterSeconds, i === 3 ? 2 : 0);
    }
  });

  it('T1-F5-03: A 4th login during the wait gets 429 Too Many Requests', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip: rateIp,
      body: { email: 'admin@digitalhome.local', password: 'bad-password-attempt-4' },
    });
    assert.equal(res.status, 429);
  });

  it('T1-F5-04: 429 response says in Retry-After how short the wait is', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip: rateIp,
      body: { email: 'admin@digitalhome.local', password: 'bad-password-attempt-5' },
    });
    assert.equal(res.status, 429);
    const retryAfter = Number(res.headers.get('retry-after'));
    assert.ok(retryAfter >= 1 && retryAfter <= 2, `Expected Retry-After 1 or 2, got ${res.headers.get('retry-after')}`);
  });

  it('T1-F5-05: 429 response returns JSON error and sets no session cookie', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip: rateIp,
      body: { email: 'admin@digitalhome.local', password: 'bad-password-attempt-6' },
    });
    assert.equal(res.status, 429);
    assert.equal(typeof res.json?.error, 'string');
    assert.equal(res.setCookies.find((c) => c.name === 'dh_admin_session' && c.value), undefined);
  });
});

describe('Tier 1 — F6: Supabase RLS Hardening', () => {
  const TABLES = ['site_settings', 'products', 'orders', 'reviews', 'faqs', 'coupons', 'media'];
  const canonicalSchema = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'supabase', 'schema.sql'), 'utf8');

  it('T1-F6-01: Consolidates duplicate root supabase/schema.sql into canonical backend/supabase/schema.sql', () => {
    assert.equal(fs.existsSync(path.join(PROJECT_ROOT, 'supabase', 'schema.sql')), false);
    assert.ok(canonicalSchema.length > 100);
  });

  it('T1-F6-02: backend/supabase/schema.sql enables RLS on all 7 tables', () => {
    for (const tbl of TABLES) {
      assert.match(canonicalSchema, new RegExp(`alter\\s+table\\s+(?:public\\.)?${tbl}\\s+enable\\s+row\\s+level\\s+security`, 'i'));
    }
  });

  it('T1-F6-03: backend/supabase/schema.sql has zero permissive "for all to authenticated using (true)" policies', () => {
    assert.doesNotMatch(canonicalSchema, /for\s+all\s+to\s+authenticated\s+using\s*\(\s*true\s*\)/i);
  });

  it('T1-F6-04: Canonical schema defines service-role-only atomic order+coupon RPC', () => {
    assert.match(canonicalSchema, /create\s+or\s+replace\s+function\s+public\.create_order_with_coupon_atomic\(/i);
    assert.match(canonicalSchema, /revoke\s+all\s+on\s+function\s+public\.create_order_with_coupon_atomic[\s\S]*?from\s+public,\s*anon,\s*authenticated/i);
  });

  it('T1-F6-05: Canonical schema gives the public no access to orders at all; only the server writes them', () => {
    assert.doesNotMatch(canonicalSchema, /create\s+policy[^;]*?on\s+public\.orders\s+for\s+\w+\s+to\s+(?:anon|public)\b/i);
    assert.doesNotMatch(canonicalSchema, /create\s+policy[^;]*?on\s+public\.orders\s+for\s+insert/i);
    assert.match(canonicalSchema, /drop policy if exists "Public insert orders" on public\.orders;/i);
    assert.match(canonicalSchema, /revoke insert on public\.orders from anon, authenticated;/i);
  });

  it('T1-F6-06: Canonical schema enforces explicit auth.jwt() admin identity check on admin policies', () => {
    assert.match(canonicalSchema, /auth\.jwt\(\)/i, 'backend/supabase/schema.sql must use auth.jwt() for admin identity');
  });
});

describe('Tier 1 — F7: Service-Role & Secret Hygiene', () => {
  it('T1-F7-01: .env.example and .env.local contain zero NEXT_PUBLIC_ secret variables', () => {
    for (const file of ['.env.example', '.env.local']) {
      const envMap = parseEnvFile(path.join(PROJECT_ROOT, file));
      for (const key of Object.keys(envMap)) {
        if (key.startsWith('NEXT_PUBLIC_')) {
          assert.doesNotMatch(
            key,
            /(SECRET|SERVICE_ROLE|PASSWORD|PRIVATE_KEY)/i,
            `Unsafe NEXT_PUBLIC_ secret key in ${file}: ${key}`
          );
        }
      }
    }
  });

  it('T1-F7-02: No client component imports backend auth/supabase-rest or secret env vars', () => {
    const scanDir = (dir) => {
      const files = [];
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) files.push(...scanDir(full));
        else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full);
      }
      return files;
    };

    for (const file of scanDir(path.join(PROJECT_ROOT, 'src'))) {
      const content = fs.readFileSync(file, 'utf8');
      assert.doesNotMatch(content, /NEXT_PUBLIC_(?:SUPABASE_SERVICE_ROLE_KEY|ADMIN_PASSWORD|SESSION_SECRET|ADMIN_SESSION_SECRET)/);
      if (/^\s*['"]use client['"]/.test(content)) {
        assert.doesNotMatch(content, /SUPABASE_SERVICE_ROLE_KEY|ADMIN_PASSWORD|SESSION_SECRET|ADMIN_SESSION_SECRET/);
        assert.doesNotMatch(content, /backend\/lib\/(auth|supabase-rest|cms-store)/);
      }
    }
  });

  it('T1-F7-03: backend/lib/supabase-rest.ts defines authMode defaulting to anon without silent serviceKey fallback', () => {
    const restSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'lib', 'supabase-rest.ts'), 'utf8');
    assert.match(restSrc, /authMode/);
    assert.match(restSrc, /'anon'/);
    assert.doesNotMatch(restSrc, /options\.authToken\s*\|\|\s*serviceKey\s*\|\|\s*anonKey/);
  });

  it('T1-F7-04: Public HTML pages contain zero secrets from env', async () => {
    const secrets = getSecretValuesForLeakCheck();
    for (const route of ['/', '/products', '/admin/login']) {
      const res = await request(BASE_URL, route);
      assert.equal(res.status, 200);
      for (const secret of secrets) {
        assert.equal(res.text.includes(secret), false, `Secret leak detected in HTML for ${route}`);
      }
    }
  });

  it('T1-F7-05: Referenced /_next/static JS chunks contain zero secrets from env', async () => {
    const secrets = getSecretValuesForLeakCheck();
    const home = await request(BASE_URL, '/');
    const chunkMatches = [...home.text.matchAll(/\/_next\/static\/[^"'\s>]+\.js/g)].map((m) => m[0]);
    const uniqueChunks = [...new Set(chunkMatches)].slice(0, 12);
    assert.ok(uniqueChunks.length > 0, 'Expected at least one _next/static JS chunk');
    for (const chunkUrl of uniqueChunks) {
      const chunkRes = await request(BASE_URL, chunkUrl);
      assert.equal(chunkRes.status, 200);
      for (const secret of secrets) {
        assert.equal(chunkRes.text.includes(secret), false, `Secret leak detected in bundle ${chunkUrl}`);
      }
    }
  });
});

describe('Tier 1 — F8: CSRF Origin / Host / Sec-Fetch-Site Protection', () => {
  it('T1-F8-01: POST /api/admin/auth/login with mismatched Origin returns 403', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      origin: 'https://evil.example',
      ip: nextRunIp(),
      body: { email: 'admin@digitalhome.local', password: getTestAdminPassword() },
    });
    assert.equal(res.status, 403);
  });

  it('T1-F8-02: POST /api/admin/auth/logout with mismatched Origin returns 403', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/auth/logout', {
      method: 'POST',
      cookie,
      origin: 'https://evil.example',
    });
    assert.equal(res.status, 403);
  });

  it('T1-F8-03: POST /api/admin/settings and /api/admin/products with mismatched Origin return 403', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const sRes = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        origin: 'https://evil.example',
        body: { hero_headline: 'CSRF Test' },
      });
      const pRes = await request(BASE_URL, '/api/admin/products', {
        method: 'POST',
        cookie,
        origin: 'https://evil.example',
        body: { name: 'CSRF', slug: 'csrf' },
      });
      assert.equal(sRes.status, 403);
      assert.equal(pRes.status, 403);
    });
  });

  it('T1-F8-04: PATCH /api/admin/products/[id] and /api/admin/orders/[id] with mismatched Origin return 403', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const pRes = await request(BASE_URL, '/api/admin/products/prod_netflix', {
        method: 'PATCH',
        cookie,
        origin: 'https://evil.example',
        body: { is_active: true },
      });
      const oRes = await request(BASE_URL, '/api/admin/orders/ord_1003', {
        method: 'PATCH',
        cookie,
        origin: 'https://evil.example',
        body: { status: 'delivered' },
      });
      assert.equal(pRes.status, 403);
      assert.equal(oRes.status, 403);
    });
  });

  it('T1-F8-05: DELETE routes with Sec-Fetch-Site: cross-site return 403', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      for (const ep of ['/api/admin/products/prod_netflix', '/api/admin/faqs/faq_1', '/api/admin/reviews/rev_1']) {
        const res = await request(BASE_URL, ep, {
          method: 'DELETE',
          cookie,
          secFetchSite: 'cross-site',
        });
        assert.equal(res.status, 403, `Expected 403 on ${ep} with cross-site`);
      }
    });
  });
});

describe('Tier 1 — F9: Strict Server-Side Payload Validation', () => {
  it('T1-F9-01: POST /api/admin/products rejects missing name or slug with 400', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const res = await request(BASE_URL, '/api/admin/products', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { slug: 'only-slug' },
      });
      assert.equal(res.status, 400);
    });
  });

  it('T1-F9-02: POST /api/admin/products rejects invalid category/icon_key/stock_status with 400', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const res = await request(BASE_URL, '/api/admin/products', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: {
          name: 'Bad Enum Plan',
          slug: 'bad-enum-plan',
          category: 'InvalidCategory',
          icon_key: 'invalid_icon',
          stock_status: 'out_of_stock',
          variants: [
            { id: 'v1', product_id: 'p1', label: '1M', duration_months: 1, price_bdt: 200, delivery_type: 'Shared Profile' },
          ],
        },
      });
      assert.equal(res.status, 400);
    });
  });

  it('T1-F9-03: PATCH /api/admin/products/[id] rejects malformed JSON and invalid price with 400', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const badJson = await request(BASE_URL, '/api/admin/products/prod_netflix', {
        method: 'PATCH',
        cookie,
        sameOrigin: true,
        body: '{malformed',
      });
      const badPrice = await request(BASE_URL, '/api/admin/products/prod_netflix', {
        method: 'PATCH',
        cookie,
        sameOrigin: true,
        body: { starting_price_bdt: -100 },
      });
      assert.equal(badJson.status, 400);
      assert.equal(badPrice.status, 400);
    });
  });

  it('T1-F9-04: PATCH /api/admin/orders/[id] rejects invalid status with 400', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const res = await request(BASE_URL, '/api/admin/orders/ord_1003', {
        method: 'PATCH',
        cookie,
        sameOrigin: true,
        body: { status: 'shipped' },
      });
      assert.equal(res.status, 400);
    });
  });

  it('T1-F9-05: POST /api/admin/reviews rejects missing comment or invalid rating with 400', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const res = await request(BASE_URL, '/api/admin/reviews', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { customer_name: 'Tester', comment: '', rating: 3 },
      });
      assert.equal(res.status, 400);
    });
  });

  it('T1-F9-06: POST /api/admin/faqs rejects empty question or answer with 400', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const res = await request(BASE_URL, '/api/admin/faqs', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { question: '', answer: 'Some answer' },
      });
      assert.equal(res.status, 400);
    });
  });
});

describe('Tier 1 — F10: URL Validation & XSS Defense', () => {
  it('T1-F10-01: POST /api/admin/settings accepts safe https:// URLs (200)', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const current = readStoreJsonSafe()?.site_settings || {};
      const res = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: {
          ...current,
          hero_headline: current.hero_headline || 'Premium Digital Subscriptions',
          whatsapp_url: 'https://wa.me/8801711000000',
          telegram_url: 'https://t.me/digitalhome_support',
          facebook_url: 'https://facebook.com/digitalhome.bd',
        },
      });
      assert.equal(res.status, 200);
    });
  });

  it('T1-F10-02: POST /api/admin/settings rejects javascript:alert(1) in whatsapp_url with 400', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const current = readStoreJsonSafe()?.site_settings || {};
      const res = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { ...current, whatsapp_url: 'javascript:alert(1)' },
      });
      assert.equal(res.status, 400);
    });
  });

  it('T1-F10-03: POST /api/admin/settings rejects javascript:alert(1) in telegram_url with 400', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const current = readStoreJsonSafe()?.site_settings || {};
      const res = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { ...current, telegram_url: 'javascript:alert(1)' },
      });
      assert.equal(res.status, 400);
    });
  });

  it('T1-F10-04: POST /api/admin/settings rejects data: URL in facebook_url with 400', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const current = readStoreJsonSafe()?.site_settings || {};
      const res = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { ...current, facebook_url: 'data:text/html,<script>alert(1)</script>' },
      });
      assert.equal(res.status, 400);
    });
  });

  it('T1-F10-05: Rendered storefront HTML contains no href="javascript: links', async () => {
    for (const route of ['/', '/products/netflix-premium']) {
      const res = await request(BASE_URL, route);
      assert.equal(res.status, 200);
      assert.doesNotMatch(res.text, /href\s*=\s*["']\s*javascript:/i);
    }
  });
});

describe('Tier 1 — F11: Safe Atomic CMS Store & Field Stripping', () => {
  it('T1-F11-01: POST /api/admin/settings strips unexpected fields from response and store', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const current = readStoreJsonSafe()?.site_settings || {};
      const res = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { ...current, evilInjected: 'pwned', isAdmin: true },
      });
      assert.equal(res.status, 200);
      assert.equal(Object.hasOwn(res.json.site_settings, 'evilInjected'), false);
      assert.equal(Object.hasOwn(res.json.site_settings, 'isAdmin'), false);
      const onDisk = readStoreJsonSafe()?.site_settings;
      assert.equal(Object.hasOwn(onDisk, 'evilInjected'), false);
    });
  });

  it('T1-F11-02: POST /api/admin/products strips unexpected fields from response and store', async () => {
    const cookie = requireAuthCookie();
    const testId = `prod_strip_${Date.now()}`;
    await withStoreSnapshot(async () => {
      const res = await request(BASE_URL, '/api/admin/products', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: {
          id: testId,
          slug: `strip-test-${Date.now()}`,
          name: 'Strip Test Plan',
          short_name: 'StripTest',
          category: 'Streaming',
          tagline: 'Safe tagline',
          description: 'Safe description',
          starting_price_bdt: 250,
          billing_cycle_label: '/mo',
          brand_color: '#E50914',
          brand_gradient: 'from-rose-500 to-red-600',
          glow_color: 'rgba(229,9,20,0.3)',
          icon_key: 'netflix',
          features: ['Feature 1'],
          is_featured: false,
          is_active: true,
          stock_status: 'in_stock',
          variants: [
            {
              id: `var_${Date.now()}`,
              product_id: testId,
              label: '1 Month',
              duration_months: 1,
              price_bdt: 250,
              delivery_type: 'Shared Profile',
              is_default: true,
              injectedVariantKey: 'bad',
            },
          ],
          evilTopLevel: 'bad',
        },
      });
      assert.equal(res.status, 200);
      assert.equal(Object.hasOwn(res.json.product, 'evilTopLevel'), false);
      assert.equal(Object.hasOwn(res.json.product.variants[0], 'injectedVariantKey'), false);
      const saved = readStoreJsonSafe()?.products.find((p) => p.id === testId);
      assert.ok(saved);
      assert.equal(Object.hasOwn(saved, 'evilTopLevel'), false);
    });
  });

  it('T1-F11-03: POST /api/admin/reviews and /api/admin/faqs strip unexpected fields', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const revRes = await request(BASE_URL, '/api/admin/reviews', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: {
          customer_name: 'Strip Reviewer',
          city: 'Dhaka',
          plan_tag: 'Netflix',
          rating: 5,
          comment: 'Great service!',
          evilReviewKey: 'hacked',
        },
      });
      assert.equal(revRes.status, 200);
      assert.equal(Object.hasOwn(revRes.json.review, 'evilReviewKey'), false);

      const faqRes = await request(BASE_URL, '/api/admin/faqs', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: {
          question: 'Strip FAQ Question?',
          answer: 'Strip FAQ Answer.',
          sort_order: 99,
          is_active: true,
          evilFaqKey: 'hacked',
        },
      });
      assert.equal(faqRes.status, 200);
      assert.equal(Object.hasOwn(faqRes.json.faq, 'evilFaqKey'), false);
    });
  });

  it('T1-F11-04: Mutations leave zero leftover .tmp files in backend/data/', async () => {
    const cookie = requireAuthCookie();
    await withStoreSnapshot(async () => {
      const current = readStoreJsonSafe()?.site_settings || {};
      await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: current,
      });
      assert.deepEqual(findLeftoverTempFiles(), []);
    });
  });

  it('T1-F11-05: Snapshot capture & restore preserves byte-exact cms-store.json SHA-256', () => {
    const beforeSnap = captureStoreSnapshot();
    restoreStoreSnapshot(beforeSnap);
    const afterSnap = captureStoreSnapshot();
    assert.equal(afterSnap.sha256, beforeSnap.sha256);
  });
});

describe('Tier 1 — F12: HTTP Security Headers & CSP', () => {
  it('T1-F12-01: Storefront / serves X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy', async () => {
    const res = await request(BASE_URL, '/');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-frame-options')?.toUpperCase(), 'DENY');
    assert.equal(res.headers.get('x-content-type-options')?.toLowerCase(), 'nosniff');
    assert.equal(res.headers.get('referrer-policy')?.toLowerCase(), 'strict-origin-when-cross-origin');
    const perm = (res.headers.get('permissions-policy') || '').toLowerCase();
    assert.ok(perm.includes('camera=()') && perm.includes('microphone=()') && perm.includes('geolocation=()'));
  });

  it('T1-F12-02: Storefront / serves Content-Security-Policy with frame-ancestors none & object-src none', async () => {
    const res = await request(BASE_URL, '/');
    const csp = res.headers.get('content-security-policy') || '';
    assert.ok(csp.length > 0, 'Missing Content-Security-Policy header');
    assert.match(csp, /frame-ancestors\s+'none'/i);
    assert.match(csp, /object-src\s+'none'/i);
    assert.match(csp, /default-src\s+'self'/i);
  });

  it('T1-F12-03: Content-Security-Policy allows canvas-confetti blob worker (worker-src includes blob:)', async () => {
    const res = await request(BASE_URL, '/');
    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /worker-src[^;]*blob:/i);
  });

  it('T1-F12-04: X-Powered-By header is absent on /, /admin/login, and /api/admin/products', async () => {
    for (const route of ['/', '/admin/login', '/api/admin/products']) {
      const res = await request(BASE_URL, route);
      assert.equal(res.headers.get('x-powered-by'), null, `Unexpected X-Powered-By on ${route}`);
    }
  });

  it('T1-F12-05: /admin/login includes security headers and CSP', async () => {
    const res = await request(BASE_URL, '/admin/login');
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('x-frame-options')?.toUpperCase(), 'DENY');
    assert.equal(res.headers.get('x-content-type-options')?.toLowerCase(), 'nosniff');
    assert.ok((res.headers.get('content-security-policy') || '').includes("frame-ancestors 'none'"));
  });

  it('T1-F12-06: /api/admin/products (401 and 200) includes security headers', async () => {
    const unauth = await request(BASE_URL, '/api/admin/products');
    assert.equal(unauth.headers.get('x-content-type-options')?.toLowerCase(), 'nosniff');
    assert.equal(unauth.headers.get('x-frame-options')?.toUpperCase(), 'DENY');
    const cookie = requireAuthCookie();
    const auth = await request(BASE_URL, '/api/admin/products', { cookie });
    assert.equal(auth.headers.get('x-content-type-options')?.toLowerCase(), 'nosniff');
  });
});

describe('Tier 1 — F13: Repo Hygiene (.gitignore & .env.example)', () => {
  const gitignoreLines = fs
    .readFileSync(path.join(PROJECT_ROOT, '.gitignore'), 'utf8')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'));

  it('T1-F13-01: .gitignore explicitly lists .env.local', () => {
    assert.ok(gitignoreLines.includes('.env.local'));
  });

  it('T1-F13-02: .gitignore explicitly lists .env*.local', () => {
    assert.ok(gitignoreLines.includes('.env*.local'));
  });

  it('T1-F13-03: .gitignore includes !.env.example negation rule', () => {
    assert.ok(gitignoreLines.includes('!.env.example'));
  });

  it('T1-F13-04: .gitignore explicitly ignores backend/data/cms-store.json', () => {
    assert.ok(gitignoreLines.includes('backend/data/cms-store.json'));
  });

  it('T1-F13-05: .env.example exists and uses placeholder values only', () => {
    const examplePath = path.join(PROJECT_ROOT, '.env.example');
    assert.equal(fs.existsSync(examplePath), true);
    const localEnv = getLocalEnvMap();
    const exampleContent = fs.readFileSync(examplePath, 'utf8');
    if (localEnv.ADMIN_PASSWORD && localEnv.ADMIN_PASSWORD.length >= 8) {
      assert.equal(exampleContent.includes(localEnv.ADMIN_PASSWORD), false);
    }
  });
});

describe('Tier 1 — F14a: Storefront Functional Pages', () => {
  it('T1-F14a-01: GET / returns 200 with Hero & Popular Subscriptions sections', async () => {
    const res = await request(BASE_URL, '/');
    assert.equal(res.status, 200);
    assert.match(res.text, /Digital/i);
    assert.match(res.text, /Popular Subscriptions|Explore Plans/i);
  });

  it('T1-F14a-02: GET /products returns 200 with catalog grid and filters', async () => {
    const res = await request(BASE_URL, '/products');
    assert.equal(res.status, 200);
    assert.match(res.text, /All Subscriptions/i);
    assert.match(res.text, /Netflix/i);
  });

  it('T1-F14a-03: GET /products/netflix-premium returns 200 with pricing and bKash info', async () => {
    const res = await request(BASE_URL, '/products/netflix-premium');
    assert.equal(res.status, 200);
    assert.match(res.text, /Netflix Premium/i);
    assert.match(res.text, /Buy Now with bKash/i);
  });

  it('T1-F14a-04: GET /products/nonexistent-plan-xyz returns 200 graceful fallback (no 500)', async () => {
    const res = await request(BASE_URL, '/products/nonexistent-plan-xyz');
    assert.equal(res.status, 200);
    assert.match(res.text, /Not Found|Browse All Plans/i);
  });

  it('T1-F14a-05: GET /admin/login returns 200 with Admin Portal Sign In form', async () => {
    const res = await request(BASE_URL, '/admin/login');
    assert.equal(res.status, 200);
    assert.match(res.text, /Admin Portal Sign In/i);
  });
});

describe('Tier 1 — F14b: Authenticated Admin Dashboard Pages', () => {
  it('T1-F14b-01: Authenticated GET /admin returns 200 with KPI cards', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/admin', { cookie });
    assert.equal(res.status, 200);
    assert.match(res.text, /Active Subscriptions|At a Glance|Total Products|Admin Dashboard/i);
  });

  it('T1-F14b-02: Authenticated GET /admin/products returns 200 with Subscriptions & Pricing', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/admin/products', { cookie });
    assert.equal(res.status, 200);
    assert.match(res.text, /Subscriptions/i);
  });

  it('T1-F14b-03: Authenticated GET /admin/orders returns 200 with Customer Orders', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/admin/orders', { cookie });
    assert.equal(res.status, 200);
    assert.match(res.text, /Customer Orders/i);
  });

  it('T1-F14b-04: Authenticated GET /admin/content returns 200 with Reviews & FAQs Manager', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/admin/content', { cookie });
    assert.equal(res.status, 200);
    assert.match(res.text, /Reviews &amp; FAQs Manager|Reviews & FAQs Manager/i);
  });

  it('T1-F14b-05: Authenticated GET /admin/settings returns 200 with Site Settings', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/admin/settings', { cookie });
    assert.equal(res.status, 200);
    assert.match(res.text, /Site Settings/i);
  });
});
