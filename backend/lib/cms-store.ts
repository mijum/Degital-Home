import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_FAQS,
  DEFAULT_ORDERS,
  DEFAULT_SITE_SETTINGS,
  PRODUCTS,
  REVIEWS,
} from '@/data/products';
import type {
  CmsSnapshot,
  FaqItem,
  Order,
  OrderStatus,
  Product,
  Review,
  SiteSettings,
} from '@/types/store';
import { getSupabaseEnv, supabaseRest } from './supabase-rest';

const STORE_DIR = path.join(process.cwd(), 'backend', 'data');
const STORE_PATH = path.join(STORE_DIR, 'cms-store.json');

function buildSeedSnapshot(): CmsSnapshot {
  return {
    site_settings: { ...DEFAULT_SITE_SETTINGS },
    products: PRODUCTS.map((p) => ({ ...p, is_active: p.is_active ?? true })),
    orders: DEFAULT_ORDERS.map((o) => ({ ...o })),
    reviews: REVIEWS.map((r) => ({ ...r })),
    faqs: DEFAULT_FAQS.map((f) => ({ ...f })),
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

async function readLocalSnapshot(): Promise<CmsSnapshot> {
  try {
    const raw = await fs.readFile(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<CmsSnapshot>;
    const seed = buildSeedSnapshot();
    return {
      site_settings: parsed.site_settings ?? seed.site_settings,
      products: Array.isArray(parsed.products)
        ? parsed.products.map((p) => ({ ...p, is_active: p.is_active ?? true }))
        : seed.products,
      orders: Array.isArray(parsed.orders) ? parsed.orders : seed.orders,
      reviews: Array.isArray(parsed.reviews) ? parsed.reviews : seed.reviews,
      faqs: Array.isArray(parsed.faqs) ? parsed.faqs : seed.faqs,
    };
  } catch {
    const seed = buildSeedSnapshot();
    await writeLocalSnapshot(seed);
    return seed;
  }
}

async function writeLocalSnapshot(snapshot: CmsSnapshot): Promise<void> {
  await fs.mkdir(STORE_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.tmp`;
  await fs.writeFile(tempPath, JSON.stringify(snapshot, null, 2), 'utf-8');
  await fs.rename(tempPath, STORE_PATH);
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
      supabaseRest<SiteSettings[]>('site_settings?id=eq.default&limit=1'),
      supabaseRest<Product[]>(
        'products?select=*&order=sort_order.asc,created_at.asc'
      ),
      supabaseRest<Review[]>('reviews?select=*&order=created_at.desc'),
      supabaseRest<FaqItem[]>('faqs?select=*&order=sort_order.asc'),
    ]);

    const fallback = buildSeedSnapshot();
    if (
      productsRes.ok &&
      Array.isArray(productsRes.data) &&
      productsRes.data.length > 0
    ) {
      return {
        source: 'supabase',
        data: {
          site_settings:
            settingsRes.ok && settingsRes.data?.[0]
              ? settingsRes.data[0]
              : fallback.site_settings,
          products: productsRes.data.map((p) => ({
            ...p,
            is_active: p.is_active ?? true,
          })),
          orders: [],
          reviews:
            reviewsRes.ok && reviewsRes.data
              ? reviewsRes.data
              : fallback.reviews,
          faqs: faqsRes.ok && faqsRes.data ? faqsRes.data : fallback.faqs,
        },
      };
    }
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
    const [settingsRes, productsRes, ordersRes, reviewsRes, faqsRes] =
      await Promise.all([
        supabaseRest<SiteSettings[]>('site_settings?id=eq.default&limit=1', {
          authToken,
        }),
        supabaseRest<Product[]>(
          'products?select=*&order=sort_order.asc,created_at.asc',
          { authToken }
        ),
        supabaseRest<Order[]>('orders?select=*&order=created_at.desc', {
          authToken,
        }),
        supabaseRest<Review[]>('reviews?select=*&order=created_at.desc', {
          authToken,
        }),
        supabaseRest<FaqItem[]>('faqs?select=*&order=sort_order.asc', {
          authToken,
        }),
      ]);

    const fallback = buildSeedSnapshot();
    if (productsRes.ok && Array.isArray(productsRes.data)) {
      return {
        source: 'supabase',
        data: {
          site_settings:
            settingsRes.ok && settingsRes.data?.[0]
              ? settingsRes.data[0]
              : fallback.site_settings,
          products:
            productsRes.data.length > 0
              ? productsRes.data.map((p) => ({
                  ...p,
                  is_active: p.is_active ?? true,
                }))
              : fallback.products,
          orders: ordersRes.ok && ordersRes.data ? ordersRes.data : [],
          reviews:
            reviewsRes.ok && reviewsRes.data
              ? reviewsRes.data
              : fallback.reviews,
          faqs: faqsRes.ok && faqsRes.data ? faqsRes.data : fallback.faqs,
        },
      };
    }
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
  const normalizedVariants =
    product.variants.length > 0
      ? product.variants.map((v) => ({ ...v, product_id: product.id }))
      : [];

  const computedStartPrice =
    normalizedVariants.length > 0
      ? Math.min(...normalizedVariants.map((v) => Number(v.price_bdt) || 0))
      : Number(product.starting_price_bdt) || 0;

  const record: Product = {
    ...product,
    starting_price_bdt: computedStartPrice,
    variants: normalizedVariants,
    is_active: product.is_active ?? true,
  };

  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<Product[]>('products?on_conflict=id', {
      method: 'POST',
      authToken,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [record],
    });
    if (res.ok && res.data?.[0]) {
      return res.data[0];
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    const exists = snapshot.products.some((p) => p.id === record.id);
    snapshot.products = exists
      ? snapshot.products.map((p) => (p.id === record.id ? record : p))
      : [record, ...snapshot.products];
    await writeLocalSnapshot(snapshot);
    return record;
  });
}

export async function deleteProductRecord(
  id: string,
  authToken?: string
): Promise<void> {
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest(`products?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      authToken,
    });
    if (res.ok) return;
  }

  await serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    snapshot.products = snapshot.products.filter((p) => p.id !== id);
    await writeLocalSnapshot(snapshot);
  });
}

export async function updateOrderStatusRecord(
  id: string,
  status: OrderStatus,
  authToken?: string
): Promise<Order | null> {
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<Order[]>(
      `orders?id=eq.${encodeURIComponent(id)}`,
      {
        method: 'PATCH',
        authToken,
        prefer: 'return=representation',
        body: { status },
      }
    );
    if (res.ok && res.data?.[0]) {
      return res.data[0];
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    let updated: Order | null = null;
    snapshot.orders = snapshot.orders.map((o) => {
      if (o.id === id) {
        updated = { ...o, status };
        return updated;
      }
      return o;
    });
    await writeLocalSnapshot(snapshot);
    return updated;
  });
}

export async function createOrderRecord(order: Order): Promise<Order> {
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<Order[]>('orders', {
      method: 'POST',
      prefer: 'return=representation',
      body: [order],
    });
    if (res.ok && res.data?.[0]) {
      return res.data[0];
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    snapshot.orders = [order, ...snapshot.orders];
    await writeLocalSnapshot(snapshot);
    return order;
  });
}

export async function upsertReviewRecord(
  review: Review,
  authToken?: string
): Promise<Review> {
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<Review[]>('reviews?on_conflict=id', {
      method: 'POST',
      authToken,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [review],
    });
    if (res.ok && res.data?.[0]) {
      return res.data[0];
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    const exists = snapshot.reviews.some((r) => r.id === review.id);
    snapshot.reviews = exists
      ? snapshot.reviews.map((r) => (r.id === review.id ? review : r))
      : [review, ...snapshot.reviews];
    await writeLocalSnapshot(snapshot);
    return review;
  });
}

export async function deleteReviewRecord(
  id: string,
  authToken?: string
): Promise<void> {
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest(`reviews?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      authToken,
    });
    if (res.ok) return;
  }

  await serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    snapshot.reviews = snapshot.reviews.filter((r) => r.id !== id);
    await writeLocalSnapshot(snapshot);
  });
}

export async function upsertFaqRecord(
  faq: FaqItem,
  authToken?: string
): Promise<FaqItem> {
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<FaqItem[]>('faqs?on_conflict=id', {
      method: 'POST',
      authToken,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [faq],
    });
    if (res.ok && res.data?.[0]) {
      return res.data[0];
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    const exists = snapshot.faqs.some((f) => f.id === faq.id);
    snapshot.faqs = exists
      ? snapshot.faqs.map((f) => (f.id === faq.id ? faq : f))
      : [...snapshot.faqs, faq];
    snapshot.faqs.sort((a, b) => a.sort_order - b.sort_order);
    await writeLocalSnapshot(snapshot);
    return faq;
  });
}

export async function deleteFaqRecord(
  id: string,
  authToken?: string
): Promise<void> {
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest(`faqs?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE',
      authToken,
    });
    if (res.ok) return;
  }

  await serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    snapshot.faqs = snapshot.faqs.filter((f) => f.id !== id);
    await writeLocalSnapshot(snapshot);
  });
}

export async function saveSiteSettingsRecord(
  settings: SiteSettings,
  authToken?: string
): Promise<SiteSettings> {
  const normalized: SiteSettings = { ...settings, id: 'default' };
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<SiteSettings[]>(
      'site_settings?on_conflict=id',
      {
        method: 'POST',
        authToken,
        prefer: 'resolution=merge-duplicates,return=representation',
        body: [normalized],
      }
    );
    if (res.ok && res.data?.[0]) {
      return res.data[0];
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    snapshot.site_settings = normalized;
    await writeLocalSnapshot(snapshot);
    return normalized;
  });
}
