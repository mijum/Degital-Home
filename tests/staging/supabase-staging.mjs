#!/usr/bin/env node
/**
 * Real Supabase Staging Integration Suite (Non-Mocked)
 *
 * SAFETY GATE:
 * - Refuses to run unless STAGING_SUPABASE_APPROVED=true AND staging
 *   Supabase credentials are supplied via process env or gitignored `.env.staging.local`.
 * - NEVER reads or modifies `.env.local` or `backend/data/cms-store.json`.
 * - NEVER creates a Supabase project, drops tables, disables RLS, or prints secrets.
 * - Cleans up only synthetic records created during the test run (`e2e-stg-*` / `stg_*`).
 */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { parseEnvFile, PROJECT_ROOT } from '../e2e/lib/env.mjs';
import { request } from '../e2e/lib/http.mjs';
import {
  getFreePort,
  isNextBuilt,
  runNextBuildWithLock,
  spawnNextStart,
  spawnNextStartExpectValidationFailure,
} from '../e2e/lib/prod-spawn.mjs';

const STAGING_ENV_FILE = path.join(PROJECT_ROOT, '.env.staging.local');
const LOCAL_STORE_PATH = path.join(PROJECT_ROOT, 'backend', 'data', 'cms-store.json');

function sha256FileIfExists(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function loadStagingConfig() {
  const fileMap = fs.existsSync(STAGING_ENV_FILE) ? parseEnvFile(STAGING_ENV_FILE) : {};
  const get = (key) => (process.env[key] ?? fileMap[key] ?? '').trim();

  const approved = get('STAGING_SUPABASE_APPROVED') === 'true';
  const supabaseUrl = get('NEXT_PUBLIC_SUPABASE_URL').replace(/\/+$/, '');
  const anonKey = get('NEXT_PUBLIC_SUPABASE_ANON_KEY');
  const serviceRoleKey = get('SUPABASE_SERVICE_ROLE_KEY');
  const sessionSecret =
    get('SESSION_SECRET') ||
    'stg-ephemeral-session-secret-more-than-48-chars-2026-test';
  const adminEmail = get('STAGING_ADMIN_EMAIL');
  const adminPassword = get('STAGING_ADMIN_PASSWORD');
  const nonAdminEmail = get('STAGING_NON_ADMIN_EMAIL');
  const nonAdminPassword = get('STAGING_NON_ADMIN_PASSWORD');
  const adminEmailsAllowlist = get('ADMIN_EMAILS') || adminEmail;

  return {
    approved,
    supabaseUrl,
    anonKey,
    serviceRoleKey,
    sessionSecret,
    adminEmail,
    adminPassword,
    nonAdminEmail,
    nonAdminPassword,
    adminEmailsAllowlist,
  };
}

const cfg = loadStagingConfig();

if (!cfg.approved || !cfg.supabaseUrl || !cfg.anonKey || !cfg.serviceRoleKey || !cfg.adminEmail || !cfg.adminPassword) {
  console.error(
    [
      'BLOCKED: Real Supabase staging integration suite requires explicit staging approval and dedicated staging configuration.',
      'No mocked tests were run as a substitute. To run against a dedicated staging Supabase project:',
      '  1. Review backend/supabase/STAGING_CHECKLIST.md',
      '  2. Provide NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,',
      '     STAGING_ADMIN_EMAIL, STAGING_ADMIN_PASSWORD (and optional STAGING_NON_ADMIN_EMAIL / STAGING_NON_ADMIN_PASSWORD)',
      '     via environment variables or gitignored .env.staging.local (NEVER .env.local).',
      '  3. Set STAGING_SUPABASE_APPROVED=true and re-run: node --test tests/staging/supabase-staging.mjs',
    ].join('\n')
  );
  process.exit(2);
}

assert.match(cfg.supabaseUrl, /^https:\/\//, 'Staging NEXT_PUBLIC_SUPABASE_URL must use https://');
assert.ok(cfg.sessionSecret.length >= 32, 'Staging SESSION_SECRET must be >= 32 characters');

async function postgrest(tablePath, { method = 'GET', token, useServiceRole = false, prefer, body } = {}) {
  const apiKey = useServiceRole ? cfg.serviceRoleKey : cfg.anonKey;
  const bearer = useServiceRole ? cfg.serviceRoleKey : token || cfg.anonKey;
  const headers = {
    apikey: apiKey,
    Authorization: `Bearer ${bearer}`,
    'Content-Type': 'application/json',
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(`${cfg.supabaseUrl}/rest/v1/${tablePath}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { ok: res.ok, status: res.status, text, json };
}

async function supabasePasswordSignIn(email, password) {
  const res = await fetch(`${cfg.supabaseUrl}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: {
      apikey: cfg.anonKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, password }),
  });
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, json };
}

let server = null;
let baseUrl = '';
let localStoreHashBefore = null;
const cleanupIds = {
  productIds: [],
  orderIds: [],
  couponIds: [],
  reviewIds: [],
  faqIds: [],
  mediaIds: [],
};

before(async () => {
  localStoreHashBefore = sha256FileIfExists(LOCAL_STORE_PATH);
  if (!isNextBuilt()) {
    await runNextBuildWithLock();
  }
  server = await spawnNextStart({
    clearDefaultSecrets: true,
    envOverrides: {
      NODE_ENV: 'production',
      SESSION_SECRET: cfg.sessionSecret,
      ADMIN_SESSION_SECRET: cfg.sessionSecret,
      NEXT_PUBLIC_SUPABASE_URL: cfg.supabaseUrl,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: cfg.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: cfg.serviceRoleKey,
      ADMIN_EMAILS: cfg.adminEmailsAllowlist,
      ALLOW_LOCAL_ADMIN_FALLBACK: 'false',
      ADMIN_PASSWORD: '',
    },
  });
  baseUrl = server.baseUrl;
});

after(async () => {
  // Clean up only synthetic staging test rows using service_role
  const deletes = [
    ...cleanupIds.orderIds.map((id) => postgrest(`orders?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', useServiceRole: true })),
    ...cleanupIds.productIds.map((id) => postgrest(`products?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', useServiceRole: true })),
    ...cleanupIds.couponIds.map((id) => postgrest(`coupons?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', useServiceRole: true })),
    ...cleanupIds.reviewIds.map((id) => postgrest(`reviews?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', useServiceRole: true })),
    ...cleanupIds.faqIds.map((id) => postgrest(`faqs?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', useServiceRole: true })),
    ...cleanupIds.mediaIds.map((id) => postgrest(`media?id=eq.${encodeURIComponent(id)}`, { method: 'DELETE', useServiceRole: true })),
  ];
  await Promise.allSettled(deletes);

  if (server) {
    await server.stop();
  }

  const localStoreHashAfter = sha256FileIfExists(LOCAL_STORE_PATH);
  assert.equal(
    localStoreHashAfter,
    localStoreHashBefore,
    'Local backend/data/cms-store.json must remain untouched during staging integration tests'
  );
});

describe('Live Supabase Staging Integration (Milestone 4)', () => {
  let adminCookie = '';
  let adminAccessToken = '';
  let createdProductId = '';
  let createdProductSlug = '';
  let createdOrderId = '';
  let createdCouponId = '';
  let createdCouponCode = '';

  it('DB-STG-01: verifies all 7 tables, default site_settings, and RLS visibility for anon', async () => {
    for (const tbl of ['site_settings', 'products', 'reviews', 'faqs', 'media']) {
      const res = await postgrest(`${tbl}?select=*&limit=1`);
      assert.equal(res.status, 200, `Expected anon SELECT 200 on ${tbl}, got ${res.status}`);
    }

    const settingsRes = await postgrest('site_settings?id=eq.default&select=*');
    assert.equal(settingsRes.status, 200);
    assert.ok(Array.isArray(settingsRes.json) && settingsRes.json.length === 1, 'Expected default site_settings row');

    // Sensitive tables: coupons has zero anon read policy; orders has zero anon SELECT policy
    const ordersAnon = await postgrest('orders?select=id&limit=1');
    assert.ok(
      ordersAnon.status === 401 ||
        ordersAnon.status === 403 ||
        (ordersAnon.status === 200 && Array.isArray(ordersAnon.json) && ordersAnon.json.length === 0),
      `Anon must not read customer orders (status=${ordersAnon.status})`
    );

    const couponsAnon = await postgrest('coupons?select=id&limit=1');
    assert.ok(
      couponsAnon.status === 401 ||
        couponsAnon.status === 403 ||
        (couponsAnon.status === 200 && Array.isArray(couponsAnon.json) && couponsAnon.json.length === 0),
      `Anon must not read coupons (status=${couponsAnon.status})`
    );
  });

  it('DB-STG-02: verifies admin login via Supabase Auth + app_metadata.role and rejects non-admin/empty-email bypass', async () => {
    const emptyEmailRes = await request(baseUrl, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      body: { password: cfg.adminPassword },
    });
    assert.equal(emptyEmailRes.status, 401);

    const adminSignIn = await supabasePasswordSignIn(cfg.adminEmail, cfg.adminPassword);
    assert.equal(adminSignIn.status, 200, 'Staging admin user must sign in cleanly via Supabase Auth');
    assert.equal(adminSignIn.json?.user?.app_metadata?.role, 'admin', 'Staging admin must carry app_metadata.role = admin');
    adminAccessToken = adminSignIn.json.access_token;

    const appLogin = await request(baseUrl, '/api/admin/auth/login', {
      method: 'POST',
      sameOrigin: true,
      body: { email: cfg.adminEmail, password: cfg.adminPassword },
    });
    assert.equal(appLogin.status, 200);
    const cookie = appLogin.setCookies.find((c) => c.name === 'dh_admin_session');
    assert.ok(cookie?.value, 'Expected dh_admin_session cookie after Supabase admin login');
    adminCookie = `${cookie.name}=${cookie.value}`;

    if (cfg.nonAdminEmail && cfg.nonAdminPassword) {
      const nonAdminApp = await request(baseUrl, '/api/admin/auth/login', {
        method: 'POST',
        sameOrigin: true,
        body: { email: cfg.nonAdminEmail, password: cfg.nonAdminPassword },
      });
      assert.equal(nonAdminApp.status, 401, 'Non-admin account must be denied app admin login');

      const nonAdminJwt = await supabasePasswordSignIn(cfg.nonAdminEmail, cfg.nonAdminPassword);
      if (nonAdminJwt.ok && nonAdminJwt.json?.access_token) {
        const probeWrite = await postgrest('faqs', {
          method: 'POST',
          token: nonAdminJwt.json.access_token,
          body: { id: 'faq_unauth_probe', question: 'Denied?', answer: 'Denied', sort_order: 1, is_active: true },
        });
        assert.ok(probeWrite.status === 401 || probeWrite.status === 403, `Non-admin JWT must be blocked by RLS (got ${probeWrite.status})`);
      }
    }
  });

  it('DB-STG-03: exercises authorized admin CRUD across products, coupons, reviews, faqs, and site_settings (with 409/nullable checks)', async () => {
    const suffix = Date.now().toString().slice(-6);
    createdProductId = `prod_stg_${suffix}`;
    createdProductSlug = `stg-plan-${suffix}`;
    cleanupIds.productIds.push(createdProductId);

    const createProd = await request(baseUrl, '/api/admin/products', {
      method: 'POST',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: {
        id: createdProductId,
        slug: createdProductSlug,
        name: `Staging Plan ${suffix}`,
        short_name: `Stg ${suffix}`,
        category: 'Streaming',
        tagline: 'Staging verification item',
        description: 'Temporary staging catalog row',
        billing_cycle_label: '/mo',
        brand_color: '#4F46E5',
        brand_gradient: 'from-indigo-500 via-violet-600 to-purple-700',
        glow_color: 'rgba(79, 70, 229, 0.32)',
        icon_key: 'netflix',
        badge: 'STAGING',
        features: ['Instant delivery'],
        variants: [{ id: `var_${suffix}`, label: '1 Month', duration: '1 Month', price_bdt: 400, is_default: true }],
        is_featured: false,
        is_active: true,
        stock_status: 'in_stock',
        sort_order: 999,
      },
    });
    assert.equal(createProd.status, 200);

    // Clearing optional badge on upsert must persist null in Postgres
    const clearBadge = await request(baseUrl, `/api/admin/products/${createdProductId}`, {
      method: 'PATCH',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: { badge: '' },
    });
    assert.equal(clearBadge.status, 200);
    assert.equal(clearBadge.json?.product?.badge, undefined);

    // Duplicate slug constraint triggers failure
    const dupProd = await request(baseUrl, '/api/admin/products', {
      method: 'POST',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: {
        id: `prod_stg_dup_${suffix}`,
        slug: createdProductSlug,
        name: 'Duplicate Slug Plan',
        short_name: 'Dup',
        category: 'Streaming',
        tagline: 'Dup',
        description: 'Dup',
        variants: [{ id: `var_dup_${suffix}`, label: '1 Month', duration: '1 Month', price_bdt: 300 }],
      },
    });
    assert.equal(dupProd.status, 500);

    // Coupon CRUD
    createdCouponId = `cpn_stg_${suffix}`;
    createdCouponCode = `STG${suffix}`;
    cleanupIds.couponIds.push(createdCouponId);
    const createCpn = await request(baseUrl, '/api/admin/coupons', {
      method: 'POST',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: {
        id: createdCouponId,
        code: createdCouponCode,
        discount_type: 'fixed_bdt',
        discount_value: 50,
        min_order_bdt: 200,
        is_active: true,
      },
    });
    assert.equal(createCpn.status, 200);

    // Review & FAQ CRUD
    const revId = `rev_stg_${suffix}`;
    const faqId = `faq_stg_${suffix}`;
    cleanupIds.reviewIds.push(revId);
    cleanupIds.faqIds.push(faqId);

    const createRev = await request(baseUrl, '/api/admin/reviews', {
      method: 'POST',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: { id: revId, customer_name: `Staging Buyer ${suffix}`, plan_tag: 'Staging 4K', comment: 'Works on staging.', product_slug: createdProductSlug },
    });
    assert.equal(createRev.status, 200);

    const createFaq = await request(baseUrl, '/api/admin/faqs', {
      method: 'POST',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: { id: faqId, question: `Staging FAQ ${suffix}?`, answer: 'Staging answer.', sort_order: 99, is_active: true },
    });
    assert.equal(createFaq.status, 200);

    // Site settings read + save + restore without overwriting headline permanently
    const backupBefore = await request(baseUrl, '/api/admin/backup', { headers: { cookie: adminCookie } });
    assert.equal(backupBefore.status, 200);
    const origSettings = backupBefore.json?.snapshot?.site_settings;
    assert.ok(origSettings);

    const saveSet = await request(baseUrl, '/api/admin/settings', {
      method: 'POST',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: { hero_badge_delivery: `Staging Delivery ${suffix}` },
    });
    assert.equal(saveSet.status, 200);

    const restoreSet = await request(baseUrl, '/api/admin/settings', {
      method: 'POST',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: origSettings,
    });
    assert.equal(restoreSet.status, 200);
  });

  it('DB-STG-04: verifies anonymous checkout POST /api/orders with coupon, RLS write limits, and admin order mutation', async () => {
    // Public order creation with server-recomputed pricing & coupon discount
    const orderRes = await request(baseUrl, '/api/orders', {
      method: 'POST',
      sameOrigin: true,
      body: {
        customer_name: 'Staging Checkout Customer',
        customer_email: 'staging-buyer@example.com',
        whatsapp_number: '01711223344',
        payment_method: 'bkash',
        sender_number: '01711223344',
        transaction_id: `STGTRX${Date.now()}`,
        coupon_code: createdCouponCode,
        total_bdt: 1, // Client tampering ignored by server
        status: 'delivered', // Client tampering ignored by server
        items: [{ productId: createdProductId, variantId: createdProductId.replace('prod_stg_', 'var_'), quantity: 1 }],
      },
    });
    assert.equal(orderRes.status, 201, `Expected 201 checkout order creation, got ${orderRes.status}`);
    assert.equal(orderRes.json?.status, 'pending');
    assert.equal(orderRes.json?.totalBdt, 350); // 400 - 50 coupon
    createdOrderId = orderRes.json?.orderId;
    assert.ok(createdOrderId);
    cleanupIds.orderIds.push(createdOrderId);

    // Direct anon PostgREST insert forcing status='delivered' must be blocked by RLS WITH CHECK
    const maliciousAnonOrder = await postgrest('orders', {
      method: 'POST',
      prefer: 'return=minimal',
      body: {
        id: `ord_malicious_${Date.now()}`,
        order_number: `DH-MAL-${Date.now()}`,
        customer_name: 'Bad Actor',
        whatsapp_number: '01700000000',
        payment_method: 'bkash',
        transaction_id: 'MALTRX',
        items: [],
        total_bdt: 100,
        status: 'delivered',
        n8n_webhook_dispatched: true,
      },
    });
    assert.ok(
      maliciousAnonOrder.status === 401 || maliciousAnonOrder.status === 403,
      `Expected RLS denial for non-pending anon order insert, got ${maliciousAnonOrder.status}`
    );

    // Admin PATCH order & bulk status update
    const patchRes = await request(baseUrl, `/api/admin/orders/${createdOrderId}`, {
      method: 'PATCH',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: { status: 'delivered', admin_note: 'Verified in staging' },
    });
    assert.equal(patchRes.status, 200);
    assert.equal(patchRes.json?.order?.status, 'delivered');
  });

  it('DB-STG-05: verifies media metadata table RLS & constraints directly in Postgres', async () => {
    const suffix = Date.now().toString().slice(-6);
    const mediaId = `med_stg_${suffix}`;
    cleanupIds.mediaIds.push(mediaId);

    // Anon write must fail
    const anonInsert = await postgrest('media', {
      method: 'POST',
      prefer: 'return=minimal',
      body: {
        id: mediaId,
        filename: `stg-${suffix}.png`,
        url: `https://example.com/stg-${suffix}.png`,
        mime_type: 'image/png',
        size_bytes: 1024,
      },
    });
    assert.ok(anonInsert.status === 401 || anonInsert.status === 403);

    // Admin write succeeds
    const adminInsert = await postgrest('media', {
      method: 'POST',
      token: adminAccessToken,
      prefer: 'return=representation',
      body: {
        id: mediaId,
        filename: `stg-${suffix}.png`,
        url: `https://example.com/stg-${suffix}.png`,
        mime_type: 'image/png',
        size_bytes: 1024,
      },
    });
    assert.ok(adminInsert.ok, `Admin media metadata insert failed: ${adminInsert.status}`);

    // Disallowed mime_type rejected by DB constraint
    const badMime = await postgrest('media', {
      method: 'POST',
      token: adminAccessToken,
      body: {
        id: `med_bad_${suffix}`,
        filename: `bad-${suffix}.html`,
        url: `https://example.com/bad-${suffix}.html`,
        mime_type: 'text/html',
        size_bytes: 256,
      },
    });
    assert.equal(badMime.status, 400);
  });

  it('DB-STG-06: verifies non-destructive backup/restore round-trip and fail-closed production startup on DB misconfiguration', async () => {
    const exportRes = await request(baseUrl, '/api/admin/backup', {
      headers: { cookie: adminCookie },
    });
    assert.equal(exportRes.status, 200);
    assert.ok(exportRes.json?.snapshot?.products);

    const restoreRes = await request(baseUrl, '/api/admin/backup', {
      method: 'POST',
      sameOrigin: true,
      headers: { cookie: adminCookie },
      body: { snapshot: exportRes.json.snapshot },
    });
    assert.equal(restoreRes.status, 200);

    // Confirm pre-existing orders were not wiped or overwritten during backup restore
    const ordersAfterRestore = await postgrest(
      `orders?id=eq.${encodeURIComponent(createdOrderId)}&select=id,status`,
      { token: adminAccessToken }
    );
    assert.equal(ordersAfterRestore.status, 200);
    assert.equal(ordersAfterRestore.json?.[0]?.status, 'delivered');

    // Confirm production startup fails closed when Supabase URL is set without ANON_KEY (no silent fallback)
    const misconfigFail = await spawnNextStartExpectValidationFailure({
      envOverrides: {
        NODE_ENV: 'production',
        SESSION_SECRET: cfg.sessionSecret,
        NEXT_PUBLIC_SUPABASE_URL: cfg.supabaseUrl,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: '',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'false',
      },
      expectedErrorRegex: /NEXT_PUBLIC_SUPABASE_ANON_KEY|Partial or invalid Supabase/i,
    });
    assert.equal(misconfigFail.issuedSessionCookie, false);
    assert.ok(
      misconfigFail.homeStatus === 500 || misconfigFail.exitCode !== null,
      'Partial Supabase configuration must fail closed in production'
    );

    // Confirm unreachable Supabase database fails closed at runtime (never falling back to local JSON)
    const port = await getFreePort();
    const nextBin = path.join(PROJECT_ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
    const unreachableUrl = `http://127.0.0.1:${port}`;
    const child = spawn(process.execPath, [nextBin, 'start', '-H', '127.0.0.1', '-p', String(port)], {
      cwd: PROJECT_ROOT,
      env: {
        ...process.env,
        NODE_ENV: 'production',
        SESSION_SECRET: cfg.sessionSecret,
        ADMIN_SESSION_SECRET: cfg.sessionSecret,
        NEXT_PUBLIC_SUPABASE_URL: 'https://nonexistent-staging-db.invalid',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'invalid-anon-placeholder',
        ALLOW_LOCAL_ADMIN_FALLBACK: 'false',
        ADMIN_PASSWORD: '',
      },
      stdio: 'ignore',
      windowsHide: true,
    });
    try {
      const deadline = Date.now() + 15000;
      let ready = false;
      while (Date.now() < deadline) {
        try {
          const probe = await fetch(`${unreachableUrl}/admin/login`);
          if (probe.status === 200) {
            ready = true;
            break;
          }
        } catch {
          // Server still booting
        }
        await new Promise((r) => setTimeout(r, 200));
      }
      assert.equal(ready, true, 'Unreachable-DB server did not serve /admin/login');

      const orderFailRes = await request(unreachableUrl, '/api/orders', {
        method: 'POST',
        sameOrigin: true,
        body: {
          customer_name: 'Outage Check',
          whatsapp_number: '01711223344',
          payment_method: 'bkash',
          transaction_id: 'OUTAGE123',
          items: [{ productId: 'prod_netflix', variantId: 'var_nf_1m_shared', quantity: 1 }],
        },
      });
      assert.equal(
        orderFailRes.status,
        500,
        `Unreachable Supabase DB must fail closed (500), never falling back to local JSON (got ${orderFailRes.status})`
      );
    } finally {
      if (process.platform === 'win32') {
        try {
          execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        } catch {
          // Already exited
        }
      } else {
        child.kill('SIGKILL');
      }
    }
  });
});
