import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
import {
  DEFAULT_COUPONS,
  DEFAULT_FAQS,
  DEFAULT_ORDERS,
  DEFAULT_SITE_SETTINGS,
  PRODUCTS,
  REVIEWS,
} from '@/data/products';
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
import { getValidatedServerEnv } from './env';
import { getSupabaseEnv, supabaseQuery, supabaseRest } from './supabase-rest';
import {
  sanitizeCoupon,
  sanitizeFaq,
  sanitizeOrder,
  sanitizeProduct,
  sanitizeReview,
  sanitizeSiteSettings,
} from './validation';

const STORE_DIR = path.join(process.cwd(), 'backend', 'data');
const STORE_PATH = path.join(STORE_DIR, 'cms-store.json');

function assertSupabaseAuthToken(authToken?: string): string {
  const token = authToken?.trim() ?? '';
  if (!token) {
    throw new Error('Missing Supabase admin auth token.');
  }
  return token;
}

function assertLocalPersistenceAllowed(): void {
  const env = getValidatedServerEnv({ requireConsistentPersistence: true });
  if (env.supabase.enabled) {
    throw new Error(
      'Local JSON persistence cannot be used when Supabase persistence is enabled.'
    );
  }
  if (
    env.isProduction &&
    process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD &&
    !env.admin.allowLocalFallback
  ) {
    throw new Error(
      'Local JSON persistence is disabled in production unless ALLOW_LOCAL_ADMIN_FALLBACK=true is explicitly configured.'
    );
  }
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
  };
}

function toSupabaseOrderInsertRow(order: Order) {
  return {
    ...order,
    status: 'pending' as const,
    n8n_webhook_dispatched: false,
    admin_note: order.admin_note ?? null,
  };
}

function buildSeedSnapshot(): CmsSnapshot {
  return {
    site_settings: sanitizeSiteSettings(
      DEFAULT_SITE_SETTINGS,
      DEFAULT_SITE_SETTINGS
    ),
    products: PRODUCTS.map((p, idx) =>
      sanitizeProduct({ ...p, sort_order: p.sort_order ?? idx + 1 })
    ).filter((p): p is Product => p !== null),
    orders: DEFAULT_ORDERS.map((o) => sanitizeOrder(o)).filter(
      (o): o is Order => o !== null
    ),
    reviews: REVIEWS.map((r) => sanitizeReview(r)).filter(
      (r): r is Review => r !== null
    ),
    faqs: DEFAULT_FAQS.map((f) => sanitizeFaq(f)).filter(
      (f): f is FaqItem => f !== null
    ),
    coupons: DEFAULT_COUPONS.map((c) => sanitizeCoupon(c)).filter(
      (c): c is Coupon => c !== null
    ),
  };
}

export function sanitizeSnapshot(
  raw: Partial<CmsSnapshot> | null | undefined
): CmsSnapshot {
  const seed = buildSeedSnapshot();
  if (!raw || typeof raw !== 'object') {
    return seed;
  }
  const products = Array.isArray(raw.products)
    ? raw.products
        .map((p) => sanitizeProduct(p))
        .filter((p): p is Product => p !== null)
    : seed.products;
  products.sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999));

  return {
    site_settings: raw.site_settings
      ? sanitizeSiteSettings(raw.site_settings, DEFAULT_SITE_SETTINGS)
      : seed.site_settings,
    products,
    orders: Array.isArray(raw.orders)
      ? raw.orders
          .map((o) => sanitizeOrder(o))
          .filter((o): o is Order => o !== null)
      : seed.orders,
    reviews: Array.isArray(raw.reviews)
      ? raw.reviews
          .map((r) => sanitizeReview(r))
          .filter((r): r is Review => r !== null)
      : seed.reviews,
    faqs: Array.isArray(raw.faqs)
      ? raw.faqs
          .map((f) => sanitizeFaq(f))
          .filter((f): f is FaqItem => f !== null)
      : seed.faqs,
    coupons: Array.isArray(raw.coupons)
      ? raw.coupons
          .map((c) => sanitizeCoupon(c))
          .filter((c): c is Coupon => c !== null)
      : seed.coupons,
  };
}

let writeQueue: Promise<unknown> = Promise.resolve();

function serializeWrite<T>(fn: () => Promise<T>): Promise<T> {
  const next = writeQueue.then(fn, fn);
  writeQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function readLocalSnapshotUnlocked(): Promise<CmsSnapshot | null> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<CmsSnapshot>;
    return sanitizeSnapshot(parsed);
  } catch (err) {
    if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
      return null;
    }
    throw err;
  }
}

async function writeLocalSnapshotUnlocked(
  snapshot: CmsSnapshot
): Promise<void> {
  const clean = sanitizeSnapshot(snapshot);
  await fs.mkdir(STORE_DIR, { recursive: true, mode: 0o700 });
  const tempPath = `${STORE_PATH}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tempPath, JSON.stringify(clean, null, 2), {
      encoding: 'utf-8',
      mode: 0o600,
    });
    await fs.rename(tempPath, STORE_PATH);
  } catch (err) {
    await fs.unlink(tempPath).catch(() => undefined);
    throw err;
  }
}

async function readOrSeedLocalSnapshotUnlocked(): Promise<CmsSnapshot> {
  assertLocalPersistenceAllowed();
  const existing = await readLocalSnapshotUnlocked();
  if (existing) {
    return existing;
  }
  const seed = buildSeedSnapshot();
  await writeLocalSnapshotUnlocked(seed);
  return seed;
}

async function readLocalSnapshot(): Promise<CmsSnapshot> {
  assertLocalPersistenceAllowed();
  const existing = await readLocalSnapshotUnlocked();
  if (existing) {
    return existing;
  }
  return serializeWrite(() => readOrSeedLocalSnapshotUnlocked());
}

export function getCmsDataSource(): 'supabase' | 'local' {
  return getSupabaseEnv().enabled ? 'supabase' : 'local';
}

export async function readPublicCmsSnapshot(): Promise<{
  data: CmsSnapshot;
  source: 'supabase' | 'local';
}> {
  const env = getSupabaseEnv();
  if (env.enabled) {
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
      throw new Error(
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
      source: 'supabase',
      data: {
        site_settings: settingsRes.data?.[0]
          ? sanitizeSiteSettings(settingsRes.data[0], DEFAULT_SITE_SETTINGS)
          : fallback.site_settings,
        products: remoteProducts.length > 0 ? remoteProducts : fallback.products,
        orders: [],
        reviews: remoteReviews.length > 0 ? remoteReviews : fallback.reviews,
        faqs: remoteFaqs.length > 0 ? remoteFaqs : fallback.faqs,
        coupons: [],
      },
    };
  }

  return {
    source: 'local',
    data: await readLocalSnapshot(),
  };
}

export async function readAdminCmsSnapshot(authToken?: string): Promise<{
  data: CmsSnapshot;
  source: 'supabase' | 'local';
}> {
  const env = getSupabaseEnv();
  if (env.enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const [settingsRes, productsRes, ordersRes, reviewsRes, faqsRes, couponsRes] =
      await Promise.all([
        supabaseRest<SiteSettings[]>(
          supabaseQuery('site_settings').eq('id', 'default').limit(1),
          {
            authMode: 'user',
            authToken: token,
          }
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
          {
            authMode: 'user',
            authToken: token,
          }
        ),
        supabaseRest<Review[]>(
          supabaseQuery('reviews')
            .select('*')
            .order([{ column: 'created_at', ascending: false }]),
          {
            authMode: 'user',
            authToken: token,
          }
        ),
        supabaseRest<FaqItem[]>(
          supabaseQuery('faqs')
            .select('*')
            .order([{ column: 'sort_order', ascending: true }]),
          {
            authMode: 'user',
            authToken: token,
          }
        ),
        supabaseRest<Coupon[]>(
          supabaseQuery('coupons')
            .select('*')
            .order([{ column: 'created_at', ascending: false }]),
          {
            authMode: 'user',
            authToken: token,
          }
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
      throw new Error(
        `Supabase admin CMS read failed (settings=${settingsRes.status}, products=${productsRes.status}, orders=${ordersRes.status}, reviews=${reviewsRes.status}, faqs=${faqsRes.status}, coupons=${couponsRes.status}).`
      );
    }

    const fallback = buildSeedSnapshot();
    return {
      source: 'supabase',
      data: {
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
      },
    };
  }

  return {
    source: 'local',
    data: await readLocalSnapshot(),
  };
}

export async function upsertProductRecord(
  product: Product,
  authToken?: string
): Promise<Product> {
  const record = sanitizeProduct(product);
  if (!record) {
    throw new Error('Invalid product record.');
  }

  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const res = await supabaseRest<Product[]>(
      supabaseQuery('products').onConflict('id'),
      {
      method: 'POST',
      authMode: 'user',
      authToken: token,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [toSupabaseProductRow(record)],
    });
    if (!res.ok || !res.data?.[0]) {
      if (res.status === 409) {
        throw new Error('Supabase product conflict: duplicate product ID or slug (status=409).');
      }
      throw new Error(
        `Supabase product upsert failed (status=${res.status}).`
      );
    }
    const sanitized = sanitizeProduct(res.data[0]);
    if (!sanitized) {
      throw new Error('Supabase returned malformed product record.');
    }
    return sanitized;
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    const exists = snapshot.products.some((p) => p.id === record.id);
    snapshot.products = exists
      ? snapshot.products.map((p) => (p.id === record.id ? record : p))
      : [record, ...snapshot.products];
    await writeLocalSnapshotUnlocked(snapshot);
    return record;
  });
}

export async function deleteProductRecord(
  id: string,
  authToken?: string
): Promise<void> {
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const res = await supabaseRest(supabaseQuery('products').eq('id', id), {
      method: 'DELETE',
      authMode: 'user',
      authToken: token,
    });
    if (!res.ok) {
      throw new Error(
        `Supabase product delete failed (status=${res.status}).`
      );
    }
    return;
  }

  await serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    snapshot.products = snapshot.products.filter((p) => p.id !== id);
    await writeLocalSnapshotUnlocked(snapshot);
  });
}

export async function updateOrderRecord(
  id: string,
  patch: { status?: OrderStatus; admin_note?: string },
  authToken?: string
): Promise<Order | null> {
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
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
      throw new Error(
        `Supabase order update failed (status=${res.status}).`
      );
    }
    if (!res.data || res.data.length === 0) {
      return null;
    }
    return sanitizeOrder(res.data[0]);
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    let updated: Order | null = null;
    snapshot.orders = snapshot.orders.map((o) => {
      if (o.id === id) {
        updated = sanitizeOrder({
          ...o,
          ...(patch.status !== undefined ? { status: patch.status } : {}),
          ...(patch.admin_note !== undefined
            ? { admin_note: patch.admin_note }
            : {}),
        });
        return updated ?? o;
      }
      return o;
    });
    if (updated) {
      await writeLocalSnapshotUnlocked(snapshot);
    }
    return updated;
  });
}

export async function updateOrderStatusRecord(
  id: string,
  status: OrderStatus,
  authToken?: string
): Promise<Order | null> {
  return updateOrderRecord(id, { status }, authToken);
}

export async function bulkUpdateOrdersStatus(
  ids: string[],
  status: OrderStatus,
  authToken?: string
): Promise<number> {
  const idSet = new Set(ids);
  if (idSet.size === 0) return 0;

  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    let updated = 0;
    for (const id of idSet) {
      const res = await updateOrderRecord(id, { status }, token);
      if (res) updated += 1;
    }
    return updated;
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    let count = 0;
    snapshot.orders = snapshot.orders.map((o) => {
      if (idSet.has(o.id)) {
        count += 1;
        return sanitizeOrder({ ...o, status }) ?? o;
      }
      return o;
    });
    if (count > 0) {
      await writeLocalSnapshotUnlocked(snapshot);
    }
    return count;
  });
}

export async function bulkUpdateProducts(
  ids: string[],
  action: 'activate' | 'deactivate' | 'delete',
  authToken?: string
): Promise<Product[]> {
  const idSet = new Set(ids);
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const { data } = await readAdminCmsSnapshot(token);
    for (const prod of data.products) {
      if (!idSet.has(prod.id)) continue;
      if (action === 'delete') {
        await deleteProductRecord(prod.id, token);
      } else {
        await upsertProductRecord(
          { ...prod, is_active: action === 'activate' },
          token
        );
      }
    }
    const after = await readAdminCmsSnapshot(token);
    return after.data.products;
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    if (action === 'delete') {
      snapshot.products = snapshot.products.filter((p) => !idSet.has(p.id));
    } else {
      const nextActive = action === 'activate';
      snapshot.products = snapshot.products.map((p) =>
        idSet.has(p.id) ? { ...p, is_active: nextActive } : p
      );
    }
    await writeLocalSnapshotUnlocked(snapshot);
    return snapshot.products;
  });
}

export async function reorderProducts(
  orderedIds: string[],
  authToken?: string
): Promise<Product[]> {
  const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const { data } = await readAdminCmsSnapshot(token);
    for (const prod of data.products) {
      const nextOrder = orderMap.get(prod.id);
      if (nextOrder !== undefined && prod.sort_order !== nextOrder) {
        await upsertProductRecord({ ...prod, sort_order: nextOrder }, token);
      }
    }
    const after = await readAdminCmsSnapshot(token);
    return after.data.products;
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    snapshot.products = snapshot.products
      .map((p, idx) => ({
        ...p,
        sort_order: orderMap.get(p.id) ?? p.sort_order ?? idx + 1,
      }))
      .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999));
    await writeLocalSnapshotUnlocked(snapshot);
    return snapshot.products;
  });
}

export async function findActiveCouponByCode(
  rawCode: unknown
): Promise<Coupon | null> {
  if (typeof rawCode !== 'string') return null;
  const code = rawCode.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,32}$/.test(code)) return null;

  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<Coupon[]>(
      supabaseQuery('coupons').eq('code', code).eq('is_active', true).limit(1),
      { authMode: 'service' }
    );
    if (!res.ok) {
      console.warn(`[cms-store] Supabase coupon lookup failed (status=${res.status}).`);
      return null;
    }
    if (!res.data?.[0]) return null;
    return sanitizeCoupon(res.data[0]);
  }

  const snapshot = await readLocalSnapshot();
  const matched = (snapshot.coupons ?? []).find(
    (c) => c.code.toUpperCase() === code && c.is_active
  );
  return matched ?? null;
}

export async function computeVerifiedCouponDiscountBdt(
  rawCode: unknown,
  subtotalBdt: number
): Promise<number> {
  if (!Number.isFinite(subtotalBdt) || subtotalBdt <= 0) return 0;
  const coupon = await findActiveCouponByCode(rawCode);
  if (!coupon || !coupon.is_active) return 0;
  if (subtotalBdt < coupon.min_order_bdt) return 0;

  if (coupon.expires_at) {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (coupon.expires_at.slice(0, 10) < todayIso) {
      return 0;
    }
  }

  let rawDiscount = 0;
  if (coupon.discount_type === 'percent') {
    const boundedPct = Math.max(1, Math.min(95, coupon.discount_value));
    rawDiscount = Math.round((subtotalBdt * boundedPct) / 100);
  } else {
    rawDiscount = Math.round(coupon.discount_value);
  }

  // Ensure final total remains at least 1 BDT
  return Math.max(0, Math.min(subtotalBdt - 1, rawDiscount));
}

export async function upsertCouponRecord(
  coupon: Coupon,
  authToken?: string
): Promise<Coupon> {
  const clean = sanitizeCoupon(coupon);
  if (!clean) {
    throw new Error('Invalid coupon record.');
  }
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const res = await supabaseRest<Coupon[]>(
      supabaseQuery('coupons').onConflict('id'),
      {
      method: 'POST',
      authMode: 'user',
      authToken: token,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [toSupabaseCouponRow(clean)],
    });
    if (!res.ok || !res.data?.[0]) {
      if (res.status === 409) {
        throw new Error('Supabase coupon conflict: duplicate coupon ID or code (status=409).');
      }
      throw new Error(`Supabase coupon upsert failed (status=${res.status}).`);
    }
    return sanitizeCoupon(res.data[0]) ?? clean;
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    const list = snapshot.coupons ?? [];
    const exists = list.some((c) => c.id === clean.id);
    snapshot.coupons = exists
      ? list.map((c) => (c.id === clean.id ? clean : c))
      : [clean, ...list];
    await writeLocalSnapshotUnlocked(snapshot);
    return clean;
  });
}

export async function deleteCouponRecord(
  id: string,
  authToken?: string
): Promise<void> {
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const res = await supabaseRest(supabaseQuery('coupons').eq('id', id), {
      method: 'DELETE',
      authMode: 'user',
      authToken: token,
    });
    if (!res.ok) {
      throw new Error(`Supabase coupon delete failed (status=${res.status}).`);
    }
    return;
  }

  await serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    snapshot.coupons = (snapshot.coupons ?? []).filter((c) => c.id !== id);
    await writeLocalSnapshotUnlocked(snapshot);
  });
}

export async function restoreCmsSnapshot(
  rawSnapshot: Partial<CmsSnapshot>,
  authToken?: string
): Promise<CmsSnapshot> {
  const clean = sanitizeSnapshot(rawSnapshot);
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    await saveSiteSettingsRecord(clean.site_settings, token);
    for (const prod of clean.products) {
      await upsertProductRecord(prod, token);
    }
    for (const rev of clean.reviews) {
      await upsertReviewRecord(rev, token);
    }
    for (const faq of clean.faqs) {
      await upsertFaqRecord(faq, token);
    }
    for (const cpn of clean.coupons ?? []) {
      await upsertCouponRecord(cpn, token);
    }
    return clean;
  }

  return serializeWrite(async () => {
    await writeLocalSnapshotUnlocked(clean);
    return clean;
  });
}

export async function resetCmsSnapshot(
  authToken?: string
): Promise<CmsSnapshot> {
  return restoreCmsSnapshot(buildSeedSnapshot(), authToken);
}

export async function createOrderRecord(order: Order): Promise<Order> {
  const cleanOrder = sanitizeOrder(order);
  if (!cleanOrder) {
    throw new Error('Invalid order record.');
  }
  if (getSupabaseEnv().enabled) {
    const insertRow = toSupabaseOrderInsertRow(cleanOrder);
    // Anon checkout has INSERT-only RLS on orders (no SELECT); use return=minimal.
    const res = await supabaseRest<Order[]>(supabaseQuery('orders'), {
      method: 'POST',
      authMode: 'anon',
      prefer: 'return=minimal',
      body: [insertRow],
    });
    if (!res.ok) {
      if (res.status === 409) {
        throw new Error('Supabase order conflict: duplicate order ID or order_number (status=409).');
      }
      throw new Error(`Supabase order create failed (status=${res.status}).`);
    }
    const persisted = sanitizeOrder(insertRow);
    if (!persisted) {
      throw new Error('Supabase persisted malformed order record.');
    }
    return persisted;
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    snapshot.orders = [cleanOrder, ...snapshot.orders];
    await writeLocalSnapshotUnlocked(snapshot);
    return cleanOrder;
  });
}

export async function upsertReviewRecord(
  review: Review,
  authToken?: string
): Promise<Review> {
  const cleanReview = sanitizeReview(review);
  if (!cleanReview) {
    throw new Error('Invalid review record.');
  }
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const res = await supabaseRest<Review[]>(
      supabaseQuery('reviews').onConflict('id'),
      {
      method: 'POST',
      authMode: 'user',
      authToken: token,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [cleanReview],
    });
    if (!res.ok || !res.data?.[0]) {
      throw new Error(`Supabase review upsert failed (status=${res.status}).`);
    }
    const sanitized = sanitizeReview(res.data[0]);
    if (!sanitized) {
      throw new Error('Supabase returned malformed review record.');
    }
    return sanitized;
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    const exists = snapshot.reviews.some((r) => r.id === cleanReview.id);
    snapshot.reviews = exists
      ? snapshot.reviews.map((r) => (r.id === cleanReview.id ? cleanReview : r))
      : [cleanReview, ...snapshot.reviews];
    await writeLocalSnapshotUnlocked(snapshot);
    return cleanReview;
  });
}

export async function deleteReviewRecord(
  id: string,
  authToken?: string
): Promise<void> {
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const res = await supabaseRest(supabaseQuery('reviews').eq('id', id), {
      method: 'DELETE',
      authMode: 'user',
      authToken: token,
    });
    if (!res.ok) {
      throw new Error(`Supabase review delete failed (status=${res.status}).`);
    }
    return;
  }

  await serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    snapshot.reviews = snapshot.reviews.filter((r) => r.id !== id);
    await writeLocalSnapshotUnlocked(snapshot);
  });
}

export async function upsertFaqRecord(
  faq: FaqItem,
  authToken?: string
): Promise<FaqItem> {
  const cleanFaq = sanitizeFaq(faq);
  if (!cleanFaq) {
    throw new Error('Invalid FAQ record.');
  }
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const res = await supabaseRest<FaqItem[]>(
      supabaseQuery('faqs').onConflict('id'),
      {
      method: 'POST',
      authMode: 'user',
      authToken: token,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [cleanFaq],
    });
    if (!res.ok || !res.data?.[0]) {
      throw new Error(`Supabase FAQ upsert failed (status=${res.status}).`);
    }
    const sanitized = sanitizeFaq(res.data[0]);
    if (!sanitized) {
      throw new Error('Supabase returned malformed FAQ record.');
    }
    return sanitized;
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    const exists = snapshot.faqs.some((f) => f.id === cleanFaq.id);
    snapshot.faqs = exists
      ? snapshot.faqs.map((f) => (f.id === cleanFaq.id ? cleanFaq : f))
      : [...snapshot.faqs, cleanFaq];
    snapshot.faqs.sort((a, b) => a.sort_order - b.sort_order);
    await writeLocalSnapshotUnlocked(snapshot);
    return cleanFaq;
  });
}

export async function deleteFaqRecord(
  id: string,
  authToken?: string
): Promise<void> {
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
    const res = await supabaseRest(supabaseQuery('faqs').eq('id', id), {
      method: 'DELETE',
      authMode: 'user',
      authToken: token,
    });
    if (!res.ok) {
      throw new Error(`Supabase FAQ delete failed (status=${res.status}).`);
    }
    return;
  }

  await serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    snapshot.faqs = snapshot.faqs.filter((f) => f.id !== id);
    await writeLocalSnapshotUnlocked(snapshot);
  });
}

export async function saveSiteSettingsRecord(
  settings: SiteSettings,
  authToken?: string
): Promise<SiteSettings> {
  const normalized = sanitizeSiteSettings(settings, DEFAULT_SITE_SETTINGS);
  if (getSupabaseEnv().enabled) {
    const token = assertSupabaseAuthToken(authToken);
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
      throw new Error(
        `Supabase site settings save failed (status=${res.status}).`
      );
    }
    return sanitizeSiteSettings(res.data[0], DEFAULT_SITE_SETTINGS);
  }

  return serializeWrite(async () => {
    const snapshot = await readOrSeedLocalSnapshotUnlocked();
    snapshot.site_settings = normalized;
    await writeLocalSnapshotUnlocked(snapshot);
    return normalized;
  });
}
