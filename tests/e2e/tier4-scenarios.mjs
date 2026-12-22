import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { CdpBrowser } from './lib/cdp-browser.mjs';
import { getBaseUrl, getTestAdminPassword } from './lib/env.mjs';
import { loginAsAdmin, request } from './lib/http.mjs';
import {
  captureStoreSnapshot,
  findLeftoverTempFiles,
  readStoreJsonSafe,
  restoreStoreSnapshot,
} from './lib/snapshot.mjs';

const BASE_URL = getBaseUrl();

let suiteSnapshot = null;
let browser = null;

function assertZeroBrowserErrors(cdp, contextLabel) {
  const errs = cdp.getErrors();
  assert.deepEqual(errs.hydrationErrors, [], `${contextLabel}: hydration errors: ${errs.hydrationErrors.join('; ')}`);
  assert.deepEqual(errs.exceptions, [], `${contextLabel}: uncaught exceptions: ${errs.exceptions.join('; ')}`);
  assert.deepEqual(errs.consoleErrors, [], `${contextLabel}: console errors: ${errs.consoleErrors.join('; ')}`);
  assert.deepEqual(errs.logErrors, [], `${contextLabel}: browser log errors: ${errs.logErrors.join('; ')}`);
  assert.deepEqual(errs.serverErrors, [], `${contextLabel}: >=500 responses: ${errs.serverErrors.join('; ')}`);
}

/** Waits until the navbar cart button shows exactly `count`, in both its number badge and accessible name. */
async function waitForCartCount(cdp, count) {
  await cdp.waitForFunction(
    (n) => {
      const button = document.querySelector('button[aria-label^="Open cart with"]');
      return (
        button?.getAttribute('aria-label') === `Open cart with ${n} items` &&
        button.querySelector('[data-cart-badge]')?.textContent?.trim() === String(n)
      );
    },
    8000,
    count
  );
}

async function loginInBrowser(cdp) {
  const pwd = getTestAdminPassword();
  assert.ok(pwd, 'Test admin password must be configured for browser login');
  await cdp.goto(`${BASE_URL}/admin/login`);
  const curUrl = await cdp.currentUrl();
  if (!curUrl.includes('/admin/login')) {
    return; // Already logged in
  }
  await cdp.fill('input[name="password"]', pwd);
  await cdp.click('button[type="submit"]');
  await cdp.waitForFunction(() => !window.location.pathname.startsWith('/admin/login'), 10000);
  await cdp.waitForSelector('aside[aria-label="Admin navigation"]', 8000);
}

before(async () => {
  suiteSnapshot = captureStoreSnapshot();
  browser = await CdpBrowser.launch();
});

after(async () => {
  if (browser) {
    await browser.close();
  }
  restoreStoreSnapshot(suiteSnapshot);
});

describe('Tier 4 — Real-World End-to-End Scenarios (Headless Chrome/Edge CDP)', () => {
  it('T4-S1: Storefront Visitor Browse Flow (/, FAQ toggle, /products filter/search/sort, /products/netflix-premium, FloatingSupport)', async () => {
    browser.clearErrors();

    await browser.goto(`${BASE_URL}/`);
    await browser.waitForSelector('h1');

    // FAQ Expand all / Collapse all
    await browser.clickByText('#faq button', 'Expand all');
    const allOpen = await browser.evaluate(() => {
      const ds = Array.from(document.querySelectorAll('#faq details'));
      return ds.length > 0 && ds.every((d) => d.open);
    });
    assert.equal(allOpen, true, 'All FAQ details should open on Expand all');

    await browser.clickByText('#faq button', 'Collapse all');
    const anyOpen = await browser.evaluate(() =>
      Array.from(document.querySelectorAll('#faq details')).some((d) => d.open)
    );
    assert.equal(anyOpen, false, 'All FAQ details should collapse on Collapse all');

    // /products filter + search + sort
    await browser.goto(`${BASE_URL}/products`);
    await browser.waitForSelector('#catalog-search');
    await browser.clickByText('section[aria-label="Catalog filters"] button', 'AI & Productivity');
    await browser.fill('#catalog-search', 'Claude');
    await browser.select('#catalog-sort', 'price-low');
    await browser.waitForFunction(() =>
      (document.querySelector('#catalog-grid')?.textContent || '').includes('Claude')
    );

    // /products/netflix-premium variant selection -> Total Payable update
    await browser.goto(`${BASE_URL}/products/netflix-premium`);
    await browser.waitForSelector('h1');
    await browser.clickByText('button', 'Private Account');
    await browser.waitForFunction(() =>
      (document.body.textContent || '').includes('1,290')
    );

    // FloatingSupport safe https:// links
    await browser.clickByText('button', '24/7 Help');
    await browser.waitForSelector('[role="dialog"][aria-label="24/7 Support channels"]');
    const supportHrefs = await browser.evaluate(() =>
      Array.from(document.querySelectorAll('[role="dialog"][aria-label="24/7 Support channels"] a')).map((a) =>
        a.getAttribute('href') || ''
      )
    );
    assert.ok(supportHrefs.length >= 3);
    for (const href of supportHrefs) {
      assert.match(href, /^https:\/\//i, `Expected https:// support link, got ${href}`);
    }

    assertZeroBrowserErrors(browser, 'T4-S1 Storefront Browse');
  });

  it('T4-S2: Cart, canvas-confetti & Native Popover/Dialog Persistence Flow', async () => {
    browser.clearErrors();
    await browser.goto(`${BASE_URL}/`);
    await browser.evaluate(() => {
      localStorage.removeItem('digital_home_cart_v1');
    });
    await browser.reload();

    // Add item from product detail ("Add to Cart" triggers CartContext addItem + confetti toast)
    await browser.goto(`${BASE_URL}/products/netflix-premium`);
    await browser.clickByText('button', 'Add to Cart');
    await browser.waitForFunction(() => {
      const toast = document.querySelector('#cart-celebration-toast');
      return Boolean(toast && (toast.textContent || '').includes('Added to Cart!'));
    }, 8000);

    await waitForCartCount(browser, 1);

    // Reload -> localStorage persistence
    await browser.reload();
    await waitForCartCount(browser, 1);

    // Open the centered Water-Bloom <dialog>, increment -> 2 items, remove -> 0 items
    await browser.click('button[aria-label^="Open cart with"]');
    await browser.waitForSelector('dialog[open]');
    await browser.click('button[aria-label^="Increase quantity of"]');
    await waitForCartCount(browser, 2);

    await browser.click('button[aria-label^="Remove "]');
    await waitForCartCount(browser, 0);

    assertZeroBrowserErrors(browser, 'T4-S2 Cart & Confetti');
  });

  it('T4-S2b: Dedicated /checkout Page, Order Submission & Printable Invoice + WhatsApp Flow', async () => {
    const snap = captureStoreSnapshot();
    try {
      browser.clearErrors();
      await browser.goto(`${BASE_URL}/`);
      await browser.evaluate(() => {
        localStorage.removeItem('digital_home_cart_v1');
      });

      // 1. Direct visit to /checkout with empty cart renders clean empty-cart card
      await browser.goto(`${BASE_URL}/checkout`);
      await browser.waitForSelector('[data-testid="empty-checkout-card"]');

      // 1b. Unauthenticated POST /api/orders must be rejected with 401
      const unauthOrderRes = await request(BASE_URL, '/api/orders', {
        method: 'POST',
        sameOrigin: true,
        body: {
          customer_name: 'Unauth Attempt',
          whatsapp_number: '01712345678',
          payment_method: 'bkash',
          transaction_id: 'UNAUTH1234',
          items: [{ product_id: 'prod_netflix', variant_id: 'var_nf_1m_shared', quantity: 1 }],
        },
      });
      assert.equal(unauthOrderRes.status, 401, 'Expected 401 when placing order without customer login');

      // 2. Clicking "Buy" on homepage PopularStrip routes directly to /checkout
      await browser.goto(`${BASE_URL}/`);
      await browser.clickByText('#popular-plans article button', 'Buy');
      await browser.waitForFunction(() => window.location.pathname === '/checkout', 8000);

      // Cart dialog must NOT be open on /checkout
      const drawerOpen = await browser.evaluate(() =>
        Boolean(document.querySelector('dialog[open]'))
      );
      assert.equal(drawerOpen, false, 'Expected cart dialog to stay closed on /checkout');

      // 2b. Logged-out customer sees the Account Gate before they can place an order
      await browser.waitForSelector('[data-testid="checkout-auth-gate"]', 8000);
      const uniqueEmail = `e2e-buyer-${Date.now()}@example.com`;
      await browser.fill('[data-testid="checkout-auth-gate"] input[name="full_name"]', 'Checkout E2E Buyer');
      await browser.fill('[data-testid="checkout-auth-gate"] input[name="whatsapp_number"]', '01712345678');
      await browser.fill('[data-testid="checkout-auth-gate"] input[name="email"]', uniqueEmail);
      await browser.fill('[data-testid="checkout-auth-gate"] input[name="password"]', 'BuyerPass2026!');
      await browser.click('[data-testid="checkout-auth-gate"] button[type="submit"]');

      // 3. Fill remaining checkout form fields and submit -> saves order & renders Invoice card
      await browser.waitForSelector('input[name="transaction_id"]', 8000);
      await browser.fill('input[name="transaction_id"]', 'E2ETRX998877');
      await browser.fill('input[name="sender_number"]', '01712345678');
      await browser.click('button[type="submit"]');

      await browser.waitForSelector('[data-testid="order-invoice-card"]', 10000);
      const invoiceCheck = await browser.evaluate(() => {
        const card = document.querySelector('[data-testid="order-invoice-card"]');
        const text = card?.textContent || '';
        const waLink = card?.querySelector('a[href^="https://wa.me/"]')?.getAttribute('href') || '';
        const hasDownloadBtn = Array.from(card?.querySelectorAll('button') || []).some((b) =>
          (b.textContent || '').includes('Download Invoice')
        );
        return { text, waLink, hasDownloadBtn };
      });

      assert.match(invoiceCheck.text, /Invoice #DH-\d{6}-[A-F0-9]{8}/);
      assert.match(invoiceCheck.text, /Order ID:\s*ord_[a-f0-9]{16}/);
      assert.match(invoiceCheck.text, /Seal:\s*VRF-[A-F0-9]{4}-[A-F0-9]{4}/);
      assert.match(invoiceCheck.text, /Checkout E2E Buyer/);
      assert.match(invoiceCheck.text, /E2ETRX998877/);
      assert.match(invoiceCheck.text, /Pending Verification/i);
      assert.equal(invoiceCheck.hasDownloadBtn, true, 'Expected Download Invoice button');
      assert.ok(
        invoiceCheck.waLink.startsWith('https://wa.me/') &&
          invoiceCheck.waLink.includes('ORDER%20INVOICE') &&
          invoiceCheck.waLink.includes('Verification%20Seal') &&
          invoiceCheck.waLink.includes('Order%20ID'),
        `Expected WhatsApp invoice link with Order ID & Verification Seal, got: ${invoiceCheck.waLink}`
      );

      assertZeroBrowserErrors(browser, 'T4-S2b Dedicated Checkout & Invoice');
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T4-S3: Admin Auth Lifecycle in Headless Browser (redirect -> login -> KPI -> logout -> 401)', async () => {
    browser.clearErrors();

    // Unauthenticated /admin -> redirects to /admin/login
    await browser.goto(`${BASE_URL}/admin`);
    const redirectedUrl = await browser.currentUrl();
    assert.ok(redirectedUrl.includes('/admin/login'), `Expected /admin/login, got ${redirectedUrl}`);

    // Login
    await loginInBrowser(browser);
    await browser.waitForFunction(() => {
      const txt = (document.body.innerText || '').toLowerCase();
      return txt.includes('active subscriptions') && txt.includes('at a glance');
    });
    assertZeroBrowserErrors(browser, 'T4-S3 Admin Login & Dashboard');

    // Logout
    await browser.clickByText('aside button', 'Log Out');
    await browser.waitForFunction(() => window.location.pathname.startsWith('/admin/login'), 10000);

    // Verify API returns 401 in browser context after logout
    const apiStatus = await browser.evaluate(async () => {
      const r = await fetch('/api/admin/products');
      return r.status;
    });
    assert.equal(apiStatus, 401);
  });

  it('T4-S4: Full Admin Product CRUD -> Storefront Reflection -> Cleanup', async () => {
    const snap = captureStoreSnapshot();
    const uniqueSlug = `e2e-crud-plan-${Date.now()}`;
    const uniqueName = `E2E CRUD Plan ${Date.now().toString().slice(-4)}`;
    browser.clearErrors();

    try {
      await loginInBrowser(browser);
      await browser.goto(`${BASE_URL}/admin/products`);
      await browser.clickByText('button', 'Add Subscription');
      await browser.waitForSelector('dialog[open] #prod-name');

      await browser.fill('#prod-name', uniqueName);
      await browser.fill('#prod-slug', uniqueSlug);
      await browser.fill('#prod-tagline', 'Automated E2E verification plan');
      await browser.click('dialog[open] button[type="submit"]');

      await browser.waitForFunction(
        (slug) => (document.body.textContent || '').includes(`/products/${slug}`),
        10000,
        uniqueSlug
      );

      // Verify on /products and /products/<slug>
      await browser.goto(`${BASE_URL}/products`);
      const onCatalog = await browser.evaluate((name) => (document.body.textContent || '').includes(name), uniqueName);
      assert.equal(onCatalog, true, 'Created product should appear on /products');

      await browser.goto(`${BASE_URL}/products/${uniqueSlug}`);
      const onDetail = await browser.evaluate((name) => (document.body.textContent || '').includes(name), uniqueName);
      assert.equal(onDetail, true, 'Created product detail page should render');

      // Toggle Active -> Hidden, then Delete
      await browser.goto(`${BASE_URL}/admin/products`);
      await browser.evaluate((name) => {
        const rows = Array.from(document.querySelectorAll('tbody tr'));
        const row = rows.find((r) => (r.textContent || '').includes(name));
        const toggleBtn = row?.querySelector('button[aria-pressed]');
        toggleBtn?.click();
      }, uniqueName);
      await browser.waitForFunction(
        (name) => (document.body.innerText || '').includes(`${name} hidden on storefront.`),
        8000,
        uniqueName
      );

      await browser.click(`button[aria-label="Delete ${uniqueName}"]`);
      await browser.waitForFunction(
        ({ name, slug }) =>
          (document.body.innerText || '').includes(`Deleted "${name}".`) &&
          !(document.querySelector('tbody')?.innerText || '').includes(`/products/${slug}`),
        8000,
        { name: uniqueName, slug: uniqueSlug }
      );

      assertZeroBrowserErrors(browser, 'T4-S4 Admin Product CRUD');
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T4-S5: Admin Settings & Content Lifecycle -> Storefront Reflection -> Cleanup', async () => {
    const snap = captureStoreSnapshot();
    const testHeadline = `E2E Verified Headline ${Date.now().toString().slice(-4)}`;
    const testFaqQ = `E2E FAQ ${Date.now()}?`;
    const testRevName = `E2E Reviewer ${Date.now().toString().slice(-4)}`;
    browser.clearErrors();

    try {
      await loginInBrowser(browser);
      await browser.goto(`${BASE_URL}/admin/settings`);
      await browser.fill('#set-headline', testHeadline);
      await browser.click('button[type="submit"]');
      await browser.waitForFunction(() => (document.body.textContent || '').includes('Site settings saved'), 8000);

      assertZeroBrowserErrors(browser, 'T4-S5 Settings Save');

      // Verify javascript: URL rejected via API in authenticated browser session (intentional 400)
      const xssRejectStatus = await browser.evaluate(async () => {
        const r = await fetch('/api/admin/settings', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            hero_headline: 'Test',
            whatsapp_url: 'javascript:alert(1)',
          }),
        });
        return r.status;
      });
      assert.equal(xssRejectStatus, 400);
      browser.clearErrors();

      // Verify updated headline on /
      await browser.goto(`${BASE_URL}/`);
      const heroText = await browser.textContent('h1');
      assert.ok(heroText.includes(testHeadline), `Expected hero h1 to include ${testHeadline}`);

      // Add & delete Review + FAQ on /admin/content
      await browser.goto(`${BASE_URL}/admin/content`);
      await browser.fill('#rev-name', testRevName);
      await browser.fill('#rev-plan', 'Netflix 4K');
      await browser.fill('#rev-comment', 'Verified E2E review text.');
      await browser.clickByText('form button[type="submit"]', 'Add Review');
      await browser.waitForFunction(
        (name) => (document.body.textContent || '').includes(name),
        8000,
        testRevName
      );

      await browser.clickByText('button', 'FAQs (');
      await browser.fill('#faq-question', testFaqQ);
      await browser.fill('#faq-answer', 'Verified E2E FAQ answer.');
      await browser.clickByText('form button[type="submit"]', 'Add FAQ');
      await browser.waitForFunction(
        (q) => (document.body.textContent || '').includes(q),
        8000,
        testFaqQ
      );

      // Verify FAQ & Review appear on / (wait for streamed Suspense content)
      await browser.goto(`${BASE_URL}/`);
      await browser.waitForFunction(
        ({ q, rev }) => {
          const text = document.body.innerText || '';
          return text.includes(q) && text.includes(rev);
        },
        8000,
        { q: testFaqQ, rev: testRevName }
      );

      // Cleanup via UI
      await browser.goto(`${BASE_URL}/admin/content`);
      await browser.click(`button[aria-label="Delete review by ${testRevName}"]`);
      await browser.waitForFunction(
        (name) =>
          (document.body.innerText || '').includes('Deleted customer review.') &&
          !(document.body.innerText || '').includes(name),
        8000,
        testRevName
      );
      await browser.clickByText('button', 'FAQs (');
      await browser.click(`button[aria-label="Delete FAQ ${testFaqQ}"]`);
      await browser.waitForFunction(
        (q) =>
          (document.body.innerText || '').includes('Deleted FAQ item.') &&
          !(document.body.innerText || '').includes(q),
        8000,
        testFaqQ
      );

      assertZeroBrowserErrors(browser, 'T4-S5 Settings & Content');
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T4-S6: Admin Order Status Management & Persistence Across Reload', async () => {
    const snap = captureStoreSnapshot();
    browser.clearErrors();

    const orderSelect = 'select[aria-label="Status for order DH-261130-03"]';
    try {
      await loginInBrowser(browser);
      await browser.goto(`${BASE_URL}/admin/orders`);
      await browser.waitForSelector(orderSelect);

      await browser.clickByText('button', 'pending');
      await browser.select(orderSelect, 'delivered');
      await browser.waitForFunction(() => (document.body.textContent || '').includes('Order updated to "delivered"'));

      await browser.reload();
      await browser.waitForSelector(orderSelect);
      const persisted = await browser.evaluate(
        (sel) => document.querySelector(sel)?.value,
        orderSelect
      );
      assert.equal(persisted, 'delivered');

      // Restore back to pending
      await browser.select(orderSelect, 'pending');
      await browser.waitForFunction(() => (document.body.textContent || '').includes('Order updated to "pending"'));

      assertZeroBrowserErrors(browser, 'T4-S6 Order Status');
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T4-S8: Bundle Runway editor: change a setup, place a pin, publish, then hide it', async () => {
    const snap = captureStoreSnapshot();
    browser.clearErrors();
    const runwayText = async () => {
      await browser.goto(`${BASE_URL}/`);
      await browser.waitForSelector('#bundle-runway h3');
      return browser.evaluate(() => document.querySelector('#bundle-runway')?.textContent || '');
    };
    const publish = async () => {
      await browser.clickByText('form button[type="submit"]', 'Publish Changes');
      await browser.waitForFunction(() => (document.body.textContent || '').includes('saved & published!'));
    };
    try {
      await loginInBrowser(browser);
      await browser.goto(`${BASE_URL}/admin/pages`);
      await browser.clickByText('button', 'Bundle Runway (');
      await browser.fill('#rw-heading', 'E2E Setups');
      await browser.fill('#rw-title', 'E2E Movie Corner');
      await browser.select('select[aria-label="Tablet plan"]', 'prod_spotify');
      await browser.evaluate(() => {
        const preview = document.querySelector('[data-testid="runway-preview"]');
        const box = preview.getBoundingClientRect();
        preview.dispatchEvent(
          new MouseEvent('click', { bubbles: true, clientX: box.left + box.width * 0.2, clientY: box.top + box.height * 0.3 })
        );
      });
      await publish();

      const live = await runwayText();
      assert.ok(live.includes('E2E Setups') && live.includes('E2E Movie Corner') && live.includes('Spotify Premium'));
      const saved = readStoreJsonSafe().site_settings.bundle_runway.setups[0];
      assert.equal(saved.items[1].product_id, 'prod_spotify');
      assert.ok(Math.abs(saved.items[0].x_pct - 20) < 1 && Math.abs(saved.items[0].y_pct - 30) < 1);

      await browser.goto(`${BASE_URL}/admin/pages`);
      await browser.clickByText('button', 'Bundle Runway (');
      await browser.click('button[aria-label="Show E2E Movie Corner on the home page"]');
      await publish();
      assert.equal((await runwayText()).includes('E2E Movie Corner'), false);

      assertZeroBrowserErrors(browser, 'T4-S8 Bundle Runway editor');
    } finally {
      restoreStoreSnapshot(snap);
    }
  });

  it('T4-S7: Security Posture Regression Across All 9 Pages & Byte-Exact Store Restore', async () => {
    browser.clearErrors();
    await loginInBrowser(browser);

    const allPages = [
      '/',
      '/products',
      '/products/netflix-premium',
      '/checkout',
      '/admin/login',
      '/admin',
      '/admin/products',
      '/admin/orders',
      '/admin/content',
      '/admin/settings',
    ];

    const adminCookie = (await loginAsAdmin(BASE_URL, { ip: '198.51.100.40' })).cookieHeader;

    for (const route of allPages) {
      await browser.goto(`${BASE_URL}${route}`);
      if (route === '/admin/login') {
        const anonRes = await request(BASE_URL, route);
        assert.equal(anonRes.status, 200, 'Expected HTTP 200 for unauthenticated /admin/login');
        assert.equal(anonRes.headers.get('x-frame-options')?.toUpperCase(), 'DENY');
        assert.equal(anonRes.headers.get('x-content-type-options')?.toLowerCase(), 'nosniff');
        assert.equal(anonRes.headers.get('x-powered-by'), null);

        const authRes = await request(BASE_URL, route, { cookie: adminCookie });
        assert.equal(authRes.status, 307, 'Expected authenticated /admin/login to redirect (307) to /admin');
        continue;
      }

      const hRes = await request(BASE_URL, route, { cookie: adminCookie });
      assert.equal(hRes.status, 200, `Expected HTTP 200 for ${route}`);
      assert.equal(hRes.headers.get('x-frame-options')?.toUpperCase(), 'DENY');
      assert.equal(hRes.headers.get('x-content-type-options')?.toLowerCase(), 'nosniff');
      assert.equal(hRes.headers.get('x-powered-by'), null);
    }

    assertZeroBrowserErrors(browser, 'T4-S7 All 9 Pages Regression');

    // Verify store restore produces byte-exact SHA-256 and zero .tmp files
    restoreStoreSnapshot(suiteSnapshot);
    const restored = captureStoreSnapshot();
    assert.equal(restored.sha256, suiteSnapshot.sha256);
    assert.deepEqual(findLeftoverTempFiles(), []);
  });
});
