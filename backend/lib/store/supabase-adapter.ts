import { DEFAULT_SITE_SETTINGS } from '@/data/products';
import type {
  CmsSnapshot,
  Coupon,
  FaqItem,
  Order,
  OrderStatus,
  Product,
  Review,
  SiteSettings,
} from '@/types/store';
import {
  getSupabaseEnv,
  supabaseQuery,
  supabaseRest,
  supabaseRpc,
} from '../supabase-rest';
import {
  sanitizeCoupon,
  sanitizeFaq,
  sanitizeOrder,
  sanitizeProduct,
  sanitizeReview,
  sanitizeSiteSettings,
} from '../validation';
import {
  buildSeedSnapshot,
  calculateCouponDiscount,
  CmsRepositoryError,
  matchesCustomerOrderOwner,
  sanitizeSnapshot,
  type AdminAuthContext,
  type CmsRepository,
  type CreateOrderOptions,
  type CustomerOrderQuery,
} from './repository';

function assertSupabaseAuthToken(ctx?: AdminAuthContext): string {
  const token = ctx?.authToken?.trim() ?? '';
  if (!token) {
    throw new CmsRepositoryError(
      'UNAUTHORIZED',
      'Missing Supabase admin auth token.'
    );
  }
  return token;
}

function toSupabaseSiteSettingsRow(settings: SiteSettings) {
  return {
    ...settings,
    logo_url: settings.logo_url ?? null,
    favicon_url: settings.favicon_url ?? null,
  };
}

function toSupabaseProductRow(product: Product) {
  return {
    ...product,
    icon_url: product.icon_url ?? null,
    thumbnail_url: product.thumbnail_url ?? null,
    badge: product.badge ?? null,
    shared_copy: product.shared_copy ?? null,
    private_copy: product.private_copy ?? null,
    sort_order: product.sort_order ?? 0,
  };
}

function toSupabaseCouponRow(coupon: Coupon) {
  return {
    ...coupon,
    expires_at: coupon.expires_at ?? null,
    max_uses: coupon.max_uses ?? null,
    used_count: coupon.used_count ?? 0,
  };
}

function toSupabaseOrderInsertRow(order: Order) {
  return {
    ...order,
    customer_id: order.customer_id ?? null,
    status: 'pending' as const,
    n8n_webhook_dispatched: false,
    admin_note: order.admin_note ?? null,
  };
}

export class SupabaseCmsRepository implements CmsRepository {
  readonly source = 'supabase' as const;

  async readPublicSnapshot(): Promise<CmsSnapshot> {
    const [settingsRes, productsRes, reviewsRes, faqsRes] = await Promise.all([
      supabaseRest<SiteSettings[]>(
        supabaseQuery('site_settings').eq('id', 'default').limit(1),
        { authMode: 'anon' }
      ),
      supabaseRest<Product[]>(
        supabaseQuery('products')
          .select('*')
          .order([
            { column: 'sort_order', ascending: true },
            { column: 'created_at', ascending: true },
          ]),
        { authMode: 'anon' }
      ),
      supabaseRest<Review[]>(
        supabaseQuery('reviews')
          .select('*')
          .order([{ column: 'created_at', ascending: false }]),
        { authMode: 'anon' }
      ),
      supabaseRest<FaqItem[]>(
        supabaseQuery('faqs')
          .select('*')
          .order([{ column: 'sort_order', ascending: true }]),
        { authMode: 'anon' }
      ),
    ]);

    if (
      !settingsRes.ok ||
      !productsRes.ok ||
      !reviewsRes.ok ||
      !faqsRes.ok
    ) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase public CMS read failed (settings=${settingsRes.status}, products=${productsRes.status}, reviews=${reviewsRes.status}, faqs=${faqsRes.status}).`
      );
    }

    const fallback = buildSeedSnapshot();
    const remoteProducts = Array.isArray(productsRes.data)
      ? productsRes.data
          .map((p) => sanitizeProduct(p))
          .filter((p): p is Product => p !== null)
      : [];
    const remoteReviews = Array.isArray(reviewsRes.data)
      ? reviewsRes.data
          .map((r) => sanitizeReview(r))
          .filter((r): r is Review => r !== null)
      : [];
    const remoteFaqs = Array.isArray(faqsRes.data)
      ? faqsRes.data
          .map((f) => sanitizeFaq(f))
          .filter((f): f is FaqItem => f !== null)
      : [];

    return {
      site_settings: settingsRes.data?.[0]
        ? sanitizeSiteSettings(settingsRes.data[0], DEFAULT_SITE_SETTINGS)
        : fallback.site_settings,
      products: remoteProducts.length > 0 ? remoteProducts : fallback.products,
      orders: [],
      // An empty table means no reviews: never show the built-in sample reviews as real ones
      reviews: remoteReviews,
      faqs: remoteFaqs.length > 0 ? remoteFaqs : fallback.faqs,
      coupons: [],
    };
  }

  async readAdminSnapshot(ctx?: AdminAuthContext): Promise<CmsSnapshot> {
    const token = assertSupabaseAuthToken(ctx);
    const [
      settingsRes,
      productsRes,
      ordersRes,
      reviewsRes,
      faqsRes,
      couponsRes,
    ] = await Promise.all([
      supabaseRest<SiteSettings[]>(
        supabaseQuery('site_settings').eq('id', 'default').limit(1),
        { authMode: 'user', authToken: token }
      ),
      supabaseRest<Product[]>(
        supabaseQuery('products')
          .select('*')
          .order([
            { column: 'sort_order', ascending: true },
            { column: 'created_at', ascending: true },
          ]),
        { authMode: 'user', authToken: token }
      ),
      supabaseRest<Order[]>(
        supabaseQuery('orders')
          .select('*')
          .order([{ column: 'created_at', ascending: false }]),
        { authMode: 'user', authToken: token }
      ),
      supabaseRest<Review[]>(
        supabaseQuery('reviews')
          .select('*')
          .order([{ column: 'created_at', ascending: false }]),
        { authMode: 'user', authToken: token }
      ),
      supabaseRest<FaqItem[]>(
        supabaseQuery('faqs')
          .select('*')
          .order([{ column: 'sort_order', ascending: true }]),
        { authMode: 'user', authToken: token }
      ),
      supabaseRest<Coupon[]>(
        supabaseQuery('coupons')
          .select('*')
          .order([{ column: 'created_at', ascending: false }]),
        { authMode: 'user', authToken: token }
      ),
    ]);

    if (
      !settingsRes.ok ||
      !productsRes.ok ||
      !ordersRes.ok ||
      !reviewsRes.ok ||
      !faqsRes.ok ||
      !couponsRes.ok
    ) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase admin CMS read failed (settings=${settingsRes.status}, products=${productsRes.status}, orders=${ordersRes.status}, reviews=${reviewsRes.status}, faqs=${faqsRes.status}, coupons=${couponsRes.status}).`
      );
    }

    const fallback = buildSeedSnapshot();
    return {
      site_settings: settingsRes.data?.[0]
        ? sanitizeSiteSettings(settingsRes.data[0], DEFAULT_SITE_SETTINGS)
        : fallback.site_settings,
      products: Array.isArray(productsRes.data)
        ? productsRes.data
            .map((p) => sanitizeProduct(p))
            .filter((p): p is Product => p !== null)
        : [],
      orders: Array.isArray(ordersRes.data)
        ? ordersRes.data
            .map((o) => sanitizeOrder(o))
            .filter((o): o is Order => o !== null)
        : [],
      reviews: Array.isArray(reviewsRes.data)
        ? reviewsRes.data
            .map((r) => sanitizeReview(r))
            .filter((r): r is Review => r !== null)
        : [],
      faqs: Array.isArray(faqsRes.data)
        ? faqsRes.data
            .map((f) => sanitizeFaq(f))
            .filter((f): f is FaqItem => f !== null)
        : [],
      coupons: Array.isArray(couponsRes.data)
        ? couponsRes.data
            .map((c) => sanitizeCoupon(c))
            .filter((c): c is Coupon => c !== null)
        : [],
    };
  }

  async restoreSnapshot(
    raw: Partial<CmsSnapshot>,
    ctx?: AdminAuthContext
  ): Promise<CmsSnapshot> {
    const clean = sanitizeSnapshot(raw);
    assertSupabaseAuthToken(ctx);
    await this.saveSiteSettings(clean.site_settings, ctx);
    for (const prod of clean.products) {
      await this.upsertProduct(prod, ctx);
    }
    for (const rev of clean.reviews) {
      await this.upsertReview(rev, ctx);
    }
    for (const faq of clean.faqs) {
      await this.upsertFaq(faq, ctx);
    }
    for (const cpn of clean.coupons ?? []) {
      await this.upsertCoupon(cpn, ctx);
    }
    return clean;
  }

  async resetSnapshot(ctx?: AdminAuthContext): Promise<CmsSnapshot> {
    return this.restoreSnapshot(buildSeedSnapshot(), ctx);
  }

  async saveSiteSettings(
    settings: SiteSettings,
    ctx?: AdminAuthContext
  ): Promise<SiteSettings> {
    const normalized = sanitizeSiteSettings(settings, DEFAULT_SITE_SETTINGS);
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest<SiteSettings[]>(
      supabaseQuery('site_settings').onConflict('id'),
      {
        method: 'POST',
        authMode: 'user',
        authToken: token,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: [toSupabaseSiteSettingsRow(normalized)],
      }
    );
    if (!res.ok || !res.data?.[0]) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase site settings save failed (status=${res.status}).`
      );
    }
    return sanitizeSiteSettings(res.data[0], DEFAULT_SITE_SETTINGS);
  }

  async upsertProduct(
    product: Product,
    ctx?: AdminAuthContext
  ): Promise<Product> {
    const record = sanitizeProduct(product);
    if (!record) {
      throw new CmsRepositoryError(
        'VALIDATION_ERROR',
        'Invalid product record.'
      );
    }
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest<Product[]>(
      supabaseQuery('products').onConflict('id'),
      {
        method: 'POST',
        authMode: 'user',
        authToken: token,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: [toSupabaseProductRow(record)],
      }
    );
    if (!res.ok || !res.data?.[0]) {
      if (res.status === 409) {
        throw new CmsRepositoryError(
          'CONFLICT',
          'Supabase product conflict: duplicate product ID or slug (status=409).'
        );
      }
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase product upsert failed (status=${res.status}).`
      );
    }
    const sanitized = sanitizeProduct(res.data[0]);
    if (!sanitized) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        'Supabase returned malformed product record.'
      );
    }
    return sanitized;
  }

  async deleteProduct(id: string, ctx?: AdminAuthContext): Promise<void> {
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest(supabaseQuery('products').eq('id', id), {
      method: 'DELETE',
      authMode: 'user',
      authToken: token,
    });
    if (!res.ok) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase product delete failed (status=${res.status}).`
      );
    }
  }

  async bulkUpdateProducts(
    ids: string[],
    action: 'activate' | 'deactivate' | 'delete',
    ctx?: AdminAuthContext
  ): Promise<Product[]> {
    const idSet = new Set(ids);
    assertSupabaseAuthToken(ctx);
    const snapshot = await this.readAdminSnapshot(ctx);
    for (const prod of snapshot.products) {
      if (!idSet.has(prod.id)) continue;
      if (action === 'delete') {
        await this.deleteProduct(prod.id, ctx);
      } else {
        await this.upsertProduct(
          { ...prod, is_active: action === 'activate' },
          ctx
        );
      }
    }
    const after = await this.readAdminSnapshot(ctx);
    return after.products;
  }

  async reorderProducts(
    orderedIds: string[],
    ctx?: AdminAuthContext
  ): Promise<Product[]> {
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
    assertSupabaseAuthToken(ctx);
    const snapshot = await this.readAdminSnapshot(ctx);
    for (const prod of snapshot.products) {
      const nextOrder = orderMap.get(prod.id);
      if (nextOrder !== undefined && prod.sort_order !== nextOrder) {
        await this.upsertProduct({ ...prod, sort_order: nextOrder }, ctx);
      }
    }
    const after = await this.readAdminSnapshot(ctx);
    return after.products;
  }

  async createOrder(
    order: Order,
    options?: CreateOrderOptions
  ): Promise<Order> {
    const withOwner = options?.customerId
      ? { ...order, customer_id: options.customerId }
      : order;
    const cleanOrder = sanitizeOrder(withOwner);
    if (!cleanOrder) {
      throw new CmsRepositoryError('VALIDATION_ERROR', 'Invalid order record.');
    }

    const rawCode = options?.couponCode?.trim().toUpperCase();
    const hasCoupon = Boolean(rawCode && /^[A-Z0-9_-]{2,32}$/.test(rawCode));
    const env = getSupabaseEnv();

    if (hasCoupon) {
      if (!env.serviceKey) {
        throw new CmsRepositoryError(
          'PERSISTENCE_DISABLED',
          'SUPABASE_SERVICE_ROLE_KEY is required for atomic coupon order redemption.'
        );
      }
      const subtotal = options?.subtotalBdt ?? cleanOrder.total_bdt;
      const rpcRes = await supabaseRpc<Order>(
        'create_order_with_coupon_atomic',
        {
          p_id: cleanOrder.id,
          p_order_number: cleanOrder.order_number,
          p_customer_id: cleanOrder.customer_id ?? null,
          p_customer_name: cleanOrder.customer_name,
          p_customer_email: cleanOrder.customer_email,
          p_whatsapp_number: cleanOrder.whatsapp_number,
          p_payment_method: cleanOrder.payment_method,
          p_sender_number: cleanOrder.sender_number,
          p_transaction_id: cleanOrder.transaction_id,
          p_plan_summary: cleanOrder.plan_summary,
          p_items: cleanOrder.items,
          p_subtotal_bdt: Math.round(subtotal),
          p_coupon_code: rawCode ?? null,
          p_admin_note: cleanOrder.admin_note ?? null,
        },
        { authMode: 'service' }
      );

      if (!rpcRes.ok) {
        if (rpcRes.error?.includes('COUPON_EXHAUSTED')) {
          throw new CmsRepositoryError(
            'COUPON_EXHAUSTED',
            `Coupon "${rawCode}" has reached its maximum usage limit.`
          );
        }
        if (rpcRes.status === 409 || rpcRes.error?.includes('23505')) {
          throw new CmsRepositoryError(
            'CONFLICT',
            'Supabase order conflict: duplicate order ID or order_number (status=409).'
          );
        }
        throw new CmsRepositoryError(
          'UPSTREAM_ERROR',
          `Supabase atomic order create failed (status=${rpcRes.status}).`
        );
      }

      const persisted = rpcRes.data ? sanitizeOrder(rpcRes.data) : cleanOrder;
      if (!persisted) {
        throw new CmsRepositoryError(
          'UPSTREAM_ERROR',
          'Supabase persisted malformed order record.'
        );
      }
      return persisted;
    }

    const insertRow = toSupabaseOrderInsertRow(cleanOrder);
    const useUserAuth = Boolean(options?.customerAccessToken?.trim());
    const res = await supabaseRest<Order[]>(supabaseQuery('orders'), {
      method: 'POST',
      authMode: useUserAuth ? 'user' : 'anon',
      ...(useUserAuth
        ? { authToken: options?.customerAccessToken?.trim() }
        : {}),
      prefer: 'return=minimal',
      body: [insertRow],
    });
    if (!res.ok) {
      if (res.status === 409) {
        throw new CmsRepositoryError(
          'CONFLICT',
          'Supabase order conflict: duplicate order ID or order_number (status=409).'
        );
      }
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase order create failed (status=${res.status}).`
      );
    }
    const persisted = sanitizeOrder(insertRow);
    if (!persisted) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        'Supabase persisted malformed order record.'
      );
    }
    return persisted;
  }

  async getCustomerOrderById(
    orderId: string,
    query: CustomerOrderQuery
  ): Promise<Order | null> {
    const env = getSupabaseEnv();
    if (!env.serviceKey || !query.customerId.trim()) {
      return null;
    }
    const res = await supabaseRest<Order[]>(
      supabaseQuery('orders')
        .select('*')
        .eq('id', orderId)
        .eq('customer_id', query.customerId.trim())
        .limit(1),
      { authMode: 'service' }
    );
    if (!res.ok || !Array.isArray(res.data) || !res.data[0]) {
      return null;
    }
    const clean = sanitizeOrder(res.data[0]);
    if (!clean || !matchesCustomerOrderOwner(clean, query)) {
      return null;
    }
    return { ...clean, admin_note: undefined };
  }

  async listCustomerOrders(query: CustomerOrderQuery): Promise<Order[]> {
    const env = getSupabaseEnv();
    if (!env.serviceKey) {
      return [];
    }

    const cleanId = query.customerId.trim();
    const cleanEmail = query.customerEmail?.trim().toLowerCase() ?? '';
    if (!cleanId && !cleanEmail) return [];

    // Primary strict lookup by customer_id
    const byIdRes = cleanId
      ? await supabaseRest<Order[]>(
          supabaseQuery('orders')
            .select('*')
            .eq('customer_id', cleanId)
            .order([{ column: 'created_at', ascending: false }])
            .limit(50),
          { authMode: 'service' }
        )
      : { ok: true, data: [] as Order[] };

    // Legacy fallback: only include orders where customer_id is unassigned and email matches
    const byEmailRes = cleanEmail
      ? await supabaseRest<Order[]>(
          supabaseQuery('orders')
            .select('*')
            .eq('customer_email', cleanEmail)
            .order([{ column: 'created_at', ascending: false }])
            .limit(50),
          { authMode: 'service' }
        )
      : { ok: true, data: [] as Order[] };

    const seen = new Set<string>();
    const combined: Order[] = [];
    const rows = [
      ...(byIdRes.ok && Array.isArray(byIdRes.data) ? byIdRes.data : []),
      ...(byEmailRes.ok && Array.isArray(byEmailRes.data) ? byEmailRes.data : []),
    ];

    for (const rawRow of rows) {
      const clean = sanitizeOrder(rawRow);
      if (!clean || seen.has(clean.id)) continue;
      if (!matchesCustomerOrderOwner(clean, query)) continue;
      seen.add(clean.id);
      combined.push({ ...clean, admin_note: undefined });
    }

    combined.sort((a, b) => b.created_at.localeCompare(a.created_at));
    return combined.slice(0, 50);
  }

  async updateOrder(
    id: string,
    patch: { status?: OrderStatus; admin_note?: string },
    ctx?: AdminAuthContext
  ): Promise<Order | null> {
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest<Order[]>(
      supabaseQuery('orders').eq('id', id),
      {
        method: 'PATCH',
        authMode: 'user',
        authToken: token,
        prefer: 'return=representation',
        body: patch,
      }
    );
    if (!res.ok) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase order update failed (status=${res.status}).`
      );
    }
    if (!res.data || res.data.length === 0) {
      return null;
    }
    return sanitizeOrder(res.data[0]);
  }

  async bulkUpdateOrdersStatus(
    ids: string[],
    status: OrderStatus,
    ctx?: AdminAuthContext
  ): Promise<number> {
    const idSet = new Set(ids);
    if (idSet.size === 0) return 0;
    assertSupabaseAuthToken(ctx);
    let updated = 0;
    for (const id of idSet) {
      const res = await this.updateOrder(id, { status }, ctx);
      if (res) updated += 1;
    }
    return updated;
  }

  async findActiveCouponByCode(rawCode: unknown): Promise<Coupon | null> {
    if (typeof rawCode !== 'string') return null;
    const code = rawCode.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,32}$/.test(code)) return null;

    const res = await supabaseRest<Coupon[]>(
      supabaseQuery('coupons').eq('code', code).eq('is_active', true).limit(1),
      { authMode: 'service' }
    );
    if (!res.ok) {
      console.warn(
        `[cms-store] Supabase coupon lookup failed (status=${res.status}).`
      );
      return null;
    }
    if (!res.data?.[0]) return null;
    return sanitizeCoupon(res.data[0]);
  }

  async computeVerifiedCouponDiscountBdt(
    rawCode: unknown,
    subtotalBdt: number
  ): Promise<number> {
    if (!Number.isFinite(subtotalBdt) || subtotalBdt <= 0) return 0;
    const coupon = await this.findActiveCouponByCode(rawCode);
    if (!coupon) return 0;
    return calculateCouponDiscount(coupon, subtotalBdt);
  }

  async upsertCoupon(coupon: Coupon, ctx?: AdminAuthContext): Promise<Coupon> {
    const clean = sanitizeCoupon(coupon);
    if (!clean) {
      throw new CmsRepositoryError(
        'VALIDATION_ERROR',
        'Invalid coupon record.'
      );
    }
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest<Coupon[]>(
      supabaseQuery('coupons').onConflict('id'),
      {
        method: 'POST',
        authMode: 'user',
        authToken: token,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: [toSupabaseCouponRow(clean)],
      }
    );
    if (!res.ok || !res.data?.[0]) {
      if (res.status === 409) {
        throw new CmsRepositoryError(
          'CONFLICT',
          'Supabase coupon conflict: duplicate coupon ID or code (status=409).'
        );
      }
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase coupon upsert failed (status=${res.status}).`
      );
    }
    return sanitizeCoupon(res.data[0]) ?? clean;
  }

  async deleteCoupon(id: string, ctx?: AdminAuthContext): Promise<void> {
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest(supabaseQuery('coupons').eq('id', id), {
      method: 'DELETE',
      authMode: 'user',
      authToken: token,
    });
    if (!res.ok) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase coupon delete failed (status=${res.status}).`
      );
    }
  }

  async upsertReview(review: Review, ctx?: AdminAuthContext): Promise<Review> {
    const cleanReview = sanitizeReview(review);
    if (!cleanReview) {
      throw new CmsRepositoryError(
        'VALIDATION_ERROR',
        'Invalid review record.'
      );
    }
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest<Review[]>(
      supabaseQuery('reviews').onConflict('id'),
      {
        method: 'POST',
        authMode: 'user',
        authToken: token,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: [cleanReview],
      }
    );
    if (!res.ok || !res.data?.[0]) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase review upsert failed (status=${res.status}).`
      );
    }
    const sanitized = sanitizeReview(res.data[0]);
    if (!sanitized) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        'Supabase returned malformed review record.'
      );
    }
    return sanitized;
  }

  async deleteReview(id: string, ctx?: AdminAuthContext): Promise<void> {
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest(supabaseQuery('reviews').eq('id', id), {
      method: 'DELETE',
      authMode: 'user',
      authToken: token,
    });
    if (!res.ok) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase review delete failed (status=${res.status}).`
      );
    }
  }

  async upsertFaq(faq: FaqItem, ctx?: AdminAuthContext): Promise<FaqItem> {
    const cleanFaq = sanitizeFaq(faq);
    if (!cleanFaq) {
      throw new CmsRepositoryError('VALIDATION_ERROR', 'Invalid FAQ record.');
    }
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest<FaqItem[]>(
      supabaseQuery('faqs').onConflict('id'),
      {
        method: 'POST',
        authMode: 'user',
        authToken: token,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: [cleanFaq],
      }
    );
    if (!res.ok || !res.data?.[0]) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase FAQ upsert failed (status=${res.status}).`
      );
    }
    const sanitized = sanitizeFaq(res.data[0]);
    if (!sanitized) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        'Supabase returned malformed FAQ record.'
      );
    }
    return sanitized;
  }

  async deleteFaq(id: string, ctx?: AdminAuthContext): Promise<void> {
    const token = assertSupabaseAuthToken(ctx);
    const res = await supabaseRest(supabaseQuery('faqs').eq('id', id), {
      method: 'DELETE',
      authMode: 'user',
      authToken: token,
    });
    if (!res.ok) {
      throw new CmsRepositoryError(
        'UPSTREAM_ERROR',
        `Supabase FAQ delete failed (status=${res.status}).`
      );
    }
  }
}
