import assert from 'node:assert/strict';
import { createHmac, randomBytes, scryptSync } from 'node:crypto';
import { promises as fs } from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import {
  DEFAULT_COUPONS,
  DEFAULT_SITE_SETTINGS,
  PRODUCTS,
} from '@/data/products';
import { register as registerInstrumentation } from '../../src/instrumentation';
import {
  createOrderRecord,
  getCmsDataSource,
  readAdminCmsSnapshot,
  readPublicCmsSnapshot,
  saveSiteSettingsRecord,
  upsertProductRecord,
} from './cms-store';
import {
  DEFAULT_TTL_SECONDS,
  authenticateAdminCredentials,
  constantTimeEqual,
  getSessionCookieOptions,
  getSessionTtlSeconds,
  hasLocalPasswordOverride,
  isWeakAdminPassword,
  shouldRefreshRollingSession,
  signAdminSession,
  updateLocalAdminPassword,
  verifyAdminSession,
  verifyBootstrapPasswordWithScrypt,
} from './auth';
import { verifySameOrigin } from './csrf';
import {
  assertProductionEnvReady,
  getPasswordPolicyError,
  getValidatedServerEnv,
  validateProductionEnv,
} from './env';
import { redactSensitiveData } from './logger';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  consumeRateLimit,
  extractClientIp,
  recordLoginFailure,
  resetRateLimitBucket,
} from './rate-limit';
import { isSafeExternalHttpsUrl } from './ssrf';
import { supabaseQuery } from './supabase-rest';
import {
  generateTotpCode,
  getConfiguredTotpSecret,
  isAdminTotpEnabled,
  verifyTotpCode,
} from './totp';
import {
  detectAndVerifyImageBytes,
  resolveContainedUploadPath,
  validateUploadFilename,
} from './upload-security';
import {
  signWebhookPayload,
  verifyWebhookSignature,
} from './webhook-security';
import {
  canonicalizeRequestPath,
  validateRequestHostAndHeaders,
} from './url-canonical';
import {
  isSafeHttpsUrl,
  isSafeProductMediaUrl,
  sanitizeCoupon,
  sanitizeFaq,
  sanitizeHttpsUrl,
  sanitizeOrder,
  sanitizeProduct,
  sanitizeReview,
  sanitizeSiteSettings,
  stripFaq,
  stripProduct,
  stripReview,
  stripSiteSettings,
  validateFaqInput,
  validateOrderStatusInput,
  validateProductInput,
  validateRecordId,
  validateReviewInput,
  validateSiteSettingsInput,
} from './validation';

const TEST_ORDER = {
  id: 'ord_test_1',
  order_number: 'DH-261201-TEST',
  customer_name: 'Test Buyer',
  customer_email: 'test.buyer@example.com',
  whatsapp_number: '01700000000',
  payment_method: 'bkash',
  sender_number: '01700000000',
  transaction_id: 'TESTTRX001',
  plan_summary: 'Netflix Premium 4K · 1 Month',
  items: [],
  total_bdt: 350,
  status: 'pending',
  created_at: '2026-12-01T00:00:00Z',
};

describe('Unit Tests — Authentication & HMAC Session Tokens', () => {
  it('signs and verifies a valid admin session token with exp', async () => {
    const token = await signAdminSession({
      sub: 'admin@digitalhome.local',
      provider: 'local',
    });
    const verified = await verifyAdminSession(token);
    assert.ok(verified);
    assert.equal(verified.sub, 'admin@digitalhome.local');
    assert.equal(verified.provider, 'local');
    assert.ok(verified.exp > Math.floor(Date.now() / 1000));
  });

  it('rejects tampered signatures and expired tokens', async () => {
    const token = await signAdminSession({
      sub: 'admin@digitalhome.local',
      provider: 'local',
    });
    const [payload, sig] = token.split('.');
    const flipped = `${payload}.${sig[0] === 'A' ? 'B' : 'A'}${sig.slice(1)}`;
    assert.equal(await verifyAdminSession(flipped), null);

    // Construct genuinely expired (exp = now - 5) and boundary (exp = now) tokens signed with the same secret
    const secret =
      process.env.SESSION_SECRET ||
      process.env.ADMIN_SESSION_SECRET ||
      'digital-home-local-dev-secret-2026';
    const now = Math.floor(Date.now() / 1000);
    for (const exp of [now - 5, now]) {
      const encodedPayload = Buffer.from(
        JSON.stringify({
          sub: 'admin@digitalhome.local',
          provider: 'local',
          exp,
        }),
        'utf8'
      ).toString('base64url');
      const sigHex = createHmac('sha256', secret)
        .update(encodedPayload)
        .digest('base64url');
      assert.equal(await verifyAdminSession(`${encodedPayload}.${sigHex}`), null);
    }
  });

  it('performs constant-time comparison and detects weak passwords', () => {
    assert.equal(constantTimeEqual('secret-value-1', 'secret-value-1'), true);
    assert.equal(constantTimeEqual('secret-value-1', 'secret-value-2'), false);
    assert.equal(constantTimeEqual('short', 'much-longer-string'), false);

    assert.equal(isWeakAdminPassword('admin123'), true);
    assert.equal(isWeakAdminPassword('short11char'), true);
    assert.equal(isWeakAdminPassword('StrongAdminPass!2026'), false);

    const opts = getSessionCookieOptions();
    assert.equal(opts.httpOnly, true);
    assert.equal(opts.sameSite, 'lax');
    assert.equal(opts.path, '/');
  });
});

describe('Unit Tests — CSRF Same-Origin Verification', () => {
  it('allows same-origin POST and blocks cross-origin or cross-site requests', () => {
    const okReq = new Request('http://localhost:3000/api/admin/settings', {
      method: 'POST',
      headers: {
        Host: 'localhost:3000',
        Origin: 'http://localhost:3000',
      },
    });
    assert.equal(verifySameOrigin(okReq), null);

    const badOriginReq = new Request('http://localhost:3000/api/admin/settings', {
      method: 'POST',
      headers: {
        Host: 'localhost:3000',
        Origin: 'https://evil.example',
      },
    });
    assert.equal(verifySameOrigin(badOriginReq)?.status, 403);

    const nullOriginReq = new Request('http://localhost:3000/api/admin/settings', {
      method: 'POST',
      headers: {
        Host: 'localhost:3000',
        Origin: 'null',
      },
    });
    assert.equal(verifySameOrigin(nullOriginReq)?.status, 403);

    const crossSiteFetchReq = new Request('http://localhost:3000/api/admin/settings', {
      method: 'DELETE',
      headers: {
        Host: 'localhost:3000',
        Origin: 'http://localhost:3000',
        'Sec-Fetch-Site': 'cross-site',
      },
    });
    assert.equal(verifySameOrigin(crossSiteFetchReq)?.status, 403);
  });
});

describe('Unit Tests — Login IP Rate Limiting', () => {
  it('allows 5 failed attempts and blocks on the 6th until cleared', () => {
    const req = new Request('http://localhost:3000/api/admin/auth/login', {
      method: 'POST',
      headers: { 'x-forwarded-for': '203.0.113.77, 10.0.0.1' },
    });
    const ip = extractClientIp(req);
    assert.equal(ip, '203.0.113.77');
    clearLoginFailures(ip);

    for (let i = 1; i <= 5; i++) {
      assert.equal(checkLoginRateLimit(ip).allowed, true);
      recordLoginFailure(ip);
    }

    const blocked = checkLoginRateLimit(ip);
    assert.equal(blocked.allowed, false);
    assert.ok(
      typeof blocked.retryAfterSeconds === 'number' &&
        blocked.retryAfterSeconds >= 1 &&
        blocked.retryAfterSeconds <= 900
    );

    clearLoginFailures(ip);
    assert.equal(checkLoginRateLimit(ip).allowed, true);
  });
});

describe('Unit Tests — Input Validation, URL Sanitization & Field Stripping', () => {
  it('accepts only strict https:// URLs and rejects javascript:, data:, vbscript:, http://', () => {
    assert.equal(isSafeHttpsUrl('https://wa.me/8801700000000'), true);
    assert.equal(isSafeHttpsUrl('javascript:alert(1)'), false);
    assert.equal(isSafeHttpsUrl('JAVASCRIPT:alert(1)'), false);
    assert.equal(isSafeHttpsUrl('java\nscript:alert(1)'), false);
    assert.equal(isSafeHttpsUrl('data:text/html,<script>alert(1)</script>'), false);
    assert.equal(isSafeHttpsUrl('vbscript:msgbox(1)'), false);
    assert.equal(isSafeHttpsUrl('http://insecure.example'), false);

    assert.equal(
      sanitizeHttpsUrl('javascript:alert(1)', 'https://wa.me/8801700000000'),
      'https://wa.me/8801700000000'
    );
  });

  it('validates site settings, product prices > 0, order status enums, reviews, and FAQs', () => {
    const badSettings = validateSiteSettingsInput(
      {
        ...DEFAULT_SITE_SETTINGS,
        whatsapp_url: 'javascript:alert(1)',
      },
      DEFAULT_SITE_SETTINGS
    );
    assert.equal(badSettings.ok, false);

    const goodSettings = validateSiteSettingsInput(
      {
        ...DEFAULT_SITE_SETTINGS,
        hero_headline: 'Hardened Hero',
      },
      DEFAULT_SITE_SETTINGS
    );
    assert.equal(goodSettings.ok, true);

    assert.equal(validateRecordId('prod_netflix').ok, true);
    assert.equal(validateRecordId('../etc/passwd').ok, false);

    assert.equal(validateOrderStatusInput({ status: 'delivered' }).ok, true);
    assert.equal(validateOrderStatusInput({ status: 'hacked' }).ok, false);

    const badPriceProduct = validateProductInput({
      name: 'Zero Plan',
      slug: 'zero-plan',
      variants: [
        {
          id: 'v1',
          product_id: 'p1',
          label: '1M',
          duration_months: 1,
          price_bdt: 0,
          delivery_type: 'Shared Profile',
        },
      ],
    });
    assert.equal(badPriceProduct.ok, false);

    assert.equal(isSafeProductMediaUrl('/api/uploads/icon-123.png'), true);
    assert.equal(isSafeProductMediaUrl('/api/uploads/../secret.png'), false);
    assert.equal(isSafeProductMediaUrl('javascript:alert(1)'), false);
    assert.equal(isSafeProductMediaUrl('data:image/svg+xml,<svg></svg>'), false);

    const mediaProduct = validateProductInput({
      name: 'Media Plan',
      slug: 'media-plan',
      icon_url: '/api/uploads/icon-123.png',
      thumbnail_url: '/api/uploads/thumbnail-456.webp',
      variants: [
        {
          id: 'v1',
          product_id: 'p1',
          label: '1M',
          duration_months: 1,
          price_bdt: 299,
          delivery_type: 'Shared Profile',
        },
      ],
    });
    assert.equal(mediaProduct.ok, true);
    if (mediaProduct.ok) {
      assert.equal(mediaProduct.data.icon_url, '/api/uploads/icon-123.png');
      assert.equal(mediaProduct.data.thumbnail_url, '/api/uploads/thumbnail-456.webp');
    }

    const badReview = validateReviewInput({
      customer_name: 'Tester',
      comment: 'Nice',
      rating: 3,
    });
    assert.equal(badReview.ok, false);

    const badFaq = validateFaqInput({
      question: 'Valid?',
      answer: 'Valid',
      sort_order: 0,
    });
    assert.equal(badFaq.ok, false);
  });

  it('strips unexpected properties and neutralizes unsafe URLs in store helpers', () => {
    const strippedSettings = stripSiteSettings(
      {
        ...DEFAULT_SITE_SETTINGS,
        whatsapp_url: 'javascript:alert(1)',
        isAdmin: true,
        evilKey: 'injected',
      },
      DEFAULT_SITE_SETTINGS
    );
    assert.equal(strippedSettings.whatsapp_url, DEFAULT_SITE_SETTINGS.whatsapp_url);
    assert.equal(Object.hasOwn(strippedSettings, 'isAdmin'), false);
    assert.equal(Object.hasOwn(strippedSettings, 'evilKey'), false);

    const strippedProd = stripProduct({
      id: 'prod_test',
      slug: 'test-plan',
      name: 'Test Plan',
      extraHack: 123,
    });
    assert.equal(Object.hasOwn(strippedProd, 'extraHack'), false);

    const strippedRev = stripReview({
      id: 'rev_test',
      customer_name: 'A',
      comment: 'B',
      rating: 5,
      extraHack: 123,
    });
    assert.equal(Object.hasOwn(strippedRev, 'extraHack'), false);

    const strippedFaq = stripFaq({
      id: 'faq_test',
      question: 'Q?',
      answer: 'A.',
      sort_order: 1,
      extraHack: 123,
    });
    assert.equal(Object.hasOwn(strippedFaq, 'extraHack'), false);
  });
});

describe('Unit Tests — SSRF, Upload Security, Query Builder, TOTP, Webhooks & Redaction', () => {
  it('blocks loopback, RFC1918 private, link-local, metadata, and IPv6 internal hosts (SSRF)', () => {
    assert.equal(isSafeExternalHttpsUrl('https://wa.me/8801700000000'), true);
    assert.equal(isSafeExternalHttpsUrl('https://127.0.0.1/admin'), false);
    assert.equal(isSafeExternalHttpsUrl('https://localhost/api'), false);
    assert.equal(isSafeExternalHttpsUrl('https://0.0.0.0/'), false);
    assert.equal(isSafeExternalHttpsUrl('https://10.0.0.5/secret'), false);
    assert.equal(isSafeExternalHttpsUrl('https://172.16.12.4/secret'), false);
    assert.equal(isSafeExternalHttpsUrl('https://192.168.1.1/router'), false);
    assert.equal(isSafeExternalHttpsUrl('https://169.254.169.254/latest/meta-data/'), false);
    assert.equal(isSafeExternalHttpsUrl('https://[::1]/'), false);
    assert.equal(isSafeExternalHttpsUrl('https://metadata.google.internal/'), false);
    assert.equal(isSafeExternalHttpsUrl('https://example.com:8443/custom-port'), false);
    assert.equal(isSafeProductMediaUrl('data:image/png;base64,iVBORw0KGgo='), false);
  });

  it('enforces upload magic bytes, MIME match, and blocks traversal/double-ext/malicious SVG', () => {
    assert.equal(validateUploadFilename('../evil.png').ok, false);
    assert.equal(validateUploadFilename('shell.php.png').ok, false);
    assert.equal(validateUploadFilename('payload.html').ok, false);
    assert.equal(validateUploadFilename('exec.exe').ok, false);
    assert.equal(resolveContainedUploadPath('../cms-store.json'), null);

    const pngHeader = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
    assert.equal(detectAndVerifyImageBytes(pngHeader, 'image/png', 'clean.png').ok, true);
    assert.equal(detectAndVerifyImageBytes(pngHeader, 'text/html', 'clean.png').ok, false);
    assert.equal(detectAndVerifyImageBytes(Buffer.from('<html><script>alert(1)</script></html>'), 'image/png', 'fake.png').ok, false);

    const xxeSvg = Buffer.from('<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg>&xxe;</svg>');
    assert.equal(detectAndVerifyImageBytes(xxeSvg, 'image/svg+xml', 'xxe.svg').ok, false);

    const cleanSvg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><circle cx="5" cy="5" r="4"/></svg>');
    assert.equal(detectAndVerifyImageBytes(cleanSvg, 'image/svg+xml', 'icon.svg').ok, true);
  });

  it('parameterizes PostgREST queries and blocks SQL/filter injection tokens', () => {
    assert.equal(
      supabaseQuery('products').eq('id', 'prod_netflix').build(),
      'products?id=eq.prod_netflix'
    );
    assert.throws(() => supabaseQuery('users; DROP TABLE products--'));
    assert.throws(() => supabaseQuery('products').eq('id', '1 OR 1=1'));
  });

  it('verifies scrypt bootstrap passwords, TOTP RFC 6238 codes, rate buckets, webhooks, and redaction', () => {
    assert.equal(
      verifyBootstrapPasswordWithScrypt('CorrectHorseBattery!9', 'CorrectHorseBattery!9'),
      true
    );
    assert.equal(
      verifyBootstrapPasswordWithScrypt('WrongAttempt!9', 'CorrectHorseBattery!9'),
      false
    );

    const totpSecret = 'JBSWY3DPEHPK3PXP';
    const fixedNow = 1_700_000_000_000;
    const code = generateTotpCode(totpSecret, fixedNow);
    assert.ok(code && /^\d{6}$/.test(code));
    assert.equal(verifyTotpCode(totpSecret, code, 1, fixedNow), true);
    assert.equal(verifyTotpCode(totpSecret, '000000', 0, fixedNow + 90_000), false);

    resetRateLimitBucket('test-bucket', '198.51.100.9');
    assert.equal(consumeRateLimit('test-bucket', '198.51.100.9', 2, 60_000).allowed, true);
    assert.equal(consumeRateLimit('test-bucket', '198.51.100.9', 2, 60_000).allowed, true);
    assert.equal(consumeRateLimit('test-bucket', '198.51.100.9', 2, 60_000).allowed, false);

    const whSecret = 'whsec_super_secret_signing_key_2026';
    const ts = Math.floor(fixedNow / 1000);
    const signed = signWebhookPayload('{"event":"order.verified"}', whSecret, ts);
    assert.equal(
      verifyWebhookSignature({
        rawBody: '{"event":"order.verified"}',
        signatureHeader: signed.signature,
        timestampHeader: signed.timestamp,
        secret: whSecret,
        nowMs: fixedNow,
      }).ok,
      true
    );
    assert.equal(
      verifyWebhookSignature({
        rawBody: '{"event":"order.verified"}',
        signatureHeader: signed.signature,
        timestampHeader: String(ts - 900),
        secret: whSecret,
        nowMs: fixedNow,
      }).ok,
      false
    );

    const redacted = redactSensitiveData({
      password: 'my-secret-password',
      supabaseAccessToken: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.aaa.bbb',
      safeField: 'hello',
    }) as Record<string, unknown>;
    assert.equal(redacted.password, '[REDACTED]');
    assert.equal(redacted.supabaseAccessToken, '[REDACTED]');
    assert.equal(redacted.safeField, 'hello');
  });
});

describe('Unit Tests — Canonical Path Normalization & Host-Header Guard', () => {
  it('rejects single/double encoded traversal, backslashes, encoded slashes, null bytes, and obfuscated prefixes', () => {
    for (const bad of [
      '/admin/%2e%2e/admin',
      '/api/admin/%2e%2e/admin/products',
      '/api/admin/%252e%252e/products',
      '/admin/..',
      '/admin/%2fproducts',
      '/admin/%5cproducts',
      '/admin\\products',
      '/admin/%00',
      '//admin/products',
      '/%61dmin',
      '/api/%61dmin/products',
      '/admin/%ZZ',
    ]) {
      const res = canonicalizeRequestPath(`http://localhost:3006${bad}`);
      assert.equal(res.ok, false, `Expected path to be rejected: ${bad}`);
    }

    const cleanAdmin = canonicalizeRequestPath('http://localhost:3006/Admin/Products/');
    assert.equal(cleanAdmin.ok, true);
    if (cleanAdmin.ok) {
      assert.equal(cleanAdmin.isAdminPage, true);
      assert.equal(cleanAdmin.canonicalLower, '/admin/products');
    }
  });

  it('blocks X-Original-URL, X-Rewrite-URL, and untrusted Host headers in production', () => {
    const rewriteReq = new Request('http://localhost:3006/', {
      headers: {
        Host: 'localhost:3006',
        'X-Original-URL': '/admin',
      },
    });
    assert.equal(validateRequestHostAndHeaders(rewriteReq).ok, false);

    const rewriteReq2 = new Request('http://localhost:3006/', {
      headers: {
        Host: 'localhost:3006',
        'X-Rewrite-URL': '/api/admin/products',
      },
    });
    assert.equal(validateRequestHostAndHeaders(rewriteReq2).ok, false);

    const spoofedHostReq = new Request('https://digitalhome.bd/admin', {
      headers: {
        Host: 'evil-phishing.example',
      },
    });
    const prodEnv = {
      ...process.env,
      NODE_ENV: 'production',
      APP_URL: 'https://digitalhome.bd',
    } as unknown as NodeJS.ProcessEnv;
    assert.equal(validateRequestHostAndHeaders(spoofedHostReq, prodEnv).ok, false);

    const validProdHostReq = new Request('https://digitalhome.bd/admin', {
      headers: {
        Host: 'digitalhome.bd',
      },
    });
    const okHost = validateRequestHostAndHeaders(validProdHostReq, prodEnv);
    assert.equal(okHost.ok, true);
  });
});

describe('Unit Tests — Production Environment Configuration & Validation', () => {
  const strongSecret = '9f2c8b4e1a6d3f7c0b5e9a2d4f8c1e3b7a9d5f2c8e4b6a1d';

  it('throws on missing, short, low-entropy, or fallback SESSION_SECRET in production', () => {
    assert.throws(() =>
      getValidatedServerEnv(
        { requireSessionSecret: true },
        { NODE_ENV: 'production' } as unknown as NodeJS.ProcessEnv
      )
    );
    assert.throws(() =>
      getValidatedServerEnv(
        { requireSessionSecret: true },
        {
          NODE_ENV: 'production',
          SESSION_SECRET: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        } as unknown as NodeJS.ProcessEnv
      )
    );
    assert.throws(() =>
      getValidatedServerEnv(
        { requireSessionSecret: true },
        {
          NODE_ENV: 'production',
          SESSION_SECRET: 'replace-with-random-64-char-secret',
        } as unknown as NodeJS.ProcessEnv
      )
    );

    const validCfg = getValidatedServerEnv(
      { requireSessionSecret: true },
      {
        NODE_ENV: 'production',
        SESSION_SECRET: strongSecret,
      } as unknown as NodeJS.ProcessEnv
    );
    assert.equal(validCfg.sessionSecret, strongSecret);
  });

  it('cleanly separates Local JSON mode from Supabase mode and rejects partial Supabase config', () => {
    const localCfg = getValidatedServerEnv(
      { requireConsistentPersistence: true },
      { NODE_ENV: 'development' } as unknown as NodeJS.ProcessEnv
    );
    assert.equal(localCfg.dataMode, 'local');
    assert.equal(localCfg.supabase.enabled, false);
    assert.equal(localCfg.supabase.misconfigured, false);

    assert.throws(() =>
      getValidatedServerEnv(
        { requireConsistentPersistence: true },
        {
          NODE_ENV: 'production',
          NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
        } as unknown as NodeJS.ProcessEnv
      )
    );

    assert.throws(() =>
      getValidatedServerEnv(
        { requireConsistentPersistence: true },
        {
          NODE_ENV: 'production',
          NEXT_PUBLIC_SUPABASE_URL: 'http://insecure.supabase.co',
          NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
        } as unknown as NodeJS.ProcessEnv
      )
    );

    const supaCfg = getValidatedServerEnv(
      { requireConsistentPersistence: true },
      {
        NODE_ENV: 'production',
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
      } as unknown as NodeJS.ProcessEnv
    );
    assert.equal(supaCfg.dataMode, 'supabase');
    assert.equal(supaCfg.supabase.enabled, true);
  });

  it('rejects weak passwords, unsafe production fallbacks, malformed TOTP, and non-HTTPS APP_URL', () => {
    const noAuthProd = validateProductionEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
    } as unknown as NodeJS.ProcessEnv);
    assert.equal(noAuthProd.ok, false);

    const weakPassFallback = validateProductionEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
      ADMIN_PASSWORD: 'admin123',
    } as unknown as NodeJS.ProcessEnv);
    assert.equal(weakPassFallback.ok, false);

    const badTotpAndUrl = validateProductionEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
      ADMIN_TOTP_SECRET: 'not-base32!@#',
      APP_URL: 'http://insecure.example.com',
    } as unknown as NodeJS.ProcessEnv);
    assert.equal(badTotpAndUrl.ok, false);

    assert.throws(() =>
      assertProductionEnvReady({
        NODE_ENV: 'production',
        SESSION_SECRET: 'too-short',
      } as unknown as NodeJS.ProcessEnv)
    );

    const readySupa = assertProductionEnvReady({
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
      ADMIN_TOTP_SECRET: 'JBSWY3DPEHPK3PXP',
      APP_URL: 'https://digitalhome.bd',
    } as unknown as NodeJS.ProcessEnv);
    assert.equal(readySupa.dataMode, 'supabase');
    assert.equal(readySupa.admin.totpEnabled, true);
    assert.equal(readySupa.admin.allowLocalFallback, false);
    assert.equal(readySupa.admin.authConflict, false);

    const readyLocal = assertProductionEnvReady({
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
      ADMIN_PASSWORD: 'StrongAdminPass!2026',
      APP_URL: 'https://digitalhome.bd',
    } as unknown as NodeJS.ProcessEnv);
    assert.equal(readyLocal.dataMode, 'local');
    assert.equal(readyLocal.admin.allowLocalFallback, true);
    assert.equal(readyLocal.admin.authConflict, false);
  });

  it('enforces authentication exclusivity and rejects conflicting or empty-email bypasses in production', async () => {
    const conflictReport = validateProductionEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
      ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
      ADMIN_PASSWORD: 'StrongAdminPass!2026',
      APP_URL: 'https://digitalhome.bd',
    } as unknown as NodeJS.ProcessEnv);
    assert.equal(conflictReport.ok, false);
    assert.ok(
      conflictReport.errors.some((e) => e.toLowerCase().includes('conflicting'))
    );

    const invalidFlagReport = validateProductionEnv({
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      ALLOW_LOCAL_ADMIN_FALLBACK: 'maybe',
      ADMIN_PASSWORD: 'StrongAdminPass!2026',
    } as unknown as NodeJS.ProcessEnv);
    assert.equal(invalidFlagReport.ok, false);

    const conflictEnv = {
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
      ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
      ADMIN_PASSWORD: 'StrongAdminPass!2026',
    } as unknown as NodeJS.ProcessEnv;
    const conflictCfg = getValidatedServerEnv(undefined, conflictEnv);
    assert.equal(conflictCfg.admin.authConflict, true);
    assert.equal(conflictCfg.admin.allowLocalFallback, false);

    const conflictAuthRes = await authenticateAdminCredentials(
      { email: '', password: 'StrongAdminPass!2026' },
      { envMap: conflictEnv }
    );
    assert.equal(conflictAuthRes.ok, false);

    const supaOnlyEnv = {
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
      ADMIN_PASSWORD: 'StrongAdminPass!2026',
      ADMIN_EMAILS: 'ops-admin@digitalhome.bd',
    } as unknown as NodeJS.ProcessEnv;

    // Omitting email or sending empty email must NEVER fall back to ADMIN_PASSWORD
    for (const badEmail of [undefined, '', '   ']) {
      const bypassAttempt = await authenticateAdminCredentials(
        { email: badEmail, password: 'StrongAdminPass!2026' },
        { envMap: supaOnlyEnv }
      );
      assert.equal(bypassAttempt.ok, false);
    }

    // Verify valid Supabase Auth login works cleanly and non-admin Supabase account is rejected
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            access_token: 'supabase-jwt-placeholder',
            user: {
              email: 'ops-admin@digitalhome.bd',
              app_metadata: { role: 'admin' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const supaOk = await authenticateAdminCredentials(
        { email: 'ops-admin@digitalhome.bd', password: 'StrongAdminPass!2026' },
        { envMap: supaOnlyEnv }
      );
      assert.equal(supaOk.ok, true);
      if (supaOk.ok) {
        assert.equal(supaOk.session.provider, 'supabase');
        assert.equal(supaOk.session.sub, 'ops-admin@digitalhome.bd');
      }

      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            access_token: 'supabase-jwt-non-admin',
            user: {
              email: 'customer@example.com',
              app_metadata: { role: 'customer' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const supaDenied = await authenticateAdminCredentials(
        { email: 'customer@example.com', password: 'StrongAdminPass!2026' },
        { envMap: supaOnlyEnv }
      );
      assert.equal(supaDenied.ok, false);

      // Allowlisted email WITHOUT app_metadata.role === 'admin' must be rejected (RLS consistency)
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            access_token: 'supabase-jwt-no-role',
            user: {
              email: 'ops-admin@digitalhome.bd',
              app_metadata: { role: 'authenticated' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const allowlistNoRoleDenied = await authenticateAdminCredentials(
        { email: 'ops-admin@digitalhome.bd', password: 'StrongAdminPass!2026' },
        { envMap: supaOnlyEnv }
      );
      assert.equal(allowlistNoRoleDenied.ok, false);

      // Admin role whose email is outside configured ADMIN_EMAILS allowlist must be rejected
      globalThis.fetch = (async () =>
        new Response(
          JSON.stringify({
            access_token: 'supabase-jwt-other-email',
            user: {
              email: 'other-admin@digitalhome.bd',
              app_metadata: { role: 'admin' },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )) as typeof fetch;

      const outsideAllowlistDenied = await authenticateAdminCredentials(
        { email: 'other-admin@digitalhome.bd', password: 'StrongAdminPass!2026' },
        { envMap: supaOnlyEnv }
      );
      assert.equal(outsideAllowlistDenied.ok, false);
    } finally {
      globalThis.fetch = originalFetch;
    }

    // Verify Supabase session cookie TTL aligns with 1-hour JWT exp and rejects expired embedded JWT
    const jwtHeader = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
    const nowSec = Math.floor(Date.now() / 1000);
    const jwtPayload1h = Buffer.from(JSON.stringify({ sub: 'admin-1', exp: nowSec + 3600 })).toString('base64url');
    const supaJwt1h = `${jwtHeader}.${jwtPayload1h}.sig`;
    const supaSession = {
      sub: 'ops-admin@digitalhome.bd',
      provider: 'supabase' as const,
      supabaseAccessToken: supaJwt1h,
    };
    const alignedTtl = getSessionTtlSeconds(supaSession, DEFAULT_TTL_SECONDS);
    assert.ok(alignedTtl > 3500 && alignedTtl <= 3600, `Expected TTL <= 3600s, got ${alignedTtl}`);

    const signedSupaCookie = await signAdminSession(supaSession, alignedTtl, { envMap: supaOnlyEnv });
    const verifiedSupa = await verifyAdminSession(signedSupaCookie, { envMap: supaOnlyEnv });
    assert.ok(verifiedSupa);
    assert.equal(shouldRefreshRollingSession(verifiedSupa), false);

    // Expired embedded Supabase JWT must invalidate session even if outer cookie exp is still in future
    const jwtPayloadExpired = Buffer.from(JSON.stringify({ sub: 'admin-1', exp: nowSec - 60 })).toString('base64url');
    const expiredJwtCookie = await signAdminSession(
      { sub: 'ops-admin@digitalhome.bd', provider: 'supabase', supabaseAccessToken: `${jwtHeader}.${jwtPayloadExpired}.sig` },
      DEFAULT_TTL_SECONDS,
      { envMap: { ...supaOnlyEnv } }
    ).catch(() => null);
    assert.equal(expiredJwtCookie, null);

    const payloadB64 = Buffer.from(
      JSON.stringify({
        sub: 'ops-admin@digitalhome.bd',
        provider: 'supabase',
        supabaseAccessToken: `${jwtHeader}.${jwtPayloadExpired}.sig`,
        exp: nowSec + 3600,
      }),
      'utf8'
    ).toString('base64url');
    const forgedExpiredJwtSig = createHmac('sha256', strongSecret).update(payloadB64).digest('base64url');
    const rejectedExpiredJwt = await verifyAdminSession(`${payloadB64}.${forgedExpiredJwtSig}`, { envMap: supaOnlyEnv });
    assert.equal(rejectedExpiredJwt, null);

    // Local password updates are rejected when Supabase Auth is active
    const updateDenied = await updateLocalAdminPassword(
      {
        currentPassword: 'StrongAdminPass!2026',
        newPassword: 'AnotherStrong!Pass2026',
      },
      { envMap: supaOnlyEnv }
    );
    assert.equal(updateDenied.ok, false);
  });

  it('validates stored credentials overrides, rejects weak legacy passwords, and prevents invalid overrides from blocking strong credentials', async () => {
    const tmpDir = await fs.mkdtemp(
      path.join(os.tmpdir(), 'dh-auth-override-')
    );
    const credPath = path.join(tmpDir, 'admin-credentials.json');
    const prodLocalEnv = {
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
      ADMIN_PASSWORD: 'StrongBootstrap!Pass2026',
    } as unknown as NodeJS.ProcessEnv;

    try {
      // 1. Structurally invalid stored files must be ignored so strong ADMIN_PASSWORD still works
      const invalidPayloads = [
        '{not-valid-json',
        JSON.stringify({ salt: 'short', hash: 'bad', session_version: 2 }),
        JSON.stringify({
          salt: 'a'.repeat(32),
          hash: 'b'.repeat(64), // wrong hash length (must be 128 hex)
          session_version: 2,
          updated_at: new Date().toISOString(),
        }),
        JSON.stringify({
          salt: 'a'.repeat(32),
          hash: 'b'.repeat(128),
          session_version: 0, // invalid version
          updated_at: new Date().toISOString(),
        }),
      ];

      for (const raw of invalidPayloads) {
        await fs.writeFile(credPath, raw, 'utf8');
        assert.equal(await hasLocalPasswordOverride(credPath), false);
        const loginOk = await authenticateAdminCredentials(
          { password: 'StrongBootstrap!Pass2026' },
          { envMap: prodLocalEnv, credentialsPath: credPath }
        );
        assert.equal(loginOk.ok, true);
      }

      // 2. Weak legacy password stored with valid scrypt hash MUST be rejected in production
      const weakSalt = randomBytes(16).toString('hex');
      const weakHash = scryptSync('admin123', weakSalt, 64).toString('hex');
      await fs.writeFile(
        credPath,
        JSON.stringify({
          salt: weakSalt,
          hash: weakHash,
          session_version: 2,
          updated_at: new Date().toISOString(),
        }),
        'utf8'
      );
      const weakLegacyLogin = await authenticateAdminCredentials(
        { password: 'admin123' },
        { envMap: prodLocalEnv, credentialsPath: credPath }
      );
      assert.equal(weakLegacyLogin.ok, false);

      // 3. Valid strong stored credential works and rotation invalidates prior session versions
      const strongSalt = randomBytes(16).toString('hex');
      const strongHash = scryptSync(
        'StrongOverride!Pass2026',
        strongSalt,
        64
      ).toString('hex');
      await fs.writeFile(
        credPath,
        JSON.stringify({
          salt: strongSalt,
          hash: strongHash,
          session_version: 2,
          policy_version: 2,
          updated_at: new Date().toISOString(),
        }),
        'utf8'
      );

      const oldToken = await signAdminSession(
        { sub: 'admin@digitalhome.local', provider: 'local', ver: 2 },
        3600,
        { envMap: prodLocalEnv, credentialsPath: credPath }
      );
      assert.ok(
        await verifyAdminSession(oldToken, {
          envMap: prodLocalEnv,
          credentialsPath: credPath,
        })
      );

      const rotated = await updateLocalAdminPassword(
        {
          currentPassword: 'StrongOverride!Pass2026',
          newPassword: 'RotatedStrong!Pass2026',
        },
        { envMap: prodLocalEnv, credentialsPath: credPath }
      );
      assert.equal(rotated.ok, true);
      if (rotated.ok) {
        assert.equal(rotated.sessionVersion, 3);
      }

      // Prior v2 token is now invalidated; new v3 login and token verify cleanly
      assert.equal(
        await verifyAdminSession(oldToken, {
          envMap: prodLocalEnv,
          credentialsPath: credPath,
        }),
        null
      );
      const rotatedLogin = await authenticateAdminCredentials(
        { password: 'RotatedStrong!Pass2026' },
        { envMap: prodLocalEnv, credentialsPath: credPath }
      );
      assert.equal(rotatedLogin.ok, true);
    } finally {
      await fs.rm(tmpDir, { recursive: true, force: true });
    }
  });

  it('enforces strong password diversity on initial and updated local admin passwords', async () => {
    for (const weak of [
      'short11char',
      'admin123',
      'aaaaaaaaaaaa',
      'Ab1!Ab1!Ab1!',
      'alllowercasepassword',
      '12345678901234',
      'Admin123456!',
      'Qwerty12345!',
      'Password2026!',
      'DigitalHome2026',
    ]) {
      assert.equal(
        isWeakAdminPassword(weak),
        true,
        `Expected weak password rejection for: ${weak}`
      );
      assert.ok(getPasswordPolicyError(weak));
    }

    for (const strong of [
      'StrongAdminPass!2026',
      'V3ry$tr0ng#ProdKey99',
      'CorrectHorseBattery!9',
      'correct-horse-battery-staple',
    ]) {
      assert.equal(
        isWeakAdminPassword(strong),
        false,
        `Expected strong password acceptance for candidate`
      );
      assert.equal(getPasswordPolicyError(strong), null);
    }

    const prodLocalEnv = {
      NODE_ENV: 'production',
      SESSION_SECRET: strongSecret,
      ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
      ADMIN_PASSWORD: 'StrongAdminPass!2026',
    } as unknown as NodeJS.ProcessEnv;

    const weakUpdate = await updateLocalAdminPassword(
      {
        currentPassword: 'StrongAdminPass!2026',
        newPassword: 'Admin123456!',
      },
      { envMap: prodLocalEnv }
    );
    assert.equal(weakUpdate.ok, false);
  });

  it('fails safely on malformed production TOTP configuration and missing/malformed session secrets', async () => {
    for (const badTotp of ['not-base32!@#', '========', 'ABCD', 'AAAAAAAAAAAAAAAA']) {
      const envWithBadTotp = {
        NODE_ENV: 'production',
        SESSION_SECRET: strongSecret,
        NEXT_PUBLIC_SUPABASE_URL: 'https://demo-proj.supabase.co',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'anon-key-placeholder',
        ADMIN_TOTP_SECRET: badTotp,
      } as unknown as NodeJS.ProcessEnv;

      assert.equal(validateProductionEnv(envWithBadTotp).ok, false);
      assert.throws(() => isAdminTotpEnabled(envWithBadTotp));
      assert.throws(() => getConfiguredTotpSecret(envWithBadTotp));
    }

    assert.equal(
      isAdminTotpEnabled({ NODE_ENV: 'production' } as unknown as NodeJS.ProcessEnv),
      false
    );
    assert.equal(
      isAdminTotpEnabled({
        NODE_ENV: 'production',
        ADMIN_TOTP_SECRET: 'JBSWY3DPEHPK3PXP',
      } as unknown as NodeJS.ProcessEnv),
      true
    );

    const badSecrets = ['', 'too-short', 'replace-with-random-64-char-secret', 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'];
    for (const badSecret of badSecrets) {
      const badEnv = {
        NODE_ENV: 'production',
        SESSION_SECRET: badSecret,
      } as unknown as NodeJS.ProcessEnv;
      await assert.rejects(() =>
        signAdminSession(
          { sub: 'admin@digitalhome.local', provider: 'local' },
          3600,
          { envMap: badEnv }
        )
      );
      await assert.rejects(() =>
        verifyAdminSession('eyJzdWIiOiJhZG1pbiJ9.invalidsig', { envMap: badEnv })
      );
    }
  });

  it('executes assertProductionEnvReady() via Next.js instrumentation register() before serving production requests', async () => {
    const keys = [
      'NODE_ENV',
      'NEXT_PHASE',
      'NEXT_RUNTIME',
      'SESSION_SECRET',
      'ADMIN_SESSION_SECRET',
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'ALLOW_LOCAL_ADMIN_FALLBACK',
      'ADMIN_PASSWORD',
      'ADMIN_TOTP_SECRET',
      'APP_URL',
    ] as const;
    const saved: Partial<Record<(typeof keys)[number], string | undefined>> = {};
    for (const key of keys) {
      saved[key] = process.env[key];
    }

    try {
      const mutableEnv = process.env as Record<string, string | undefined>;
      mutableEnv.NODE_ENV = 'production';
      delete mutableEnv.NEXT_PHASE;
      mutableEnv.NEXT_RUNTIME = 'nodejs';
      delete mutableEnv.SESSION_SECRET;
      delete mutableEnv.ADMIN_SESSION_SECRET;
      delete mutableEnv.NEXT_PUBLIC_SUPABASE_URL;
      delete mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      delete mutableEnv.ALLOW_LOCAL_ADMIN_FALLBACK;
      delete mutableEnv.ADMIN_PASSWORD;
      delete mutableEnv.ADMIN_TOTP_SECRET;

      // Missing production secrets must fail startup
      await assert.rejects(() => registerInstrumentation());

      // Conflicting Supabase + local fallback must fail startup
      mutableEnv.SESSION_SECRET = strongSecret;
      mutableEnv.NEXT_PUBLIC_SUPABASE_URL = 'https://demo-proj.supabase.co';
      mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon-key-placeholder';
      mutableEnv.ALLOW_LOCAL_ADMIN_FALLBACK = 'true';
      await assert.rejects(() => registerInstrumentation());

      // Malformed TOTP must fail startup
      delete mutableEnv.ALLOW_LOCAL_ADMIN_FALLBACK;
      mutableEnv.ADMIN_TOTP_SECRET = '========';
      await assert.rejects(() => registerInstrumentation());

      // Valid Supabase production config passes startup
      mutableEnv.ADMIN_TOTP_SECRET = 'JBSWY3DPEHPK3PXP';
      mutableEnv.APP_URL = 'https://digitalhome.bd';
      await assert.doesNotReject(() => registerInstrumentation());

      // Static build phase is skipped cleanly
      mutableEnv.NEXT_PHASE = PHASE_PRODUCTION_BUILD;
      delete mutableEnv.SESSION_SECRET;
      await assert.doesNotReject(() => registerInstrumentation());
    } finally {
      const mutableEnv = process.env as Record<string, string | undefined>;
      for (const key of keys) {
        if (saved[key] === undefined) {
          delete mutableEnv[key];
        } else {
          mutableEnv[key] = saved[key];
        }
      }
    }
  });
});

describe('Unit Tests — Supabase Schema Parity, RLS & Data Layer Compatibility', () => {
  const testSecret = '9f2c8b4e1a6d3f7c0b5e9a2d4f8c1e3b7a9d5f2c8e4b6a1d';

  it('keeps canonical backend/supabase/schema.sql and migrations synchronized with 7 RLS-protected tables and atomic coupon RPC', async () => {
    const legacyRootSchemaPath = path.join(process.cwd(), 'supabase', 'schema.sql');
    const backendSchemaPath = path.join(process.cwd(), 'backend', 'supabase', 'schema.sql');
    const initialMigrationPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '20261204000001_initial_schema.sql'
    );
    const additiveMigrationPath = path.join(
      process.cwd(),
      'supabase',
      'migrations',
      '20261208000001_customer_id_and_coupon_caps.sql'
    );

    const legacyExists = await fs
      .access(legacyRootSchemaPath)
      .then(() => true)
      .catch(() => false);
    assert.equal(
      legacyExists,
      false,
      'Duplicate root supabase/schema.sql must be consolidated into backend/supabase/schema.sql'
    );

    const [canonicalSql, initialMig, additiveMig] = await Promise.all([
      fs.readFile(backendSchemaPath, 'utf8'),
      fs.readFile(initialMigrationPath, 'utf8'),
      fs.readFile(additiveMigrationPath, 'utf8'),
    ]);
    const combinedMigrations = `${initialMig}\n${additiveMig}`;

    const tables = [
      'site_settings',
      'products',
      'orders',
      'reviews',
      'faqs',
      'coupons',
      'media',
    ];
    for (const sql of [canonicalSql, combinedMigrations]) {
      for (const tbl of tables) {
        assert.match(
          sql,
          new RegExp(`create\\s+table\\s+if\\s+not\\s+exists\\s+public\\.${tbl}\\b`, 'i')
        );
        assert.match(
          sql,
          new RegExp(`alter\\s+table\\s+public\\.${tbl}\\s+enable\\s+row\\s+level\\s+security`, 'i')
        );
      }
      assert.match(sql, /create\s+or\s+replace\s+function\s+public\.set_updated_at\(\)/i);
      assert.match(sql, /create\s+or\s+replace\s+function\s+public\.create_order_with_coupon_atomic\(/i);
      assert.match(sql, /app_metadata.*role.*'admin'/i);
      assert.doesNotMatch(sql, /on\s+public\.coupons[\s\S]{0,120}?to\s+anon\b/i);
    }

    // Verify all keys emitted by sanitizers exist as columns in public.* SQL DDL
    const sampleRev = sanitizeReview({
      id: 'rev_schema_1',
      customer_name: 'Test User',
      comment: 'Great service',
      product_slug: 'netflix-premium',
    });
    const sampleFaq = sanitizeFaq({
      id: 'faq_schema_1',
      question: 'How fast?',
      answer: 'Under 5 minutes.',
    });
    const sampleProd = sanitizeProduct(PRODUCTS[0]);
    const sampleOrd = sanitizeOrder({
      ...TEST_ORDER,
      customer_id: 'cus_schema_check',
    });
    const sampleCpn = sanitizeCoupon({
      ...DEFAULT_COUPONS[0],
      max_uses: 10,
      used_count: 1,
    });
    const normalizedSettings = sanitizeSiteSettings(
      {
        ...DEFAULT_SITE_SETTINGS,
        logo_url: '/api/uploads/logo.png',
        favicon_url: '/api/uploads/favicon.png',
      },
      DEFAULT_SITE_SETTINGS
    );
    assert.ok(sampleRev && sampleFaq && sampleProd && sampleOrd && sampleCpn);

    const entityChecks: Array<[string, Record<string, unknown>]> = [
      ['site_settings', normalizedSettings as unknown as Record<string, unknown>],
      ['products', sampleProd as unknown as Record<string, unknown>],
      ['orders', sampleOrd as unknown as Record<string, unknown>],
      ['reviews', sampleRev as unknown as Record<string, unknown>],
      ['faqs', sampleFaq as unknown as Record<string, unknown>],
      ['coupons', sampleCpn as unknown as Record<string, unknown>],
    ];
    for (const [tbl, record] of entityChecks) {
      const match = canonicalSql.match(
        new RegExp(`create\\s+table\\s+if\\s+not\\s+exists\\s+public\\.${tbl}\\s*\\(([\\s\\S]*?)\\);`, 'i')
      );
      assert.ok(match, `Missing public.${tbl} DDL block`);
      const ddl = match[1];
      for (const key of Object.keys(record)) {
        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        assert.match(
          ddl,
          new RegExp(`(?:^|\\n)\\s*"?${escapedKey}"?\\s+`, 'm'),
          `${tbl} SQL schema missing column for field ${key}`
        );
      }
    }
  });

  it('uses return=minimal on anon checkout createOrderRecord and nullable clearing on Supabase upserts', async () => {
    const envKeys = [
      'NODE_ENV',
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'SESSION_SECRET',
      'ALLOW_LOCAL_ADMIN_FALLBACK',
    ] as const;
    const savedEnv = new Map<string, string | undefined>();
    for (const k of envKeys) savedEnv.set(k, process.env[k]);
    const originalFetch = globalThis.fetch;

    const captured: Array<{
      url: string;
      method: string;
      headers: Record<string, string>;
      body: unknown;
    }> = [];

    try {
      const mutableEnv = process.env as Record<string, string | undefined>;
      mutableEnv.NODE_ENV = 'production';
      mutableEnv.NEXT_PUBLIC_SUPABASE_URL = 'https://unit-test-proj.supabase.co';
      // JWT-shaped (legacy anon key): sent as both `apikey` and `Authorization: Bearer`.
      // Non-JWT `sb_publishable_` keys go in `apikey` only (see buildSupabaseHeaders).
      mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiJ9.anon-unit.key-placeholder';
      delete mutableEnv.SUPABASE_SERVICE_ROLE_KEY;
      mutableEnv.SESSION_SECRET = testSecret;
      delete mutableEnv.ALLOW_LOCAL_ADMIN_FALLBACK;

      // Also verify production env warning when service_role key is omitted in Supabase mode
      const report = validateProductionEnv(process.env);
      assert.equal(report.ok, true);
      assert.ok(
        report.warnings.some((w) => w.includes('SUPABASE_SERVICE_ROLE_KEY')),
        'Expected warning when SUPABASE_SERVICE_ROLE_KEY is unset in Supabase mode'
      );

      globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        const headers: Record<string, string> = {};
        if (init?.headers && !(init.headers instanceof Headers)) {
          Object.assign(headers, init.headers as Record<string, string>);
        }
        const parsedBody =
          typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body;
        captured.push({
          url,
          method: init?.method ?? 'GET',
          headers,
          body: parsedBody,
        });

        if (url.includes('/rest/v1/orders') && init?.method === 'POST') {
          return new Response('', { status: 201 });
        }
        if (url.includes('/rest/v1/site_settings') && init?.method === 'POST') {
          return new Response(JSON.stringify(parsedBody), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        if (url.includes('/rest/v1/products') && init?.method === 'POST') {
          return new Response('', { status: 409 });
        }
        if (url.includes('/rest/v1/coupons')) {
          return new Response('{"code":"42501"}', { status: 403 });
        }
        return new Response('[]', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }) as typeof fetch;

      assert.equal(getCmsDataSource(), 'supabase');

      // 1. Order insert must use return=minimal (no post-insert SELECT) and force pending/false
      const seedOrder = sanitizeOrder(TEST_ORDER);
      assert.ok(seedOrder);
      const created = await createOrderRecord({
        ...seedOrder,
        id: 'ord_supa_test_1',
        order_number: 'DH-261204-TEST01',
        status: 'delivered',
        n8n_webhook_dispatched: true,
      });
      assert.equal(created.status, 'pending');
      assert.equal(created.n8n_webhook_dispatched, false);

      const orderCall = captured.find((c) => c.url.includes('/rest/v1/orders'));
      assert.ok(orderCall);
      assert.equal(orderCall.headers.Prefer, 'return=minimal');
      assert.equal(orderCall.headers.apikey, 'eyJhbGciOiJIUzI1NiJ9.anon-unit.key-placeholder');
      assert.equal(
        orderCall.headers.Authorization,
        'Bearer eyJhbGciOiJIUzI1NiJ9.anon-unit.key-placeholder'
      );

      // 2. SiteSettings save must send null for cleared logo_url / favicon_url
      const savedSettings = await saveSiteSettingsRecord(
        DEFAULT_SITE_SETTINGS,
        'admin-jwt-token'
      );
      assert.equal(savedSettings.id, 'default');
      const settingsCall = captured.find((c) => c.url.includes('/rest/v1/site_settings'));
      assert.ok(settingsCall);
      const sentRow = (settingsCall.body as Array<Record<string, unknown>>)[0];
      assert.equal(sentRow.logo_url, null);
      assert.equal(sentRow.favicon_url, null);

      // 3. Duplicate product slug/id (HTTP 409) surfaces conflict error
      const sampleProd = sanitizeProduct(PRODUCTS[0]);
      assert.ok(sampleProd);
      await assert.rejects(
        () => upsertProductRecord(sampleProd, 'admin-jwt-token'),
        /status=409/
      );

      // 4. Admin snapshot must fail loudly if coupons query fails with 403 instead of returning []
      await assert.rejects(
        () => readAdminCmsSnapshot('admin-jwt-token'),
        /coupons=403/
      );
    } finally {
      globalThis.fetch = originalFetch;
      const mutableEnv = process.env as Record<string, string | undefined>;
      for (const k of envKeys) {
        const prev = savedEnv.get(k);
        if (prev === undefined) delete mutableEnv[k];
        else mutableEnv[k] = prev;
      }
    }
  });

  it('refuses silent fallback to local JSON in production when Supabase is disabled and fallback flag is unset', async () => {
    const envKeys = [
      'NODE_ENV',
      'NEXT_PHASE',
      'NEXT_PUBLIC_SUPABASE_URL',
      'NEXT_PUBLIC_SUPABASE_ANON_KEY',
      'SUPABASE_SERVICE_ROLE_KEY',
      'ALLOW_LOCAL_ADMIN_FALLBACK',
    ] as const;
    const savedEnv = new Map<string, string | undefined>();
    for (const k of envKeys) savedEnv.set(k, process.env[k]);

    try {
      const mutableEnv = process.env as Record<string, string | undefined>;
      mutableEnv.NODE_ENV = 'production';
      delete mutableEnv.NEXT_PHASE;
      delete mutableEnv.NEXT_PUBLIC_SUPABASE_URL;
      delete mutableEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      delete mutableEnv.SUPABASE_SERVICE_ROLE_KEY;
      delete mutableEnv.ALLOW_LOCAL_ADMIN_FALLBACK;

      await assert.rejects(
        () => readPublicCmsSnapshot(),
        /Local JSON persistence is disabled in production/
      );
      await assert.rejects(
        () => readAdminCmsSnapshot(),
        /Local JSON persistence is disabled in production/
      );

      const sampleCoupon = sanitizeCoupon(DEFAULT_COUPONS[0]);
      assert.ok(sampleCoupon);
    } finally {
      const mutableEnv = process.env as Record<string, string | undefined>;
      for (const k of envKeys) {
        const prev = savedEnv.get(k);
        if (prev === undefined) delete mutableEnv[k];
        else mutableEnv[k] = prev;
      }
    }
  });
});

function rawHttpRequest(options: {
  baseUrl: string;
  rawPath: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}): Promise<{
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
}> {
  const parsed = new URL(options.baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || 80,
        path: options.rawPath,
        method: options.method ?? 'GET',
        headers: {
          Host: parsed.host,
          ...options.headers,
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          resolve({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      }
    );
    req.on('error', reject);
    if (options.body !== undefined) {
      req.write(options.body);
    }
    req.end();
  });
}

describe(
  'Live HTTP E2E — Path Traversal, Domain Spoofing & Customer Order Privacy',
  { skip: !process.env.LIVE_E2E_BASE_URL },
  () => {
    const baseUrl = process.env.LIVE_E2E_BASE_URL || 'http://localhost:3006';

    it('blocks encoded/traversal admin paths, query privilege flags, X-Original-URL, and Host spoofing', async () => {
      for (const rawPath of [
        '/admin/%2e%2e/admin',
        '/api/admin/%2e%2e/admin/products',
        '/api/admin/%252e%252e/admin/products',
        '/%61dmin',
        '/api/%61dmin/products',
        '/admin=true=1',
      ]) {
        const res = await rawHttpRequest({ baseUrl, rawPath });
        const loc = res.headers.location ?? '';
        const isSafeLoginRedirect =
          res.status === 307 && loc.includes('/admin/login');
        assert.ok(
          res.status === 400 ||
            res.status === 401 ||
            res.status === 404 ||
            isSafeLoginRedirect,
          `Expected ${rawPath} to be blocked (400/401/404 or 307->/admin/login), got ${res.status} (${loc})`
        );
      }

      // Query-param privilege escalation attempts must still redirect to /admin/login (307) or return 401
      const queryBypass = await rawHttpRequest({
        baseUrl,
        rawPath: '/admin?admin=true=1&role=admin',
      });
      assert.equal(queryBypass.status, 307);
      assert.ok((queryBypass.headers.location ?? '').startsWith('/admin/login') || (queryBypass.headers.location ?? '').includes('/admin/login'));

      const rewriteAttempt = await rawHttpRequest({
        baseUrl,
        rawPath: '/',
        headers: { 'X-Original-URL': '/admin' },
      });
      assert.equal(rewriteAttempt.status, 400);

      const badHostAttempt = await rawHttpRequest({
        baseUrl,
        rawPath: '/admin',
        headers: { Host: 'attacker-spoof.example' },
      });
      assert.equal(badHostAttempt.status, 400);
    });

    it('blocks GET /api/orders & /api/orders/[id] (401) and enforces minimal response + server-recomputed pricing on POST /api/orders', async () => {
      const getOrders = await rawHttpRequest({
        baseUrl,
        rawPath: '/api/orders',
      });
      assert.equal(getOrders.status, 401);

      const getOrderById = await rawHttpRequest({
        baseUrl,
        rawPath: '/api/orders/ord_1001',
      });
      assert.equal(getOrderById.status, 401);

      // Snapshot cms-store.json before creating a live E2E test order so we leave local data clean
      const storePath = path.join(process.cwd(), 'backend', 'data', 'cms-store.json');
      const backupJson = await fs.readFile(storePath, 'utf8').catch(() => null);

      try {
        const testIp = `198.51.100.${Math.floor(40 + Math.random() * 180)}`;
        const payload = JSON.stringify({
          customer_name: 'Security Auditor',
          customer_email: 'auditor@example.com',
          whatsapp_number: '01711223344',
          payment_method: 'bkash',
          transaction_id: 'TRXSEC202699',
          // Tampered client fields that MUST be ignored by the server:
          id: 'ord_hacked_custom_id',
          price: 1,
          price_bdt: 1,
          total: 1,
          total_bdt: 1,
          discount: 9999,
          status: 'delivered',
          role: 'admin',
          admin_note: 'Injected admin note',
          items: [
            {
              product_id: 'prod_netflix',
              variant_id: 'var_netflix_1m',
              quantity: 2,
              price: 1,
              price_bdt: 1,
            },
          ],
        });

        const postRes = await rawHttpRequest({
          baseUrl,
          rawPath: '/api/orders',
          method: 'POST',
          headers: {
            Origin: baseUrl,
            'Content-Type': 'application/json',
            'Content-Length': String(Buffer.byteLength(payload)),
            'x-forwarded-for': testIp,
          },
          body: payload,
        });

        assert.equal(postRes.status, 201, `Expected 201, got ${postRes.status}: ${postRes.body}`);
        const json = JSON.parse(postRes.body) as Record<string, unknown>;

        // Verify exact minimal confirmation keys — no PII echo, no admin_note, no internal rows
        assert.deepEqual(
          Object.keys(json).sort(),
          ['createdAt', 'ok', 'orderId', 'referenceCode', 'status', 'totalBdt']
        );
        assert.equal(json.ok, true);
        assert.notEqual(json.orderId, 'ord_hacked_custom_id');
        assert.equal(json.status, 'pending');
        // Netflix 1M Shared Profile is 350 BDT -> 2 * 350 = 700 BDT (client's price: 1 ignored!)
        assert.equal(json.totalBdt, 700);

        // Confirm persisted record in cms-store.json also forced status='pending', total_bdt=700, and omitted injected admin_note
        const afterRaw = await fs.readFile(storePath, 'utf8');
        const afterStore = JSON.parse(afterRaw) as {
          orders: Array<Record<string, unknown>>;
        };
        const savedRow = afterStore.orders.find((o) => o.id === json.orderId);
        assert.ok(savedRow, 'Expected order to be persisted');
        assert.equal(savedRow.status, 'pending');
        assert.equal(savedRow.total_bdt, 700);
        assert.equal(savedRow.admin_note, undefined);
      } finally {
        if (backupJson !== null) {
          await fs.writeFile(storePath, backupJson, 'utf8');
        }
      }
    });
  }
);
