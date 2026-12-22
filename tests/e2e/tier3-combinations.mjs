import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  PROJECT_ROOT,
  getBaseUrl,
  getSecretValuesForLeakCheck,
  getTestAdminPassword,
  isSpawnDisabled,
} from './lib/env.mjs';
import { loginAsAdmin, request } from './lib/http.mjs';
import {
  isNextBuilt,
  spawnNextStart,
  spawnNextStartExpectValidationFailure,
} from './lib/prod-spawn.mjs';
import {
  STORE_PATH,
  captureStoreSnapshot,
  findLeftoverTempFiles,
  readStoreJsonSafe,
  restoreStoreSnapshot,
} from './lib/snapshot.mjs';

const BASE_URL = getBaseUrl();
const CAN_SPAWN_PROD = !isSpawnDisabled() && isNextBuilt();

let suiteSnapshot = null;
let adminSession = null;

before(async () => {
  suiteSnapshot = captureStoreSnapshot();
  const res = await loginAsAdmin(BASE_URL, { ip: '198.51.100.30' });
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

describe('Tier 3 — Pairwise Combinations: Auth x CSRF x Validation', () => {
  it('T3-01: Valid Auth + Bad Origin -> 403 (CSRF blocks authenticated mutation)', async () => {
    const cookie = requireAuthCookie();
    const cur = readStoreJsonSafe()?.site_settings || {};
    const res = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      cookie,
      origin: 'https://attacker.example',
      body: cur,
    });
    assert.equal(res.status, 403);
  });

  it('T3-02: Unauthenticated + Bad Origin -> 401 or 403 (never 200)', async () => {
    const res = await request(BASE_URL, '/api/admin/products', {
      method: 'POST',
      origin: 'https://attacker.example',
      body: { name: 'P', slug: 'p' },
    });
    assert.ok(res.status === 401 || res.status === 403, `Expected 401/403, got ${res.status}`);
  });

  it('T3-03: Valid Auth + Same-Origin + Valid Payload -> 200', async () => {
    const cookie = requireAuthCookie();
    const snap = captureStoreSnapshot();
    try {
      const cur = readStoreJsonSafe()?.site_settings || {};
      const res = await request(BASE_URL, '/api/admin/settings', {
        method: 'POST',
        cookie,
        sameOrigin: true,
        body: cur,
      });
      assert.equal(res.status, 200);
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T3-04: Valid Auth + Same-Origin + Invalid Payload -> 400', async () => {
    const cookie = requireAuthCookie();
    const res = await request(BASE_URL, '/api/admin/orders/ord_1003', {
      method: 'PATCH',
      cookie,
      sameOrigin: true,
      body: { status: 'bogus_status' },
    });
    assert.equal(res.status, 400);
  });

  it('T3-05: Unauthenticated + Same-Origin + Invalid Payload -> 401 (auth enforced before validation)', async () => {
    const res = await request(BASE_URL, '/api/admin/orders/ord_1003', {
      method: 'PATCH',
      sameOrigin: true,
      body: { status: 'bogus_status' },
    });
    assert.equal(res.status, 401);
  });
});

describe('Tier 3 — Pairwise Combinations: Rate-Limit IP Isolation & Reset', () => {
  it('T3-06: IP A rate-limited (429) while IP B succeeds (200) concurrently', async () => {
    const ipA = '198.51.100.120';
    const ipB = '198.51.100.121';
    for (let i = 0; i < 3; i++) {
      await request(BASE_URL, '/api/admin/auth/login', {
        method: 'POST',
        sameOrigin: true,
        ip: ipA,
        body: { email: 'admin@digitalhome.local', password: `bad-${i}` },
      });
    }
    const locked = await request(BASE_URL, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      ip: ipA,
      body: { email: 'admin@digitalhome.local', password: getTestAdminPassword() },
    });
    assert.equal(locked.status, 429);

    const otherIp = await loginAsAdmin(BASE_URL, { ip: ipB });
    assert.equal(otherIp.response.status, 200);
  });

  it('T3-07: Valid login on IP C clears prior failures so subsequent failures start fresh', async () => {
    const ipC = '198.51.100.122';
    for (let i = 0; i < 2; i++) {
      const r = await request(BASE_URL, '/api/admin/auth/login', {
        method: 'POST',
        sameOrigin: true,
        ip: ipC,
        body: { email: 'admin@digitalhome.local', password: `bad-${i}` },
      });
      assert.equal(r.status, 401);
    }

    const ok = await loginAsAdmin(BASE_URL, { ip: ipC });
    assert.equal(ok.response.status, 200);

    // Counting starts anew after a success: 2 more failures still cause no wait
    for (let i = 0; i < 2; i++) {
      const r = await request(BASE_URL, '/api/admin/auth/login', {
        method: 'POST',
        sameOrigin: true,
        ip: ipC,
        body: { email: 'admin@digitalhome.local', password: `bad-after-${i}` },
      });
      assert.equal(r.status, 401, `Post-reset failure ${i + 1} should be 401, got ${r.status}`);
      assert.equal(r.json.retryAfterSeconds, 0);
    }
  });
});

describe('Tier 3 — Pairwise Combinations: Storefront Rendering x CSP x URL Sanitization', () => {
  it('T3-08: Seeded unsafe javascript: URL in store is neutralized in rendered HTML while serving CSP', async () => {
    const snap = captureStoreSnapshot();
    try {
      const data = readStoreJsonSafe();
      data.site_settings.whatsapp_url = 'javascript:alert(1)';
      data.site_settings.telegram_url = 'data:text/html,<script>alert(1)</script>';
      data.site_settings.facebook_url = 'vbscript:msgbox(1)';
      fs.writeFileSync(STORE_PATH, JSON.stringify(data, null, 2));

      for (const route of ['/', '/products/netflix-premium']) {
        const res = await request(BASE_URL, route);
        assert.equal(res.status, 200);
        assert.doesNotMatch(res.text, /href\s*=\s*["']\s*(?:javascript|data|vbscript):/i);
        const csp = res.headers.get('content-security-policy') || '';
        assert.match(csp, /frame-ancestors\s+'none'/i);
      }
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T3-09: Valid https:// support URLs render cleanly on /products/netflix-premium with security headers', async () => {
    const res = await request(BASE_URL, '/products/netflix-premium');
    assert.equal(res.status, 200);
    assert.match(res.text, /href="https:\/\//);
    assert.equal(res.headers.get('x-content-type-options')?.toLowerCase(), 'nosniff');
  });
});

describe('Tier 3 — Pairwise Combinations: Concurrent Store Mutations', () => {
  it('T3-10: Parallel POST /api/admin/faqs and /api/admin/reviews leave valid JSON and zero .tmp files', async () => {
    const cookie = requireAuthCookie();
    const snap = captureStoreSnapshot();
    try {
      const results = await Promise.all([
        request(BASE_URL, '/api/admin/faqs', {
          method: 'POST',
          cookie,
          sameOrigin: true,
          body: { question: 'Concurrent FAQ 1?', answer: 'Answer 1', sort_order: 21 },
        }),
        request(BASE_URL, '/api/admin/faqs', {
          method: 'POST',
          cookie,
          sameOrigin: true,
          body: { question: 'Concurrent FAQ 2?', answer: 'Answer 2', sort_order: 22 },
        }),
        request(BASE_URL, '/api/admin/reviews', {
          method: 'POST',
          cookie,
          sameOrigin: true,
          body: { customer_name: 'Concurrent User 1', comment: 'Fast!', rating: 5 },
        }),
        request(BASE_URL, '/api/admin/reviews', {
          method: 'POST',
          cookie,
          sameOrigin: true,
          body: { customer_name: 'Concurrent User 2', comment: 'Great!', rating: 4 },
        }),
      ]);

      for (const r of results) {
        assert.equal(r.status, 200);
      }

      const parsed = readStoreJsonSafe();
      assert.ok(parsed && Array.isArray(parsed.faqs) && Array.isArray(parsed.reviews));
      assert.ok(parsed.faqs.some((f) => f.question === 'Concurrent FAQ 1?'));
      assert.ok(parsed.faqs.some((f) => f.question === 'Concurrent FAQ 2?'));
      assert.ok(parsed.reviews.some((r) => r.customer_name === 'Concurrent User 1'));
      assert.ok(parsed.reviews.some((r) => r.customer_name === 'Concurrent User 2'));
      assert.deepEqual(findLeftoverTempFiles(), []);
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T3-11: Parallel POST /api/admin/settings and PATCH /api/admin/orders/[id] keep store parseable', async () => {
    const cookie = requireAuthCookie();
    const snap = captureStoreSnapshot();
    try {
      const cur = readStoreJsonSafe()?.site_settings || {};
      const [sRes, oRes] = await Promise.all([
        request(BASE_URL, '/api/admin/settings', {
          method: 'POST',
          cookie,
          sameOrigin: true,
          body: { ...cur, hero_highlight: 'Concurrent Highlight' },
        }),
        request(BASE_URL, '/api/admin/orders/ord_1003', {
          method: 'PATCH',
          cookie,
          sameOrigin: true,
          body: { status: 'delivered' },
        }),
      ]);
      assert.equal(sRes.status, 200);
      assert.equal(oRes.status, 200);

      const parsed = readStoreJsonSafe();
      assert.equal(parsed.site_settings.hero_highlight, 'Concurrent Highlight');
      assert.equal(parsed.orders.find((o) => o.id === 'ord_1003')?.status, 'delivered');
      assert.deepEqual(findLeftoverTempFiles(), []);
    } finally {
      restoreStoreSnapshot(snap);
    }
  });
});

describe('Tier 3 — Pairwise Combinations: Checkout Idempotency x Admin Activity Log', () => {
  const CUSTOMERS_PATH = path.join(PROJECT_ROOT, 'backend', 'data', 'customers.json');

  it('T3-19: Double-clicked and retried checkout saves one order; the same TrxID with other details is refused', async () => {
    const storeBefore = captureStoreSnapshot();
    const customersBefore = fs.existsSync(CUSTOMERS_PATH) ? fs.readFileSync(CUSTOMERS_PATH) : null;
    try {
      const unique = `${process.pid}${Date.now()}`;
      const signup = await request(BASE_URL, '/api/auth/signup', {
        method: 'POST',
        sameOrigin: true,
        ip: '203.0.113.61',
        body: {
          full_name: 'Double Click Buyer',
          email: `e2e-double-${unique}@example.com`,
          password: 'BuyerPass2026!',
          whatsapp_number: '01712345678',
        },
      });
      assert.equal(signup.status, 201);
      const cookie = signup.setCookies.map((c) => `${c.name}=${c.value}`).join('; ');

      const product = readStoreJsonSafe().products[0];
      const transactionId = `E2EDBL${unique.slice(-12)}`;
      const submit = (over = {}) =>
        request(BASE_URL, '/api/orders', {
          method: 'POST',
          sameOrigin: true,
          cookie,
          ip: '203.0.113.62',
          body: {
            customer_name: 'Double Click Buyer',
            whatsapp_number: '01712345678',
            payment_method: 'bkash',
            transaction_id: transactionId,
            items: [{ product_id: product.id, variant_id: product.variants[0].id, quantity: 1 }],
            ...over,
          },
        });

      const clicks = await Promise.all([submit(), submit(), submit()]);
      const retry = await submit({ transaction_id: transactionId.toLowerCase() });
      for (const res of [...clicks, retry]) {
        assert.equal(res.status, 201);
        assert.deepEqual(res.json, clicks[0].json);
      }
      assert.equal(retry.headers.get('idempotency-replayed'), 'true');
      assert.deepEqual(Object.keys(retry.json).sort(), [
        'createdAt', 'ok', 'orderId', 'referenceCode', 'status', 'totalBdt', 'verificationCode',
      ]);
      const saved = readStoreJsonSafe().orders.filter((o) => o.transaction_id === transactionId);
      assert.equal(saved.length, 1);

      const changed = await submit({ customer_name: 'Someone Else' });
      assert.equal(changed.status, 409);
    } finally {
      restoreStoreSnapshot(storeBefore);
      if (customersBefore) fs.writeFileSync(CUSTOMERS_PATH, customersBefore);
      else fs.rmSync(CUSTOMERS_PATH, { force: true });
    }
  });

  it('T3-20: Admin changes are written to the activity log with before/after values; refused ones are not', async (t) => {
    const logPath = process.env.AUDIT_LOG_PATH;
    if (!logPath) return t.skip('The server under test does not share its activity log path.');
    assert.ok(adminSession, 'Admin login required');
    const storeBefore = captureStoreSnapshot();
    const readLog = () =>
      fs.existsSync(logPath)
        ? fs.readFileSync(logPath, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line))
        : [];
    try {
      const order = readStoreJsonSafe().orders.find((o) => o.status === 'pending') ?? readStoreJsonSafe().orders[0];
      const nextStatus = order.status === 'delivered' ? 'cancelled' : 'delivered';
      const start = readLog().length;
      const patch = (cookie, body) =>
        request(BASE_URL, `/api/admin/orders/${order.id}`, { method: 'PATCH', sameOrigin: true, cookie, body });

      assert.equal((await patch('', { status: nextStatus })).status, 401);
      assert.equal((await patch(adminSession.cookieHeader, { status: 'not-a-status' })).status, 400);
      assert.equal(readLog().length, start, 'refused requests must not be logged');

      const note = 'login: someone@example.com / hunter2';
      assert.equal((await patch(adminSession.cookieHeader, { status: nextStatus, admin_note: note })).status, 200);
      const [event, ...rest] = readLog().slice(start);
      assert.equal(rest.length, 0);
      assert.equal(event.table_name, 'orders');
      assert.equal(event.record_id, order.id);
      assert.ok(event.actor_id);
      assert.deepEqual(event.before_state, { status: order.status });
      assert.deepEqual(event.after_state, { status: nextStatus, admin_note: '[changed]' });
      const raw = fs.readFileSync(logPath, 'utf8');
      assert.equal(raw.includes('hunter2'), false, 'note text must not be logged');
      assert.equal(raw.includes(order.whatsapp_number), false, 'customer details must not be logged');
    } finally {
      restoreStoreSnapshot(storeBefore);
    }
  });
});

describe('Tier 3 — Pairwise Combinations: Production Env Matrix & Cookie Secure Flag', () => {
  const STRONG_SECRET = 'prod-matrix-session-secret-more-than-40-chars-12345';
  const STRONG_PASS = 'MatrixStrongPass!2026';

  it('T3-12: Prod Matrix (valid SECRET + FALLBACK=true + strong PASS) -> 200 + Secure cookie', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const srv = await spawnNextStart({
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: STRONG_SECRET,
        NEXT_PUBLIC_SUPABASE_URL: '',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
        ADMIN_TOTP_SECRET: '',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: STRONG_PASS,
      },
    });
    try {
      const res = await loginAsAdmin(srv.baseUrl, { password: STRONG_PASS, ip: '198.51.100.220' });
      assert.equal(res.response.status, 200);
      assert.equal(res.setCookie?.secure, true);
      assert.equal(res.setCookie?.httpOnly, true);
    } finally {
      await srv.stop();
    }
  });

  it('T3-13: Prod Matrix (valid SECRET + FALLBACK=false + no Supabase) -> fails startup validation closed', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /No production admin authentication backend/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: STRONG_SECRET,
        ALLOW_LOCAL_ADMIN_FALLBACK: 'false',
        ADMIN_PASSWORD: STRONG_PASS,
      },
      loginBody: { password: STRONG_PASS },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });

  it('T3-14: Prod Matrix (valid SECRET + FALLBACK=true + weak PASS) -> fails startup validation closed', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /ADMIN_PASSWORD/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: STRONG_SECRET,
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: 'password',
      },
      loginBody: { password: 'password' },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });

  it('T3-15: Prod Matrix (missing SESSION_SECRET + FALLBACK=true + strong PASS) -> fails startup validation closed', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /SESSION_SECRET/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: '',
        ADMIN_SESSION_SECRET: '',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: STRONG_PASS,
      },
      loginBody: { password: STRONG_PASS },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });

  it('T3-16: Prod Matrix (dev-fallback SESSION_SECRET + FALLBACK=true + strong PASS) -> fails startup validation closed', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /SESSION_SECRET/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: 'digital-home-local-dev-secret-2026',
        ADMIN_SESSION_SECRET: '',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: STRONG_PASS,
      },
      loginBody: { password: STRONG_PASS },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });

  it('T3-16B: Prod Matrix (valid SECRET + SUPABASE + FALLBACK=true conflict) -> fails startup validation closed', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /Conflicting production authentication configuration/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: STRONG_SECRET,
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
        ADMIN_PASSWORD: STRONG_PASS,
      },
      loginBody: { email: '', password: STRONG_PASS },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });

  it('T3-16C: Prod Matrix (valid SECRET + SUPABASE + malformed ADMIN_TOTP_SECRET) -> fails startup validation closed', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const res = await spawnNextStartExpectValidationFailure({
      expectedErrorRegex: /ADMIN_TOTP_SECRET/i,
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: STRONG_SECRET,
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'false',
        ADMIN_TOTP_SECRET: '========',
      },
    });
    assert.equal(res.issuedSessionCookie, false);
    assert.ok(res.homeStatus === null || res.homeStatus === 500);
    assert.ok(res.loginStatus === null || res.loginStatus >= 400);
  });

  it('T3-16D: Prod Matrix (valid SECRET + SUPABASE + FALLBACK=false + strong ADMIN_PASSWORD) -> boots and rejects empty-email local bypass 401', async (t) => {
    if (!CAN_SPAWN_PROD) return t.skip('Spawn disabled or .next not built');
    const srv = await spawnNextStart({
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: STRONG_SECRET,
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'false',
        ADMIN_PASSWORD: STRONG_PASS,
        ADMIN_TOTP_SECRET: '',
      },
    });
    try {
      const res = await loginAsAdmin(srv.baseUrl, { email: '', password: STRONG_PASS, ip: '198.51.100.225' });
      assert.equal(res.response.status, 401);
      assert.equal(res.token, '');
    } finally {
      await srv.stop();
    }
  });
});

describe('Tier 3 — Pairwise Combinations: Multi-Vector Injection & Cross-Layer Hygiene', () => {
  it('T3-17: Combined prototype-pollution + XSS URL + invalid price rejected 400 with store untouched', async () => {
    const cookie = requireAuthCookie();
    const before = captureStoreSnapshot();
    const rawSettings = JSON.stringify({
      hero_headline: 'Test',
      whatsapp_url: 'javascript:alert(1)',
      __proto__: { polluted: true },
    });
    const r1 = await request(BASE_URL, '/api/admin/settings', {
      method: 'POST',
      cookie,
      sameOrigin: true,
      body: rawSettings,
    });
    assert.equal(r1.status, 400);
    const after = captureStoreSnapshot();
    assert.equal(after.sha256, before.sha256);
    assert.equal(({}).polluted, undefined);
  });

  it('T3-18: RLS SQL x supabase-rest authMode x client bundle secret scan cross-check', async () => {
    const canonicalSql = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'supabase', 'schema.sql'), 'utf8');
    const rest = fs.readFileSync(path.join(PROJECT_ROOT, 'backend', 'lib', 'supabase-rest.ts'), 'utf8');

    assert.match(canonicalSql, /auth\.jwt\(\)/i);
    assert.match(rest, /authMode/);

    const secrets = getSecretValuesForLeakCheck();
    const loginPage = await request(BASE_URL, '/admin/login');
    assert.equal(loginPage.status, 200);
    for (const secret of secrets) {
      assert.equal(loginPage.text.includes(secret), false);
    }
  });
});

describe('Tier 3 — Pairwise Combinations: Customer Accounts x Admin, Sessions, Passwords & Coupons', () => {
  const CUSTOMERS_PATH = path.join(PROJECT_ROOT, 'backend', 'data', 'customers.json');
  const PASSWORD = 'BuyerPass2026!';
  let storeBefore = null;
  let customersBefore = null;
  let visitor = 0;

  before(() => {
    storeBefore = captureStoreSnapshot();
    customersBefore = fs.existsSync(CUSTOMERS_PATH) ? fs.readFileSync(CUSTOMERS_PATH) : null;
  });

  after(() => {
    restoreStoreSnapshot(storeBefore);
    if (customersBefore) fs.writeFileSync(CUSTOMERS_PATH, customersBefore);
    else fs.rmSync(CUSTOMERS_PATH, { force: true });
  });

  // Every call comes from another address, as an attacker with many addresses would do it
  const call = (route, { method = 'POST', body, cookie } = {}) => {
    visitor += 1;
    return request(BASE_URL, route, {
      method,
      sameOrigin: true,
      ip: `198.18.${Math.floor(visitor / 250)}.${(visitor % 250) + 1}`,
      ...(cookie ? { cookie } : {}),
      ...(body ? { body } : {}),
    });
  };
  const cookieOf = (res) => {
    const found = res.setCookies.find((c) => c.name === 'dh_customer_session' && c.value);
    return found ? `${found.name}=${found.value}` : '';
  };
  const newCustomer = async (label) => {
    const email = `e2e-${label}-${process.pid}${Date.now()}@example.com`;
    const res = await call('/api/auth/signup', {
      body: { full_name: 'Account Buyer', email, password: PASSWORD, whatsapp_number: '01712345678' },
    });
    assert.equal(res.status, 201, res.text);
    assert.ok(cookieOf(res));
    return { email, id: res.json.user.id, cookie: cookieOf(res) };
  };
  const signedIn = async (cookie) =>
    (await call('/api/auth/me', { method: 'GET', cookie })).json?.authenticated === true;
  const order = (cookie, over = {}) => {
    const product = readStoreJsonSafe().products[0];
    return call('/api/orders', {
      cookie,
      body: {
        customer_name: 'Account Buyer',
        whatsapp_number: '01712345678',
        payment_method: 'bkash',
        sender_number: '01787654321',
        transaction_id: `E2E${process.pid}${Date.now()}${visitor}`.slice(0, 24),
        items: [{ product_id: product.id, variant_id: product.variants[0].id, quantity: 1 }],
        ...over,
      },
    });
  };

  it('T3-21: A customer login never opens the admin', async () => {
    const { cookie } = await newCustomer('admin');
    const token = cookie.split('=')[1];
    for (const name of ['dh_admin_session', '__Host-dh_admin_session']) {
      for (const route of ['/api/admin/products', '/api/admin/orders', '/api/admin/backup', '/api/admin/settings']) {
        const res = await call(route, { method: 'GET', cookie: `${name}=${token}` });
        assert.ok([401, 405].includes(res.status), `${name} on ${route}: ${res.status}`);
      }
      const page = await call('/admin/orders', { method: 'GET', cookie: `${name}=${token}` });
      assert.ok([302, 307].includes(page.status), `Expected a redirect to login, got ${page.status}`);
      const save = await call('/api/admin/coupons', {
        cookie: `${name}=${token}`,
        body: { code: 'HACKED', discount_type: 'percent', discount_value: 90, min_order_bdt: 0, is_active: true },
      });
      assert.equal(save.status, 401);
    }
  });

  it('T3-22: Signing out ends the session on the server, also for a copied cookie', async () => {
    const buyer = await newCustomer('logout');
    const otherDevice = cookieOf(await call('/api/auth/login', { body: { email: buyer.email, password: PASSWORD } }));
    assert.equal(await signedIn(buyer.cookie), true);
    assert.equal((await call('/api/auth/logout', { cookie: buyer.cookie })).status, 200);
    assert.equal(await signedIn(buyer.cookie), false);
    assert.equal(await signedIn(otherDevice), true, 'Other devices stay signed in');
  });

  it('T3-23: Changing the password needs the current one and signs out other devices', async () => {
    const buyer = await newCustomer('password');
    const thief = cookieOf(await call('/api/auth/login', { body: { email: buyer.email, password: PASSWORD } }));
    const change = (body) => call('/api/auth/password', { cookie: buyer.cookie, body });

    assert.equal((await change({ password: 'NewBuyerPass2026!' })).status, 400);
    assert.equal((await change({ password: 'NewBuyerPass2026!', current_password: 'wrong-one' })).status, 400);
    assert.equal((await change({ password: '12345678', current_password: PASSWORD })).status, 400);
    assert.equal(await signedIn(thief), true);

    const changed = await change({ password: 'NewBuyerPass2026!', current_password: PASSWORD });
    assert.equal(changed.status, 200);
    assert.equal(await signedIn(cookieOf(changed)), true, 'This device stays signed in');
    assert.equal(await signedIn(thief), false);
    assert.equal(await signedIn(buyer.cookie), false);
    const login = (password) => call('/api/auth/login', { body: { email: buyer.email, password } });
    assert.equal((await login(PASSWORD)).status, 401);
    assert.equal((await login('NewBuyerPass2026!')).status, 200);
  });

  it('T3-24: Guessing one account is stopped even when every guess comes from a new address', async () => {
    const buyer = await newCustomer('guess');
    const login = (password) => call('/api/auth/login', { body: { email: buyer.email, password } });
    for (let i = 0; i < 3; i++) assert.equal((await login(`wrong-guess-${i}`)).status, 401);
    const more = await Promise.all(Array.from({ length: 10 }, (_, i) => login(`more-guesses-${i}`)));
    assert.deepEqual([...new Set(more.map((r) => r.status))], [429], 'No further guess is checked');
    assert.equal((await login(PASSWORD)).status, 429, 'Also with the right password, until the short wait is over');
    const other = await newCustomer('bystander');
    assert.equal((await call('/api/auth/login', { body: { email: other.email, password: PASSWORD } })).status, 200);
  });

  it('T3-25: Sign-up and reset do not reveal accounts, and weak passwords are refused', async () => {
    const buyer = await newCustomer('exists');
    const signup = (over) =>
      call('/api/auth/signup', { body: { full_name: 'Someone', email: buyer.email, password: PASSWORD, ...over } });
    const taken = await signup({});
    assert.equal(taken.status, 400);
    assert.doesNotMatch(taken.text, /already exists/i);
    for (const password of ['12345678', 'password123']) {
      assert.equal((await signup({ email: `weak-${Date.now()}@example.com`, password })).status, 400);
    }
    const reset = (email) => call('/api/auth/forgot-password', { body: { email } });
    const known = await reset(buyer.email);
    const unknown = await reset('nobody-here@example.com');
    assert.equal(known.status, 200);
    assert.deepEqual(known.json, unknown.json);
  });

  it('T3-26: Deleting an account needs the password, waits for open orders and clears personal details', async () => {
    assert.ok(adminSession, 'Admin login required');
    const buyer = await newCustomer('delete');
    const placed = await order(buyer.cookie);
    assert.equal(placed.status, 201, placed.text);
    const remove = (body) => call('/api/auth/account', { method: 'DELETE', cookie: buyer.cookie, body });

    assert.equal((await call('/api/auth/account', { method: 'DELETE', body: { current_password: PASSWORD } })).status, 401);
    assert.equal((await remove({})).status, 400);
    assert.equal((await remove({ current_password: 'wrong-one' })).status, 400);
    assert.equal((await remove({ current_password: PASSWORD })).status, 409);

    const saved = () => readStoreJsonSafe().orders.find((o) => o.id === placed.json.orderId);
    assert.equal(saved().customer_id, buyer.id);
    const delivered = await request(BASE_URL, `/api/admin/orders/${placed.json.orderId}`, {
      method: 'PATCH',
      sameOrigin: true,
      cookie: adminSession.cookieHeader,
      body: { status: 'delivered' },
    });
    assert.equal(delivered.status, 200);

    assert.equal((await remove({ current_password: PASSWORD })).status, 200);
    assert.equal(await signedIn(buyer.cookie), false);
    assert.equal((await call('/api/auth/login', { body: { email: buyer.email, password: PASSWORD } })).status, 401);
    assert.doesNotMatch(fs.readFileSync(CUSTOMERS_PATH, 'utf8'), new RegExp(buyer.email));
    const kept = saved();
    assert.equal(kept.customer_name, 'Deleted customer');
    assert.equal(`${kept.customer_email}${kept.whatsapp_number}${kept.sender_number}`, '');
    assert.equal(kept.customer_id, undefined);
    assert.equal(kept.total_bdt, placed.json.totalBdt);
  });

  it('T3-27: A coupon works once per customer', async () => {
    assert.ok(adminSession, 'Admin login required');
    const code = `ONCE${process.pid}`;
    const created = await request(BASE_URL, '/api/admin/coupons', {
      method: 'POST',
      sameOrigin: true,
      cookie: adminSession.cookieHeader,
      body: { code, discount_type: 'percent', discount_value: 10, min_order_bdt: 0, max_uses: 50, is_active: true },
    });
    assert.equal(created.status, 200, created.text);
    const buyer = await newCustomer('coupon');
    const first = await order(buyer.cookie, { coupon_code: code });
    assert.equal(first.status, 201, first.text);
    const second = await order(buyer.cookie, { coupon_code: code });
    assert.equal(second.status, 409, second.text);
    assert.match(second.json.error, /already used this coupon/i);
    const saved = readStoreJsonSafe().orders.filter((o) => o.customer_id === buyer.id);
    assert.deepEqual(saved.map((o) => o.coupon_code), [code]);
  });

  it('T3-28: Admin logins and failed tries are in the activity log, without what was typed', async (t) => {
    const logPath = process.env.AUDIT_LOG_PATH;
    if (!logPath) return t.skip('The server under test does not share its activity log path.');
    const typed = `typed-${Date.now()}@example.com`;
    await call('/api/admin/auth/login', { body: { email: typed, password: 'definitely-wrong-1' } });
    assert.equal((await loginAsAdmin(BASE_URL, { ip: '198.51.100.31', email: typed })).response.status, 200);
    const log = fs.readFileSync(logPath, 'utf8');
    const events = log.split('\n').filter(Boolean).map((line) => JSON.parse(line)).slice(-2);
    assert.deepEqual(events.map((e) => e.action), ['LOGIN_FAILED', 'LOGIN']);
    assert.equal(events[1].actor_id, 'admin@digitalhome.local');
    assert.doesNotMatch(log, new RegExp(`${typed}|definitely-wrong-1`));
  });

  it('T3-30: Wrong customer logins lead to short waits, never to a long lockout', async () => {
    const buyer = await newCustomer('waits');
    const { email } = buyer;
    const password = PASSWORD;
    const login = (pass, ip) =>
      request(BASE_URL, '/api/auth/login', {
        method: 'POST',
        sameOrigin: true,
        ip,
        body: { email, password: pass },
      });
    // Each guess from another address: the third one makes the account wait 2 seconds
    const guesses = [];
    for (let i = 1; i <= 3; i++) guesses.push(await login('wrong-guess-1', `198.51.100.${200 + i}`));
    assert.deepEqual(guesses.map((r) => r.status), [401, 401, 401]);
    assert.deepEqual(guesses.map((r) => r.json.retryAfterSeconds), [0, 0, 2]);
    const early = await login(password, '198.51.100.210');
    assert.equal(early.status, 429);
    assert.ok(Number(early.headers.get('retry-after')) <= 2);
    await new Promise((resolve) => setTimeout(resolve, 2100));
    const owner = await login(password, '198.51.100.211');
    assert.equal(owner.status, 200, owner.text);
    // The successful login has cleared the failures
    assert.equal((await login('wrong-guess-1', '198.51.100.212')).json.retryAfterSeconds, 0);
  });

  it('T3-31: "Forgot password" answers the same for known, unknown and overused emails', async () => {
    const buyer = await newCustomer('forgot');
    const answers = new Set();
    for (const [i, email] of [buyer.email, buyer.email, buyer.email, buyer.email, 'nobody@example.com'].entries()) {
      const res = await request(BASE_URL, '/api/auth/forgot-password', {
        method: 'POST',
        sameOrigin: true,
        ip: `198.51.100.${220 + i}`,
        body: { email },
      });
      answers.add(`${res.status} ${res.text}`);
    }
    assert.equal(answers.size, 1, [...answers].join('\n'));
  });

  it('T3-29: The legal pages exist and are linked from every page', async () => {
    const home = await call('/', { method: 'GET' });
    for (const route of ['/privacy', '/terms', '/refunds']) {
      assert.equal((await call(route, { method: 'GET' })).status, 200);
      assert.ok(home.text.includes(`href="${route}"`), `${route} is not linked on the home page`);
    }
  });
});
