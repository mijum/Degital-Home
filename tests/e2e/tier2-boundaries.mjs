import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  PROJECT_ROOT,
  getBaseUrl,
  getTestAdminPassword,
  getTestSessionSecret,
  isSpawnDisabled,
} from './lib/env.mjs';
import { loginAsAdmin, mintSessionToken, request, toBase64Url } from './lib/http.mjs';
import {
  isNextBuilt,
  spawnNextStartExpectValidationFailure,
} from './lib/prod-spawn.mjs';
import { captureStoreSnapshot, readStoreJsonSafe, restoreStoreSnapshot } from './lib/snapshot.mjs';

const BASE_URL = getBaseUrl();
const CAN_SPAWN_PROD = !isSpawnDisabled() && isNextBuilt();

let suiteSnapshot = null;
let adminSession = null;

before(async () => {
  suiteSnapshot = captureStoreSnapshot();
  const res = await loginAsAdmin(BASE_URL, { ip: '198.51.100.20' });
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

function validProductPayload(overrides = {}) {
  const id = `prod_bva_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  return {
    id,
    slug: `bva-plan-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
    name: 'BVA Test Subscription',
    short_name: 'BVATest',
    category: 'Streaming',
    tagline: 'Boundary validation test plan',
    description: 'Valid description for boundary test.',
    starting_price_bdt: 350,
    billing_cycle_label: '/mo',
    brand_color: '#E50914',
    brand_gradient: 'from-rose-500 to-red-600',
    glow_color: 'rgba(229,9,20,0.3)',
    icon_key: 'netflix',
    features: ['Instant delivery'],
    is_featured: false,
    is_active: true,
    stock_status: 'in_stock',
    variants: [
      {
        id: `var_bva_${Date.now()}`,
        product_id: id,
        label: '1 Month',
        duration_months: 1,
        price_bdt: 350,
        delivery_type: 'Shared Profile',
        is_default: true,
      },
    ],
    ...overrides,
  };
}

describe('Tier 2 — F1 Boundaries: Auth Bypass & Empty Cookie', () => {
  it('T2-F1-01: Empty dh_admin_session= cookie returns 401 on /api/admin/products', async () => {
    const res = await request(BASE_URL, '/api/admin/products', {
      cookie: 'dh_admin_session=',
    });
    assert.equal(res.status, 401);
  });

  it('T2-F1-02: Spoofed x-middleware-subrequest bypass attempt is rejected with 403 on /api/admin/products', async () => {
    const res = await request(BASE_URL, '/api/admin/products', {
      headers: { 'x-middleware-subrequest': 'src/proxy:middleware' },
    });
    assert.equal(res.status, 403);
    assert.equal(res.json?.products, undefined);
  });

  it('T2-F1-03: Spoofed x-middleware-subrequest bypass attempt is rejected with 403 on /api/admin/settings', async () => {
    const res = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      sameOrigin: true,
      headers: { 'x-middleware-subrequest': 'middleware:src/proxy' },
      body: { hero_headline: 'Bypassed' },
    });
    assert.equal(res.status, 403);
    assert.equal(res.json?.site_settings, undefined);
  });

  it('T2-F1-04: Unauthenticated GET /admin/orders with x-middleware-subrequest is rejected with 403 and renders no admin page', async () => {
    const res = await request(BASE_URL, '/admin/orders', {
      redirect: 'manual',
      headers: { 'x-middleware-subrequest': 'src/proxy' },
    });
    assert.equal(res.status, 403);
    assert.match(res.headers.get('content-type') || '', /application\/json/i);
    assert.doesNotMatch(res.text, /<html/i);
  });

  it('T2-F1-05: Cleared cookie emitted by /api/admin/auth/logout yields 401 on /api/admin/products', async () => {
    const logoutRes = await request(BASE_URL, '/api/admin/auth/logout', {
      method: 'POST',
      sameOrigin: true,
    });
    const cleared = logoutRes.setCookies.find((c) => c.name === 'dh_admin_session');
    const res = await request(BASE_URL, '/api/admin/products', {
      cookie: `dh_admin_session=${cleared?.value ?? ''}`,
    });
    assert.equal(res.status, 401);
  });
});

describe('Tier 2 — F2 Boundaries: Token Expiry, Tampering & Signature Integrity', () => {
  it('T2-F2-01: Expired token (exp = now - 5) is rejected with 401', async () => {
    const secret = getTestSessionSecret();
    assert.ok(secret, 'Expected test session secret');
    const expired = mintSessionToken(
      { sub: 'admin@digitalhome.local', provider: 'local', exp: Math.floor(Date.now() / 1000) - 5 },
      secret
    );
    const res = await request(BASE_URL, '/api/admin/products', {
      cookie: `dh_admin_session=${expired}`,
    });
    assert.equal(res.status, 401);
  });

  it('T2-F2-01B: The same token is accepted when it is not expired, and refused when signed as a customer', async () => {
    const secret = getTestSessionSecret();
    assert.ok(adminSession?.token);
    const { ver } = JSON.parse(Buffer.from(adminSession.token.split('.')[0], 'base64url').toString('utf8'));
    const claims = {
      sub: 'admin@digitalhome.local',
      provider: 'local',
      ver,
      exp: Math.floor(Date.now() / 1000) + 600,
    };
    const statusFor = async (token) =>
      (await request(BASE_URL, '/api/admin/products', { cookie: `dh_admin_session=${token}` })).status;
    assert.equal(await statusFor(mintSessionToken(claims, secret)), 200);
    assert.equal(await statusFor(mintSessionToken(claims, secret, 'customer')), 401);
  });

  it('T2-F2-02: Token with exp = 0 or non-numeric string exp is rejected with 401', async () => {
    const secret = getTestSessionSecret();
    assert.ok(secret);
    const zeroExp = mintSessionToken({ sub: 'admin@digitalhome.local', provider: 'local', exp: 0 }, secret);
    const strExp = mintSessionToken({ sub: 'admin@digitalhome.local', provider: 'local', exp: '9999999999' }, secret);

    const r1 = await request(BASE_URL, '/api/admin/products', { cookie: `dh_admin_session=${zeroExp}` });
    const r2 = await request(BASE_URL, '/api/admin/products', { cookie: `dh_admin_session=${strExp}` });
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
  });

  it('T2-F2-03: 1-byte mutated HMAC signature is rejected with 401', async () => {
    assert.ok(adminSession?.token);
    const [payloadB64, sigB64] = adminSession.token.split('.');
    const flipChar = sigB64[0] === 'A' ? 'B' : 'A';
    const mutated = `${payloadB64}.${flipChar}${sigB64.slice(1)}`;
    const res = await request(BASE_URL, '/api/admin/products', {
      cookie: `dh_admin_session=${mutated}`,
    });
    assert.equal(res.status, 401);
  });

  it('T2-F2-04: Mutated payload with original signature is rejected with 401', async () => {
    assert.ok(adminSession?.token);
    const [, sigB64] = adminSession.token.split('.');
    const forgedPayload = toBase64Url(
      JSON.stringify({ sub: 'attacker@evil.example', provider: 'local', exp: Math.floor(Date.now() / 1000) + 99999 })
    );
    const res = await request(BASE_URL, '/api/admin/products', {
      cookie: `dh_admin_session=${forgedPayload}.${sigB64}`,
    });
    assert.equal(res.status, 401);
  });

  it('T2-F2-05: Stripped signature (no dot) and 3-part JWT-like token are rejected with 401', async () => {
    assert.ok(adminSession?.token);
    const [payloadB64, sigB64] = adminSession.token.split('.');
    const r1 = await request(BASE_URL, '/api/admin/products', { cookie: `dh_admin_session=${payloadB64}` });
    const r2 = await request(BASE_URL, '/api/admin/products', { cookie: `dh_admin_session=${payloadB64}.${sigB64}.extra` });
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
  });

  it('T2-F2-06: Token signed with ADMIN_PASSWORD instead of SESSION_SECRET is rejected with 401', async () => {
    const adminPwd = getTestAdminPassword();
    assert.ok(adminPwd);
    const forged = mintSessionToken(
      { sub: 'admin@digitalhome.local', provider: 'local', exp: Math.floor(Date.now() / 1000) + 3600 },
      adminPwd
    );
    const res = await request(BASE_URL, '/api/admin/products', {
      cookie: `dh_admin_session=${forged}`,
    });
    assert.equal(res.status, 401);
  });
});

describe('Tier 2 — F3 Boundaries: Weak Passwords & Provider Claims', () => {
  it('T2-F3-01: Empty string password in login is rejected (400/401) without cookie', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip: '198.51.100.21',
      body: { email: 'admin@digitalhome.local', password: '' },
    });
    assert.ok(res.status === 400 || res.status === 401);
    assert.equal(res.setCookies.find((c) => c.name === 'dh_admin_session' && c.value), undefined);
  });

  it('T2-F3-02: Whitespace-only password in login is rejected (400/401) without cookie', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip: '198.51.100.22',
      body: { email: 'admin@digitalhome.local', password: '    ' },
    });
    assert.ok(res.status === 400 || res.status === 401);
    assert.equal(res.setCookies.find((c) => c.name === 'dh_admin_session' && c.value), undefined);
  });

  it('T2-F3-03: Token with invalid provider or missing sub claim is rejected with 401', async () => {
    const secret = getTestSessionSecret();
    assert.ok(secret);
    const badProvider = mintSessionToken(
      { sub: 'admin@digitalhome.local', provider: 'evil', exp: Math.floor(Date.now() / 1000) + 3600 },
      secret
    );
    const missingSub = mintSessionToken(
      { provider: 'local', exp: Math.floor(Date.now() / 1000) + 3600 },
      secret
    );
    const r1 = await request(BASE_URL, '/api/admin/products', { cookie: `dh_admin_session=${badProvider}` });
    const r2 = await request(BASE_URL, '/api/admin/products', { cookie: `dh_admin_session=${missingSub}` });
    assert.equal(r1.status, 401);
    assert.equal(r2.status, 401);
  });

  it('T2-F3-04: Production startup rejects denylist weak password "admin123" even with fallback enabled', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /ADMIN_PASSWORD/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: 'prod-test-session-secret-with-more-than-40-chars-ok',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: 'admin123',
      },
      loginBody: { email: 'admin@digitalhome.local', password: 'admin123' },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });

  it('T2-F3-05: Production startup rejects 11-char password (< 12 chars) even with fallback enabled', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /ADMIN_PASSWORD/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: 'prod-test-session-secret-with-more-than-40-chars-ok',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: 'short11char',
      },
      loginBody: { email: 'admin@digitalhome.local', password: 'short11char' },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });

  it('T2-F3-06: Production startup rejects repeated low-diversity password ("aaaaaaaaaaaa") with fallback enabled', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /ADMIN_PASSWORD/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: 'prod-test-session-secret-with-more-than-40-chars-ok',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: 'aaaaaaaaaaaa',
      },
      loginBody: { email: 'admin@digitalhome.local', password: 'aaaaaaaaaaaa' },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });
});

describe('Tier 2 — F4 Boundaries: Cookie Parsing & Edge Values', () => {
  it('T2-F4-01: Login cookie value is non-empty and contains dot separator', () => {
    requireAuthCookie();
    assert.ok(adminSession.token.includes('.'));
    assert.ok(adminSession.token.length > 20);
  });

  it('T2-F4-02: Logout emits empty cookie value with Max-Age=0', async () => {
    const res = await request(BASE_URL, '/api/admin/auth/logout', {
      method: 'POST',
      sameOrigin: true,
    });
    const cleared = res.setCookies.find((c) => c.name === 'dh_admin_session');
    assert.equal(cleared?.value, '');
    assert.equal(cleared?.maxAge, 0);
  });

  it('T2-F4-03: Sequential logins produce valid working session cookies', async () => {
    const s1 = await loginAsAdmin(BASE_URL, { ip: '198.51.100.23' });
    const s2 = await loginAsAdmin(BASE_URL, { ip: '198.51.100.24' });
    assert.equal(s1.response.status, 200);
    assert.equal(s2.response.status, 200);
    const r1 = await request(BASE_URL, '/api/admin/products', { cookie: s1.cookieHeader });
    const r2 = await request(BASE_URL, '/api/admin/products', { cookie: s2.cookieHeader });
    assert.equal(r1.status, 200);
    assert.equal(r2.status, 200);
  });

  it('T2-F4-04: Cookie header containing extra unrelated cookies still authenticates 200', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/products', {
      cookie: `theme=dark; ${cookie}; analytics=off`,
    });
    assert.equal(res.status, 200);
  });

  it('T2-F4-05: Garbage non-base64url token returns 401 cleanly (no 500)', async () => {
    const res = await request(BASE_URL, '/api/admin/products', {
      cookie: 'dh_admin_session=!@#$%^&*().!@#$%^&*()',
    });
    assert.equal(res.status, 401);
  });
});

describe('Tier 2 — F5 Boundaries: Admin Login Waits', () => {
  const ipA = '198.51.100.102';
  const ipB = '198.51.100.103';
  const login = (password, ip = ipA) =>
    request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip,
      body: { email: 'admin@digitalhome.local', password },
    });
  const wait = (seconds) => new Promise((resolve) => setTimeout(resolve, seconds * 1000 + 100));

  it('T2-F5-01: 3 failed logins on a fresh IP all return 401, and only the 3rd starts a wait', async () => {
    const waits = [];
    for (let i = 1; i <= 3; i++) {
      const res = await login(`wrong-attempt-${i}`);
      assert.equal(res.status, 401, `Attempt ${i}/3 must be 401, got ${res.status}`);
      waits.push(res.json.retryAfterSeconds);
    }
    assert.deepEqual(waits, [0, 0, 2]);
  });

  it('T2-F5-02: During the wait even the valid password gets 429, with the seconds left', async () => {
    const res = await login(getTestAdminPassword());
    assert.equal(res.status, 429);
    const retryAfter = Number(res.headers.get('retry-after'));
    assert.ok(retryAfter >= 1 && retryAfter <= 2);
    assert.equal(res.json.retryAfterSeconds, retryAfter);
  });

  it('T2-F5-03: Another failure after the wait doubles it', async () => {
    await wait(2);
    const res = await login('wrong-attempt-4');
    assert.equal(res.status, 401);
    assert.equal(res.json.retryAfterSeconds, 4);
  });

  it('T2-F5-04: The owner on another IP is never made to wait', async () => {
    assert.equal((await loginAsAdmin(BASE_URL, { ip: ipB })).response.status, 200);
  });

  it('T2-F5-05: The valid password works as soon as the wait is over', async () => {
    await wait(4);
    assert.equal((await login(getTestAdminPassword())).status, 200);
  });
});

describe('Tier 2 — F6 Boundaries: SQL RLS Policy Boundaries', () => {
  const canonicalSql = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'supabase', 'schema.sql'), 'utf8');

  it('T2-F6-01: Canonical schema does not grant anon SELECT on orders', () => {
    assert.doesNotMatch(canonicalSql, /on\s+(?:public\.)?orders[\s\S]{0,120}?for\s+select\s+to\s+anon/i);
  });

  it('T2-F6-02: Canonical schema does not grant anon UPDATE or DELETE on orders', () => {
    assert.doesNotMatch(canonicalSql, /on\s+(?:public\.)?orders[\s\S]{0,120}?for\s+(?:update|delete)\s+to\s+anon/i);
  });

  it('T2-F6-03: Canonical schema does not grant generic authenticated ALL on orders without auth.jwt()', () => {
    const ordersAllMatches = canonicalSql.match(/create\s+policy[\s\S]*?on\s+(?:public\.)?orders[\s\S]*?for\s+all[\s\S]*?;/gi) || [];
    assert.ok(ordersAllMatches.length > 0, 'Expected admin ALL policy on orders');
    for (const policy of ordersAllMatches) {
      assert.match(policy, /auth\.jwt\(\)/i);
    }
  });

  it('T2-F6-04: The latest migration removes the public order insert for existing databases', () => {
    const migration = fs.readFileSync(
      path.join(PROJECT_ROOT, 'supabase', 'migrations', '20261222000002_orders_server_only.sql'),
      'utf8'
    );
    assert.match(migration, /drop policy if exists "Public insert orders" on public\.orders;/i);
    assert.match(migration, /revoke insert on public\.orders from anon, authenticated;/i);
    assert.doesNotMatch(migration, /create\s+policy/i);
  });

  it('T2-F6-05: Canonical schema defines RLS policies across all 7 tables', () => {
    for (const tbl of ['site_settings', 'products', 'orders', 'reviews', 'faqs', 'coupons', 'media']) {
      assert.match(canonicalSql, new RegExp(`on\\s+(?:public\\.)?${tbl}\\b`, 'i'));
    }
  });
});

describe('Tier 2 — F7 Boundaries: Fail-Closed Service Auth & Error Hygiene', () => {
  const restSrc = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'lib', 'supabase-rest.ts'), 'utf8');

  it('T2-F7-01: supabase-rest.ts fails closed when authMode === service and serviceKey is missing', () => {
    assert.match(restSrc, /authMode\s*===\s*'service'/);
    assert.match(restSrc, /!\s*serviceKey|!serviceKey/);
  });

  it('T2-F7-02: supabase-rest.ts fails closed when authMode === user and authToken is missing', () => {
    assert.match(restSrc, /authMode\s*===\s*'user'/);
    assert.match(restSrc, /!\s*options\.authToken|!authToken/);
  });

  it('T2-F7-03: Client components never reference secret env names', () => {
    const check = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) check(p);
        else if (/\.(ts|tsx)$/.test(e.name)) {
          const txt = fs.readFileSync(p, 'utf8');
          if (/^\s*['"]use client['"]/.test(txt)) {
            assert.doesNotMatch(txt, /SUPABASE_SERVICE_ROLE_KEY|ADMIN_PASSWORD|SESSION_SECRET/);
          }
        }
      }
    };
    check(path.join(PROJECT_ROOT, 'src'));
  });

  it('T2-F7-04: API 400/401/403/404 responses never leak stack traces or Windows file paths', async () => {
    const cookie = requireAuthCookie();
    const responses = await Promise.all([
      request(BASE_URL, '/api/admin/products'),
      request(BASE_URL, '/api/admin/orders/nonexistent_ord_999', {
        method: 'PATCH',
        cookie,
        sameOrigin: true,
        body: { status: 'delivered' },
      }),
      request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        origin: 'https://evil.example',
        body: {},
      }),
    ]);
    for (const r of responses) {
      assert.doesNotMatch(r.text, /at\s+\w+\s+\(|c:\\Users\\|node_modules/i);
    }
  });

  it('T2-F7-05: Missing product slug renders clean fallback without stack traces', async () => {
    const res = await request(BASE_URL, '/products/no-such-slug-boundary-999');
    assert.equal(res.status, 200);
    assert.doesNotMatch(res.text, /TypeError:|ReferenceError:|ENOENT:/);
  });
});

describe('Tier 2 — F8 Boundaries: CSRF Edge Vectors', () => {
  it('T2-F8-01: Origin: https://evil.example on POST /api/admin/products returns 403', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/products', {
      method: 'POST',
      cookie,
      origin: 'https://evil.example',
      body: validProductPayload(),
    });
    assert.equal(res.status, 403);
  });

  it('T2-F8-02: Origin: null on POST /api/admin/settings returns 403', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      cookie,
      origin: null,
      body: { hero_headline: 'Null Origin Attack' },
    });
    assert.equal(res.status, 403);
  });

  it('T2-F8-03: Referer: https://evil.example/pwn (with Origin omitted) on POST /api/admin/faqs returns 403', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/faqs', {
      method: 'POST',
      cookie,
      referer: 'https://evil.example/pwn',
      body: { question: 'Q', answer: 'A' },
    });
    assert.equal(res.status, 403);
  });

  it('T2-F8-04: Sec-Fetch-Site: cross-site even with same-origin Origin header returns 403', async () => {
    const cookie = requireAuthCookie();
    const origin = new URL(BASE_URL).origin;
    const res = await request(BASE_URL, '/api/admin/reviews/rev_1', {
      method: 'DELETE',
      cookie,
      origin,
      secFetchSite: 'cross-site',
    });
    assert.equal(res.status, 403);
  });

  it('T2-F8-05: Subdomain spoof Origin: https://evil.127.0.0.1 returns 403', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/products/prod_netflix', {
      method: 'PATCH',
      cookie,
      origin: 'https://evil.127.0.0.1',
      body: { is_active: true },
    });
    assert.equal(res.status, 403);
  });

  it('T2-F8-06: Cross-origin PUT /api/admin/products never succeeds (403 or 405)', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/products', {
      method: 'PUT',
      cookie,
      origin: 'https://evil.example',
      body: validProductPayload(),
    });
    assert.ok(res.status === 403 || res.status === 405, `Expected 403/405, got ${res.status}`);
  });
});

describe('Tier 2 — F9 Boundaries: Input Validation BVA & Malformed Payloads', () => {
  it('T2-F9-01: Product price_bdt === 0 returns 400', async () => {
    const cookie = requireAuthCookie();
    const p = validProductPayload();
    p.variants[0].price_bdt = 0;
    p.starting_price_bdt = 0;
    const res = await request(BASE_URL, '/api/admin/products', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: p,
    });
    assert.equal(res.status, 400);
  });

  it('T2-F9-02: Product price_bdt -1 and -0.01 return 400', async () => {
    const cookie = requireAuthCookie();
    for (const bad of [-1, -0.01]) {
      const p = validProductPayload();
      p.variants[0].price_bdt = bad;
      p.starting_price_bdt = bad;
      const res = await request(BASE_URL, '/api/admin/products', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: p,
      });
      assert.equal(res.status, 400, `Expected 400 for price ${bad}`);
    }
  });

  it('T2-F9-03: Product price_bdt "free", null, and overflow 1e309 return 400', async () => {
    const cookie = requireAuthCookie();
    for (const bad of ['free', null, 1e309]) {
      const p = validProductPayload();
      p.variants[0].price_bdt = bad;
      const res = await request(BASE_URL, '/api/admin/products', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: p,
      });
      assert.equal(res.status, 400, `Expected 400 for price ${String(bad)}`);
    }
  });

  it('T2-F9-04: Product variant duration_months 0 or -1 returns 400', async () => {
    const cookie = requireAuthCookie();
    for (const dur of [0, -1]) {
      const p = validProductPayload();
      p.variants[0].duration_months = dur;
      const res = await request(BASE_URL, '/api/admin/products', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: p,
      });
      assert.equal(res.status, 400);
    }
  });

  it('T2-F9-05: Product with empty variants array [] returns 400', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/products', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: validProductPayload({ variants: [] }),
    });
    assert.equal(res.status, 400);
  });

  it('T2-F9-06: Product name exceeding max length (500 chars) returns 400', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/products', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: validProductPayload({ name: 'A'.repeat(500) }),
    });
    assert.equal(res.status, 400);
  });

  it('T2-F9-07: Product invalid slug (spaces / path traversal) returns 400', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/products', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: validProductPayload({ slug: '../etc/passwd' }),
    });
    assert.equal(res.status, 400);
  });

  it('T2-F9-08: PATCH /api/admin/products/[id] returns 404 for nonexistent ID and 400 for invalid ID', async () => {
    const cookie = requireAuthCookie();
    const notFound = await request(BASE_URL, '/api/admin/products/prod_does_not_exist_999', {
      method: 'PATCH',
      cookie,
      sameOrigin: true,
      body: { is_active: true },
    });
    const invalidId = await request(BASE_URL, '/api/admin/products/bad%20id%21%24', {
      method: 'PATCH',
      cookie,
      sameOrigin: true,
      body: { is_active: true },
    });
    assert.equal(notFound.status, 404);
    assert.equal(invalidId.status, 400);
  });

  it('T2-F9-09: PATCH /api/admin/orders/[id] returns 404 for missing ID and 400 for malformed JSON', async () => {
    const cookie = requireAuthCookie();
    const notFound = await request(BASE_URL, '/api/admin/orders/ord_nonexistent_999', {
      method: 'PATCH',
      cookie,
      sameOrigin: true,
      body: { status: 'delivered' },
    });
    const badJson = await request(BASE_URL, '/api/admin/orders/ord_1003', {
      method: 'PATCH',
      cookie,
      sameOrigin: true,
      body: '{bad',
    });
    assert.equal(notFound.status, 404);
    assert.equal(badJson.status, 400);
  });

  it('T2-F9-10: POST /api/admin/reviews rejects ratings 1, 3, 6, and string "5" with 400', async () => {
    const cookie = requireAuthCookie();
    for (const rating of [1, 3, 6, '5']) {
      const res = await request(BASE_URL, '/api/admin/reviews', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: {
          customer_name: 'Reviewer',
          comment: 'Valid comment text',
          rating,
        },
      });
      assert.equal(res.status, 400, `Expected 400 for rating=${String(rating)}`);
    }
  });

  it('T2-F9-11: POST /api/admin/faqs rejects sort_order <= 0 or over-length question with 400', async () => {
    const cookie = requireAuthCookie();
    const badOrder = await request(BASE_URL, '/api/admin/faqs', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: { question: 'Valid Q?', answer: 'Valid A.', sort_order: 0 },
    });
    const longQuestion = await request(BASE_URL, '/api/admin/faqs', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: { question: 'Q'.repeat(1000), answer: 'Valid A.', sort_order: 1 },
    });
    assert.equal(badOrder.status, 400);
    assert.equal(longQuestion.status, 400);
  });

  it('T2-F9-12: Malformed JSON {bad returns 400 across settings, products, reviews, faqs, and login', async () => {
    const cookie = requireAuthCookie();
    for (const ep of [
      '/api/admin/settings',
      '/api/admin/products',
      '/api/admin/reviews',
      '/api/admin/faqs',
      '/api/admin/auth/login',
    ]) {
      const res = await request(BASE_URL, ep, {
        method: 'POST',
        cookie,
        sameOrigin: true,
        ip: '203.0.113.25',
        body: '{bad',
      });
      assert.equal(res.status, 400, `Expected 400 for malformed JSON on ${ep}`);
    }
  });
});

describe('Tier 2 — F10 Boundaries: Dangerous & Obfuscated URL Vectors', () => {
  it('T2-F10-01: javascript:alert(1) rejected with 400', async () => {
    const cookie = requireAuthCookie();
    const cur = readStoreJsonSafe()?.site_settings || {};
    const res = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: { ...cur, whatsapp_url: 'javascript:alert(1)' },
    });
    assert.equal(res.status, 400);
  });

  it('T2-F10-02: Mixed-case JAVASCRIPT:alert(1) rejected with 400', async () => {
    const cookie = requireAuthCookie();
    const cur = readStoreJsonSafe()?.site_settings || {};
    const res = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: { ...cur, telegram_url: 'JAVASCRIPT:alert(1)' },
    });
    assert.equal(res.status, 400);
  });

  it('T2-F10-03: Whitespace & newline obfuscated javascript URLs rejected with 400', async () => {
    const cookie = requireAuthCookie();
    const cur = readStoreJsonSafe()?.site_settings || {};
    for (const payload of ['  javascript:alert(1)', 'java\nscript:alert(1)']) {
      const res = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { ...cur, facebook_url: payload },
      });
      assert.equal(res.status, 400);
    }
  });

  it('T2-F10-04: data:text/html,<script>alert(1)</script> rejected with 400', async () => {
    const cookie = requireAuthCookie();
    const cur = readStoreJsonSafe()?.site_settings || {};
    const res = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: { ...cur, whatsapp_url: 'data:text/html,<script>alert(1)</script>' },
    });
    assert.equal(res.status, 400);
  });

  it('T2-F10-05: vbscript:msgbox(1) rejected with 400', async () => {
    const cookie = requireAuthCookie();
    const cur = readStoreJsonSafe()?.site_settings || {};
    const res = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: { ...cur, telegram_url: 'vbscript:msgbox(1)' },
    });
    assert.equal(res.status, 400);
  });

  it('T2-F10-06: Non-HTTPS http://insecure.example rejected with 400', async () => {
    const cookie = requireAuthCookie();
    const cur = readStoreJsonSafe()?.site_settings || {};
    const res = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: { ...cur, facebook_url: 'http://insecure.example' },
    });
    assert.equal(res.status, 400);
  });
});

describe('Tier 2 — F11 Boundaries: Prototype Pollution & JSON Key Stripping', () => {
  it('T2-F11-01: Raw JSON __proto__ injection on settings is stripped from response & disk', async () => {
    const cookie = requireAuthCookie();
    const snap = captureStoreSnapshot();
    try {
      const cur = readStoreJsonSafe()?.site_settings || {};
      const rawBody = `{"hero_headline":${JSON.stringify(cur.hero_headline || 'Hero')},"hero_highlight":${JSON.stringify(cur.hero_highlight || 'Now')},"hero_subtitle":${JSON.stringify(cur.hero_subtitle || 'Sub')},"bkash_number":${JSON.stringify(cur.bkash_number || '01700000000')},"nagad_number":${JSON.stringify(cur.nagad_number || '01800000000')},"whatsapp_url":${JSON.stringify(cur.whatsapp_url || 'https://wa.me/8801700000000')},"telegram_url":${JSON.stringify(cur.telegram_url || 'https://t.me/digitalhome')},"facebook_url":${JSON.stringify(cur.facebook_url || 'https://facebook.com/digitalhome')},"__proto__":{"polluted":true},"isAdmin":true}`;
      const res = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: rawBody,
      });
      assert.equal(res.status, 200);
      assert.equal(({}).polluted, undefined);
      assert.equal(Object.hasOwn(res.json.site_settings, 'isAdmin'), false);
      const rawDisk = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'data', 'cms-store.json'), 'utf8');
      assert.equal(rawDisk.includes('"polluted"'), false);
      assert.equal(rawDisk.includes('"isAdmin"'), false);
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T2-F11-02: Raw JSON constructor.prototype injection on products is stripped', async () => {
    const cookie = requireAuthCookie();
    const snap = captureStoreSnapshot();
    try {
      const p = validProductPayload();
      const rawBody = JSON.stringify({
        ...p,
        constructor: { prototype: { pollutedProd: true } },
        extraHack: 123,
      });
      const res = await request(BASE_URL, '/api/admin/products', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: rawBody,
      });
      assert.equal(res.status, 200);
      assert.equal(Object.hasOwn(res.json.product, 'extraHack'), false);
      assert.equal(Object.hasOwn(res.json.product, 'constructor'), false);
      const rawDisk = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'data', 'cms-store.json'), 'utf8');
      assert.equal(rawDisk.includes('pollutedProd'), false);
      assert.equal(rawDisk.includes('extraHack'), false);
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T2-F11-03: Unexpected fields on reviews & faqs are stripped on disk', async () => {
    const cookie = requireAuthCookie();
    const snap = captureStoreSnapshot();
    try {
      const r1 = await request(BASE_URL, '/api/admin/reviews', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { customer_name: 'A', comment: 'Good', rating: 5, extraHack: 123, isAdmin: true },
      });
      const r2 = await request(BASE_URL, '/api/admin/faqs', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { question: 'Q?', answer: 'A.', sort_order: 50, extraHack: 123, isAdmin: true },
      });
      assert.equal(r1.status, 200);
      assert.equal(r2.status, 200);
      const rawDisk = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'data', 'cms-store.json'), 'utf8');
      assert.equal(rawDisk.includes('extraHack'), false);
      assert.equal(rawDisk.includes('"isAdmin"'), false);
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T2-F11-04: POST /api/admin/settings forces id to "default" even if overridden', async () => {
    const cookie = requireAuthCookie();
    const snap = captureStoreSnapshot();
    try {
      const cur = readStoreJsonSafe()?.site_settings || {};
      const res = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: { ...cur, id: 'hacked_id' },
      });
      assert.equal(res.status, 200);
      assert.equal(res.json.site_settings.id, 'default');
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T2-F11-05: Empty/corrupt POST /api/admin/settings leaves cms-store.json untouched', async () => {
    const cookie = requireAuthCookie();
    const before = captureStoreSnapshot();
    const res = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: '',
    });
    assert.equal(res.status, 400);
    const after = captureStoreSnapshot();
    assert.equal(after.sha256, before.sha256);
  });
});

describe('Tier 2 — F12 & F13 Boundaries: Headers on Edge Routes & .gitignore Boundaries', () => {
  it('T2-F12-01: Unknown route /nonexistent-boundary-404 still includes security headers & no X-Powered-By', async () => {
    const res = await request(BASE_URL, '/nonexistent-boundary-404');
    assert.equal(res.headers.get('x-frame-options')?.toUpperCase(), 'DENY');
    assert.equal(res.headers.get('x-content-type-options')?.toLowerCase(), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  it('T2-F12-02: CSP enforces frame-ancestors none, object-src none, and base-uri self on /products/netflix-premium', async () => {
    const res = await request(BASE_URL, '/products/netflix-premium');
    const csp = res.headers.get('content-security-policy') || '';
    assert.match(csp, /frame-ancestors\s+'none'/i);
    assert.match(csp, /object-src\s+'none'/i);
    assert.match(csp, /base-uri\s+'self'/i);
  });

  it('T2-F12-03: next.config.ts explicitly sets poweredByHeader: false', () => {
    const cfg = fs.readFileSync(path.join(PROJECT_ROOT, 'next.config.ts'), 'utf8');
    assert.match(cfg, /poweredByHeader\s*:\s*false/);
  });

  it('T2-F13-01: .gitignore has no negation un-ignoring .env.local or cms-store.json', () => {
    const lines = fs
      .readFileSync(path.join(PROJECT_ROOT, '.gitignore'), 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim());
    assert.equal(lines.includes('!.env.local'), false);
    assert.equal(lines.includes('!backend/data/cms-store.json'), false);
  });

  it('T2-F13-02: .gitignore ignores .env*.local and backend/data/cms-store.json', () => {
    const lines = fs
      .readFileSync(path.join(PROJECT_ROOT, '.gitignore'), 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim());
    assert.ok(lines.includes('.env*.local'));
    assert.ok(lines.includes('backend/data/cms-store.json'));
  });
});
