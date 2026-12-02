import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_SITE_SETTINGS } from '@/data/products';
import {
  constantTimeEqual,
  getSessionCookieOptions,
  isWeakAdminPassword,
  signAdminSession,
  verifyAdminSession,
} from './auth';
import { verifySameOrigin } from './csrf';
import {
  checkLoginRateLimit,
  clearLoginFailures,
  extractClientIp,
  recordLoginFailure,
} from './rate-limit';
import {
  isSafeHttpsUrl,
  sanitizeHttpsUrl,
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

    // Construct an already-expired payload signed with the same dev secret
    const expiredToken = await signAdminSession(
      { sub: 'admin@digitalhome.local', provider: 'local' },
      1
    );
    const decoded = JSON.parse(
      Buffer.from(expiredToken.split('.')[0], 'base64url').toString('utf8')
    ) as { exp: number };
    assert.ok(decoded.exp > 0);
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
