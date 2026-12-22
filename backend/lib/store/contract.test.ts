import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import { DEFAULT_SITE_SETTINGS, PRODUCTS } from '@/data/products';
import type { Coupon, Order, Product } from '@/types/store';
import { LocalCmsRepository } from './local-adapter';
import { CmsRepositoryError, type CmsRepository } from './repository';
import { SupabaseCmsRepository } from './supabase-adapter';

interface ContractHarness {
  repo: CmsRepository;
  adminToken?: string;
  cleanup: () => Promise<void>;
}

function makeTestProduct(suffix: string, slugOverride?: string): Product {
  const base = PRODUCTS[0];
  return {
    ...base,
    id: `prod_ct_${suffix}`,
    slug: slugOverride ?? `contract-prod-${suffix}`,
    name: `Contract Product ${suffix}`,
    short_name: `CP ${suffix}`,
    variants: [
      {
        id: `var_ct_${suffix}_1`,
        product_id: `prod_ct_${suffix}`,
        label: '1 Month Private',
        duration_months: 1,
        price_bdt: 500,
        delivery_type: 'Private Account',
        is_default: true,
      },
    ],
    starting_price_bdt: 500,
  };
}

function makeTestOrder(
  suffix: string,
  overrides: Partial<Order> = {}
): Order {
  return {
    id: `ord_ct_${suffix}`,
    order_number: `DH-CT-${suffix.toUpperCase()}`,
    customer_name: 'Contract Buyer',
    customer_email: 'buyer@example.com',
    whatsapp_number: '01711223344',
    payment_method: 'bkash',
    sender_number: '01711223344',
    transaction_id: `TRX_${suffix}`,
    plan_summary: 'Contract Product · 1 Month Private (x1)',
    items: [
      {
        id: `prod_ct_${suffix}:var_ct_${suffix}_1`,
        product_id: `prod_ct_${suffix}`,
        slug: `contract-prod-${suffix}`,
        product_name: 'Contract Product',
        variant_id: `var_ct_${suffix}_1`,
        variant_label: '1 Month Private',
        price_bdt: 500,
        quantity: 1,
        brand_gradient: 'from-indigo-500 to-violet-600',
        icon_key: 'netflix',
      },
    ],
    total_bdt: 500,
    status: 'pending',
    admin_note: 'Internal secret admin note',
    n8n_webhook_dispatched: false,
    created_at: new Date().toISOString(),
    ...overrides,
  };
}

function registerContractSuite(
  adapterLabel: string,
  setupHarness: () => Promise<ContractHarness | null>
) {
  describe(`CmsRepository Contract Suite — ${adapterLabel}`, () => {
    let harness: ContractHarness | null = null;
    const createdProductIds: string[] = [];
    const createdCouponIds: string[] = [];
    const createdReviewIds: string[] = [];
    const createdFaqIds: string[] = [];

    before(async () => {
      harness = await setupHarness();
    });

    after(async () => {
      if (!harness) return;
      const ctx = { authToken: harness.adminToken };
      for (const id of createdProductIds) {
        await harness.repo.deleteProduct(id, ctx).catch(() => undefined);
      }
      for (const id of createdCouponIds) {
        await harness.repo.deleteCoupon(id, ctx).catch(() => undefined);
      }
      for (const id of createdReviewIds) {
        await harness.repo.deleteReview(id, ctx).catch(() => undefined);
      }
      for (const id of createdFaqIds) {
        await harness.repo.deleteFaq(id, ctx).catch(() => undefined);
      }
      await harness.cleanup();
    });

    it('supports full CRUD & conflict detection across products, coupons, reviews, faqs, and settings', async (t) => {
      if (!harness) {
        t.skip(`${adapterLabel} environment not configured`);
        return;
      }
      const { repo, adminToken } = harness;
      const ctx = { authToken: adminToken };
      const tag = randomUUID().slice(0, 8);

      // 1. Product upsert + duplicate slug conflict
      const prod1 = makeTestProduct(`p1_${tag}`, `ct-slug-${tag}`);
      createdProductIds.push(prod1.id);
      const savedProd = await repo.upsertProduct(prod1, ctx);
      assert.equal(savedProd.id, prod1.id);
      assert.equal(savedProd.slug, `ct-slug-${tag}`);

      const prodConflict = makeTestProduct(`p2_${tag}`, `ct-slug-${tag}`);
      createdProductIds.push(prodConflict.id);
      await assert.rejects(
        () => repo.upsertProduct(prodConflict, ctx),
        (err: unknown) =>
          err instanceof CmsRepositoryError && err.code === 'CONFLICT'
      );

      // 2. Coupon upsert + discount calculation + duplicate code conflict
      const cpn1: Coupon = {
        id: `cpn_ct1_${tag}`,
        code: `CTCODE_${tag.toUpperCase()}`,
        discount_type: 'fixed_bdt',
        discount_value: 120,
        min_order_bdt: 300,
        max_uses: 5,
        used_count: 0,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      createdCouponIds.push(cpn1.id);
      const savedCoupon = await repo.upsertCoupon(cpn1, ctx);
      assert.equal(savedCoupon.code, cpn1.code);

      const discount = await repo.computeVerifiedCouponDiscountBdt(
        cpn1.code,
        500
      );
      assert.equal(discount, 120);

      const cpnConflict: Coupon = {
        ...cpn1,
        id: `cpn_ct2_${tag}`,
      };
      createdCouponIds.push(cpnConflict.id);
      await assert.rejects(
        () => repo.upsertCoupon(cpnConflict, ctx),
        (err: unknown) =>
          err instanceof CmsRepositoryError && err.code === 'CONFLICT'
      );

      // 3. Review & FAQ CRUD
      const revId = `rev_ct_${tag}`;
      createdReviewIds.push(revId);
      const savedRev = await repo.upsertReview(
        {
          id: revId,
          customer_name: 'Rahim Uddin',
          initials: 'RU',
          city: 'Dhaka',
          rating: 5,
          plan_tag: 'Netflix · 1M',
          product_slug: 'netflix-premium',
          comment: 'Fast delivery via WhatsApp!',
          verified: true,
          avatar_gradient: 'from-indigo-500 to-violet-600',
          created_at: new Date().toISOString(),
        },
        ctx
      );
      assert.equal(savedRev.id, revId);

      const faqId = `faq_ct_${tag}`;
      createdFaqIds.push(faqId);
      const savedFaq = await repo.upsertFaq(
        {
          id: faqId,
          question: 'How fast is activation?',
          answer: 'Within 2-10 minutes.',
          sort_order: 50,
          is_active: true,
        },
        ctx
      );
      assert.equal(savedFaq.id, faqId);

      // 4. Site settings round-trip
      const prevPublic = await repo.readPublicSnapshot();
      const updatedSettings = await repo.saveSiteSettings(
        {
          ...prevPublic.site_settings,
          site_tagline: `Contract Tagline ${tag}`,
        },
        ctx
      );
      assert.equal(updatedSettings.site_tagline, `Contract Tagline ${tag}`);
      await repo.saveSiteSettings(DEFAULT_SITE_SETTINGS, ctx);
    });

    it('serializes concurrent writes without lost updates or JSON corruption', async (t) => {
      if (!harness) {
        t.skip(`${adapterLabel} environment not configured`);
        return;
      }
      const { repo, adminToken } = harness;
      const ctx = { authToken: adminToken };
      const tag = randomUUID().slice(0, 8);

      const batch = Array.from({ length: 12 }, (_, idx) => {
        const prod = makeTestProduct(`conc_${tag}_${idx}`, `conc-${tag}-${idx}`);
        createdProductIds.push(prod.id);
        return repo.upsertProduct(prod, ctx);
      });

      const results = await Promise.all(batch);
      assert.equal(results.length, 12);

      const snapshot = await repo.readAdminSnapshot(ctx);
      const persistedIds = new Set(snapshot.products.map((p) => p.id));
      for (let idx = 0; idx < 12; idx += 1) {
        assert.equal(
          persistedIds.has(`prod_ct_conc_${tag}_${idx}`),
          true,
          `Missing concurrent product #${idx}`
        );
      }
    });

    it('enforces atomic coupon max_uses cap under concurrent redemptions and rolls back on order conflict', async (t) => {
      if (!harness) {
        t.skip(`${adapterLabel} environment not configured`);
        return;
      }
      const { repo, adminToken } = harness;
      const ctx = { authToken: adminToken };
      const tag = randomUUID().slice(0, 8);
      const couponCode = `CAP2_${tag.toUpperCase()}`;
      const couponId = `cpn_cap_${tag}`;
      createdCouponIds.push(couponId);

      await repo.upsertCoupon(
        {
          id: couponId,
          code: couponCode,
          discount_type: 'fixed_bdt',
          discount_value: 100,
          min_order_bdt: 200,
          max_uses: 2,
          used_count: 0,
          is_active: true,
          created_at: new Date().toISOString(),
        },
        ctx
      );

      // Fire 6 concurrent order creations using a max_uses=2 coupon
      const attempts = await Promise.allSettled(
        Array.from({ length: 6 }, (_, idx) =>
          repo.createOrder(makeTestOrder(`cap_${tag}_${idx}`), {
            customerId: `cus_cap_${idx}`,
            couponCode,
            subtotalBdt: 500,
          })
        )
      );

      const fulfilled = attempts.filter(
        (r): r is PromiseFulfilledResult<Order> => r.status === 'fulfilled'
      );
      const exhausted = attempts.filter(
        (r): r is PromiseRejectedResult =>
          r.status === 'rejected' &&
          r.reason instanceof CmsRepositoryError &&
          r.reason.code === 'COUPON_EXHAUSTED'
      );

      assert.equal(fulfilled.length, 2, 'Exactly 2 redemptions must succeed');
      assert.equal(
        exhausted.length,
        4,
        'Remaining 4 concurrent redemptions must fail with COUPON_EXHAUSTED'
      );
      for (const ok of fulfilled) {
        assert.equal(ok.value.total_bdt, 400);
      }

      const exhaustedCoupon = await repo.findActiveCouponByCode(couponCode);
      assert.equal(exhaustedCoupon?.used_count, 2);
      assert.equal(
        await repo.computeVerifiedCouponDiscountBdt(couponCode, 500),
        0
      );

      // Verify rollback: duplicate order_number conflict must NOT increment coupon used_count
      const rollbackCode = `RB_${tag.toUpperCase()}`;
      const rollbackCouponId = `cpn_rb_${tag}`;
      createdCouponIds.push(rollbackCouponId);
      await repo.upsertCoupon(
        {
          id: rollbackCouponId,
          code: rollbackCode,
          discount_type: 'fixed_bdt',
          discount_value: 50,
          min_order_bdt: 100,
          max_uses: 3,
          used_count: 0,
          is_active: true,
          created_at: new Date().toISOString(),
        },
        ctx
      );

      const firstOrder = await repo.createOrder(makeTestOrder(`rb1_${tag}`), {
        customerId: 'cus_rb_1',
        couponCode: rollbackCode,
        subtotalBdt: 500,
      });

      await assert.rejects(
        () =>
          repo.createOrder(
            makeTestOrder(`rb2_${tag}`, {
              order_number: firstOrder.order_number, // triggers CONFLICT
            }),
            {
              customerId: 'cus_rb_2',
              couponCode: rollbackCode,
              subtotalBdt: 500,
            }
          ),
        (err: unknown) =>
          err instanceof CmsRepositoryError && err.code === 'CONFLICT'
      );

      const afterRollback = await repo.findActiveCouponByCode(rollbackCode);
      assert.equal(
        afterRollback?.used_count,
        1,
        'Failed conflicting order insert must not leak coupon used_count'
      );
    });

    it('allows a coupon once per customer, keeps its count when edited, and clears deleted customers', async (t) => {
      if (!harness) {
        t.skip(`${adapterLabel} environment not configured`);
        return;
      }
      const { repo, adminToken } = harness;
      const ctx = { authToken: adminToken };
      const tag = randomUUID().slice(0, 8);
      const customerId = `cus_once_${tag}`;
      const coupon: Coupon = {
        id: `cpn_once_${tag}`,
        code: `ONCE_${tag.toUpperCase()}`,
        discount_type: 'fixed_bdt',
        discount_value: 100,
        min_order_bdt: 200,
        max_uses: 10,
        is_active: true,
        created_at: new Date().toISOString(),
      };
      createdCouponIds.push(coupon.id);
      await repo.upsertCoupon(coupon, ctx);

      const orderWithCoupon = (suffix: string, id = customerId) =>
        repo.createOrder(makeTestOrder(`once${suffix}_${tag}`), {
          customerId: id,
          couponCode: coupon.code,
          subtotalBdt: 500,
        });

      // Sent at the same moment, still only one gets the discount
      const attempts = await Promise.allSettled([1, 2, 3].map((n) => orderWithCoupon(String(n))));
      const accepted = attempts.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : []));
      const refused = attempts.filter(
        (r) =>
          r.status === 'rejected' &&
          r.reason instanceof CmsRepositoryError &&
          r.reason.code === 'COUPON_ALREADY_USED'
      );
      assert.equal(accepted.length, 1);
      assert.equal(refused.length, 2);
      assert.equal(accepted[0].coupon_code, coupon.code);
      assert.equal((await orderWithCoupon('4', `cus_other_${tag}`)).total_bdt, 400);

      // The admin form does not send the count
      await repo.upsertCoupon({ ...coupon, discount_value: 90 }, ctx);
      assert.equal((await repo.findActiveCouponByCode(coupon.code))?.used_count, 2);

      await repo.updateOrder(accepted[0].id, { status: 'cancelled' }, ctx);
      assert.equal((await orderWithCoupon('5')).total_bdt, 410, 'A cancelled order frees the coupon');

      await repo.clearCustomerFromOrders(customerId);
      assert.deepEqual(await repo.listCustomerOrders({ customerId }), []);
      const kept = (await repo.readAdminSnapshot(ctx)).orders.filter((o) => o.coupon_code === coupon.code);
      assert.equal(kept.length, 3);
      const cleared = kept.filter((o) => o.customer_name === 'Deleted customer');
      assert.equal(cleared.length, 2);
      for (const order of cleared) {
        assert.equal(order.customer_email + order.whatsapp_number + order.sender_number, '');
        assert.equal(order.customer_id, undefined);
        assert.ok(order.transaction_id && order.total_bdt);
      }
    });

    it('strictly isolates customer order lookups by customer_id and strips admin_note', async (t) => {
      if (!harness) {
        t.skip(`${adapterLabel} environment not configured`);
        return;
      }
      const { repo } = harness;
      const tag = randomUUID().slice(0, 8);
      const aliceId = `cus_alice_${tag}`;
      const bobId = `cus_bob_${tag}`;
      const sharedEmail = `alice-${tag}@example.com`;

      const aliceOrder = await repo.createOrder(
        makeTestOrder(`alice_${tag}`, {
          customer_email: sharedEmail,
          admin_note: 'Secret delivery note for admin eyes only',
        }),
        { customerId: aliceId, subtotalBdt: 500 }
      );

      // Bob maliciously enters Alice's email while authenticated as bobId
      const bobOrder = await repo.createOrder(
        makeTestOrder(`bob_${tag}`, {
          customer_email: sharedEmail,
          admin_note: 'Bob secret admin note',
        }),
        { customerId: bobId, subtotalBdt: 500 }
      );

      const aliceOrders = await repo.listCustomerOrders({
        customerId: aliceId,
        customerEmail: sharedEmail,
      });
      const aliceOrderIds = aliceOrders.map((o) => o.id);
      assert.equal(aliceOrderIds.includes(aliceOrder.id), true);
      assert.equal(
        aliceOrderIds.includes(bobOrder.id),
        false,
        'Alice must never see orders owned by Bob customer_id even with matching email'
      );
      for (const o of aliceOrders) {
        assert.equal(o.admin_note, undefined, 'admin_note must be stripped');
      }

      assert.equal(
        await repo.getCustomerOrderById(bobOrder.id, {
          customerId: aliceId,
          customerEmail: sharedEmail,
        }),
        null,
        'getCustomerOrderById must block cross-customer BOLA lookup'
      );

      const ownLookup = await repo.getCustomerOrderById(aliceOrder.id, {
        customerId: aliceId,
        customerEmail: sharedEmail,
      });
      assert.equal(ownLookup?.id, aliceOrder.id);
      assert.equal(ownLookup?.admin_note, undefined);
    });
  });
}

// 1. Always run contract suite against isolated LocalCmsRepository
registerContractSuite('LocalCmsRepository', async () => {
  const tempDir = await fs.mkdtemp(
    path.join(os.tmpdir(), 'dh-cms-contract-')
  );
  const storePath = path.join(tempDir, 'cms-store.json');
  const repo = new LocalCmsRepository({
    storePath,
    enforceEnvPolicy: false,
  });
  return {
    repo,
    cleanup: async () => {
      await fs.rm(tempDir, { recursive: true, force: true });
    },
  };
});

// 2. Run identical contract suite against SupabaseCmsRepository when staging env vars are explicitly configured
registerContractSuite('SupabaseCmsRepository (Staging)', async () => {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  const service = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  const adminJwt = process.env.SUPABASE_CONTRACT_ADMIN_JWT?.trim();

  if (!url || !anon || !service || !adminJwt) {
    return null;
  }

  return {
    repo: new SupabaseCmsRepository(),
    adminToken: adminJwt,
    cleanup: async () => {},
  };
});
