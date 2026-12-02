import { randomUUID } from 'node:crypto';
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
import {
  stripFaq,
  stripOrder,
  stripProduct,
  stripReview,
  stripSiteSettings,
} from './validation';

const STORE_DIR = path.join(process.cwd(), 'backend', 'data');
const STORE_PATH = path.join(STORE_DIR, 'cms-store.json');

function buildSeedSnapshot(): CmsSnapshot {
  return {
    site_settings: stripSiteSettings(
      DEFAULT_SITE_SETTINGS,
      DEFAULT_SITE_SETTINGS
    ),
    products: PRODUCTS.map((p) => stripProduct(p)),
    orders: DEFAULT_ORDERS.map((o) => stripOrder(o)),
    reviews: REVIEWS.map((r) => stripReview(r)),
    faqs: DEFAULT_FAQS.map((f) => stripFaq(f)),
  };
}

function sanitizeSnapshot(
  raw: Partial<CmsSnapshot> | null | undefined
): CmsSnapshot {
  const seed = buildSeedSnapshot();
  if (!raw || typeof raw !== 'object') {
    return seed;
  }
  return {
    site_settings: raw.site_settings
      ? stripSiteSettings(raw.site_settings, DEFAULT_SITE_SETTINGS)
      : seed.site_settings,
    products: Array.isArray(raw.products)
      ? raw.products.map((p) => stripProduct(p))
      : seed.products,
    orders: Array.isArray(raw.orders)
      ? raw.orders.map((o) => stripOrder(o))
      : seed.orders,
    reviews: Array.isArray(raw.reviews)
      ? raw.reviews.map((r) => stripReview(r))
      : seed.reviews,
    faqs: Array.isArray(raw.faqs)
      ? raw.faqs.map((f) => stripFaq(f))
      : seed.faqs,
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
    return sanitizeSnapshot(parsed);
  } catch {
    const seed = buildSeedSnapshot();
    await writeLocalSnapshot(seed);
    return seed;
  }
}

async function writeLocalSnapshot(snapshot: CmsSnapshot): Promise<void> {
  const clean = sanitizeSnapshot(snapshot);
  await fs.mkdir(STORE_DIR, { recursive: true });
  const tempPath = `${STORE_PATH}.${process.pid}.${randomUUID()}.tmp`;
  try {
    await fs.writeFile(tempPath, JSON.stringify(clean, null, 2), 'utf-8');
    await fs.rename(tempPath, STORE_PATH);
  } catch (err) {
    await fs.unlink(tempPath).catch(() => undefined);
    throw err;
  }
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
              ? stripSiteSettings(settingsRes.data[0], DEFAULT_SITE_SETTINGS)
              : fallback.site_settings,
          products: productsRes.data.map((p) => stripProduct(p)),
          orders: [],
          reviews:
            reviewsRes.ok && reviewsRes.data
              ? reviewsRes.data.map((r) => stripReview(r))
              : fallback.reviews,
          faqs:
            faqsRes.ok && faqsRes.data
              ? faqsRes.data.map((f) => stripFaq(f))
              : fallback.faqs,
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
              ? stripSiteSettings(settingsRes.data[0], DEFAULT_SITE_SETTINGS)
              : fallback.site_settings,
          products:
            productsRes.data.length > 0
              ? productsRes.data.map((p) => stripProduct(p))
              : fallback.products,
          orders:
            ordersRes.ok && ordersRes.data
              ? ordersRes.data.map((o) => stripOrder(o))
              : [],
          reviews:
            reviewsRes.ok && reviewsRes.data
              ? reviewsRes.data.map((r) => stripReview(r))
              : fallback.reviews,
          faqs:
            faqsRes.ok && faqsRes.data
              ? faqsRes.data.map((f) => stripFaq(f))
              : fallback.faqs,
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
  const record = stripProduct(product);

  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<Product[]>('products?on_conflict=id', {
      method: 'POST',
      authToken,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [record],
    });
    if (res.ok && res.data?.[0]) {
      return stripProduct(res.data[0]);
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
      return stripOrder(res.data[0]);
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    let updated: Order | null = null;
    snapshot.orders = snapshot.orders.map((o) => {
      if (o.id === id) {
        updated = stripOrder({ ...o, status });
        return updated;
      }
      return o;
    });
    if (updated) {
      await writeLocalSnapshot(snapshot);
    }
    return updated;
  });
}

export async function createOrderRecord(order: Order): Promise<Order> {
  const cleanOrder = stripOrder(order);
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<Order[]>('orders', {
      method: 'POST',
      prefer: 'return=representation',
      body: [cleanOrder],
    });
    if (res.ok && res.data?.[0]) {
      return stripOrder(res.data[0]);
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    snapshot.orders = [cleanOrder, ...snapshot.orders];
    await writeLocalSnapshot(snapshot);
    return cleanOrder;
  });
}

export async function upsertReviewRecord(
  review: Review,
  authToken?: string
): Promise<Review> {
  const cleanReview = stripReview(review);
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<Review[]>('reviews?on_conflict=id', {
      method: 'POST',
      authToken,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [cleanReview],
    });
    if (res.ok && res.data?.[0]) {
      return stripReview(res.data[0]);
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    const exists = snapshot.reviews.some((r) => r.id === cleanReview.id);
    snapshot.reviews = exists
      ? snapshot.reviews.map((r) => (r.id === cleanReview.id ? cleanReview : r))
      : [cleanReview, ...snapshot.reviews];
    await writeLocalSnapshot(snapshot);
    return cleanReview;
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
  const cleanFaq = stripFaq(faq);
  if (getSupabaseEnv().enabled) {
    const res = await supabaseRest<FaqItem[]>('faqs?on_conflict=id', {
      method: 'POST',
      authToken,
      prefer: 'resolution=merge-duplicates,return=representation',
      body: [cleanFaq],
    });
    if (res.ok && res.data?.[0]) {
      return stripFaq(res.data[0]);
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    const exists = snapshot.faqs.some((f) => f.id === cleanFaq.id);
    snapshot.faqs = exists
      ? snapshot.faqs.map((f) => (f.id === cleanFaq.id ? cleanFaq : f))
      : [...snapshot.faqs, cleanFaq];
    snapshot.faqs.sort((a, b) => a.sort_order - b.sort_order);
    await writeLocalSnapshot(snapshot);
    return cleanFaq;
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
  const normalized = stripSiteSettings(settings, DEFAULT_SITE_SETTINGS);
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
      return stripSiteSettings(res.data[0], DEFAULT_SITE_SETTINGS);
    }
  }

  return serializeWrite(async () => {
    const snapshot = await readLocalSnapshot();
    snapshot.site_settings = normalized;
    await writeLocalSnapshot(snapshot);
    return normalized;
  });
}
