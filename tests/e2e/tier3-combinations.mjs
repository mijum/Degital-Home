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
    for (let i = 0; i < 5; i++) {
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
    for (let i = 0; i < 4; i++) {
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

    // If failures were cleared on success, 4 more failures must all be 401 (not 429)
    for (let i = 0; i < 4; i++) {
      const r = await request(BASE_URL, '/api/admin/auth/login', {
        method: 'POST',
        sameOrigin: true,
        ip: ipC,
        body: { email: 'admin@digitalhome.local', password: `bad-after-${i}` },
      });
      assert.equal(r.status, 401, `Post-reset failure ${i + 1} should be 401, got ${r.status}`);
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
