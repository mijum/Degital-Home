import { randomUUID } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { PHASE_PRODUCTION_BUILD } from 'next/constants';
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
import { getValidatedServerEnv } from '../env';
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
  CLEARED_CUSTOMER_FIELDS,
  COUPON_ALREADY_USED_MESSAGE,
  CmsRepositoryError,
  matchesCustomerOrderOwner,
  sanitizeSnapshot,
  type CmsRepository,
  type CreateOrderOptions,
  type CustomerOrderQuery,
} from './repository';

const DEFAULT_STORE_PATH = path.join(
  process.cwd(),
  'backend',
  'data',
  'cms-store.json'
);

class AsyncMutex {
  private queue: Promise<unknown> = Promise.resolve();

  run<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }
}

const storeMutexes = new Map<string, AsyncMutex>();

function getMutexForPath(storePath: string): AsyncMutex {
  const resolved = path.resolve(storePath);
  let mutex = storeMutexes.get(resolved);
  if (!mutex) {
    mutex = new AsyncMutex();
    storeMutexes.set(resolved, mutex);
  }
  return mutex;
}

export class LocalCmsRepository implements CmsRepository {
  readonly source = 'local' as const;
  private readonly storePath: string;
  private readonly enforceEnvPolicy: boolean;
  private readonly mutex: AsyncMutex;

  constructor(options?: { storePath?: string; enforceEnvPolicy?: boolean }) {
    this.storePath = options?.storePath ?? DEFAULT_STORE_PATH;
    this.enforceEnvPolicy = options?.enforceEnvPolicy ?? true;
    this.mutex = getMutexForPath(this.storePath);
  }

  private assertAllowed(): void {
    if (!this.enforceEnvPolicy) return;
    const env = getValidatedServerEnv({ requireConsistentPersistence: true });
    if (env.supabase.enabled) {
      throw new CmsRepositoryError(
        'PERSISTENCE_DISABLED',
        'Local JSON persistence cannot be used when Supabase persistence is enabled.'
      );
    }
    if (
      env.isProduction &&
      process.env.NEXT_PHASE !== PHASE_PRODUCTION_BUILD &&
      !env.admin.allowLocalFallback
    ) {
      throw new CmsRepositoryError(
        'PERSISTENCE_DISABLED',
        'Local JSON persistence is disabled in production unless ALLOW_LOCAL_ADMIN_FALLBACK=true is explicitly configured.'
      );
    }
  }

  private async readUnlocked(): Promise<CmsSnapshot | null> {
    try {
      const raw = await fs.readFile(this.storePath, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<CmsSnapshot>;
      return sanitizeSnapshot(parsed);
    } catch (err) {
      if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
        return null;
      }
      throw err;
    }
  }

  private async writeUnlocked(snapshot: CmsSnapshot): Promise<void> {
    const clean = sanitizeSnapshot(snapshot);
    const dir = path.dirname(this.storePath);
    await fs.mkdir(dir, { recursive: true, mode: 0o700 });
    const tempPath = `${this.storePath}.${process.pid}.${randomUUID()}.tmp`;
    try {
      await fs.writeFile(tempPath, JSON.stringify(clean, null, 2), {
        encoding: 'utf-8',
        mode: 0o600,
      });
      await fs.rename(tempPath, this.storePath);
    } catch (err) {
      await fs.unlink(tempPath).catch(() => undefined);
      throw err;
    }
  }

  private async readOrSeedUnlocked(): Promise<CmsSnapshot> {
    this.assertAllowed();
    const existing = await this.readUnlocked();
    if (existing) {
      return existing;
    }
    const seed = buildSeedSnapshot();
    await this.writeUnlocked(seed);
    return seed;
  }

  private async readSnapshot(): Promise<CmsSnapshot> {
    this.assertAllowed();
    const existing = await this.readUnlocked();
    if (existing) {
      return existing;
    }
    return this.mutex.run(() => this.readOrSeedUnlocked());
  }

  async readPublicSnapshot(): Promise<CmsSnapshot> {
    return this.readSnapshot();
  }

  async readAdminSnapshot(): Promise<CmsSnapshot> {
    return this.readSnapshot();
  }

  async restoreSnapshot(raw: Partial<CmsSnapshot>): Promise<CmsSnapshot> {
    this.assertAllowed();
    const clean = sanitizeSnapshot(raw);
    return this.mutex.run(async () => {
      await this.writeUnlocked(clean);
      return clean;
    });
  }

  async resetSnapshot(): Promise<CmsSnapshot> {
    return this.restoreSnapshot(buildSeedSnapshot());
  }

  async saveSiteSettings(settings: SiteSettings): Promise<SiteSettings> {
    const normalized = sanitizeSiteSettings(settings, DEFAULT_SITE_SETTINGS);
    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      snapshot.site_settings = normalized;
      await this.writeUnlocked(snapshot);
      return normalized;
    });
  }

  async upsertProduct(product: Product): Promise<Product> {
    const record = sanitizeProduct(product);
    if (!record) {
      throw new CmsRepositoryError(
        'VALIDATION_ERROR',
        'Invalid product record.'
      );
    }
    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      const slugConflict = snapshot.products.some(
        (p) => p.slug === record.slug && p.id !== record.id
      );
      if (slugConflict) {
        throw new CmsRepositoryError(
          'CONFLICT',
          `Product slug "${record.slug}" already exists.`
        );
      }
      const exists = snapshot.products.some((p) => p.id === record.id);
      snapshot.products = exists
        ? snapshot.products.map((p) => (p.id === record.id ? record : p))
        : [record, ...snapshot.products];
      await this.writeUnlocked(snapshot);
      return record;
    });
  }

  async deleteProduct(id: string): Promise<void> {
    await this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      snapshot.products = snapshot.products.filter((p) => p.id !== id);
      await this.writeUnlocked(snapshot);
    });
  }

  async bulkUpdateProducts(
    ids: string[],
    action: 'activate' | 'deactivate' | 'delete'
  ): Promise<Product[]> {
    const idSet = new Set(ids);
    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      if (action === 'delete') {
        snapshot.products = snapshot.products.filter((p) => !idSet.has(p.id));
      } else {
        const nextActive = action === 'activate';
        snapshot.products = snapshot.products.map((p) =>
          idSet.has(p.id) ? { ...p, is_active: nextActive } : p
        );
      }
      await this.writeUnlocked(snapshot);
      return snapshot.products;
    });
  }

  async reorderProducts(orderedIds: string[]): Promise<Product[]> {
    const orderMap = new Map(orderedIds.map((id, idx) => [id, idx + 1]));
    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      snapshot.products = snapshot.products
        .map((p, idx) => ({
          ...p,
          sort_order: orderMap.get(p.id) ?? p.sort_order ?? idx + 1,
        }))
        .sort((a, b) => (a.sort_order ?? 999) - (b.sort_order ?? 999));
      await this.writeUnlocked(snapshot);
      return snapshot.products;
    });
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

    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();

      if (
        snapshot.orders.some(
          (o) =>
            o.id === cleanOrder.id ||
            o.order_number === cleanOrder.order_number
        )
      ) {
        throw new CmsRepositoryError(
          'CONFLICT',
          'Duplicate order ID or order_number.'
        );
      }

      // Same rule as the database's idx_orders_unique_payment_trx: one order per
      // (payment_method, upper(btrim(transaction_id))), so one payment cannot pay for two orders.
      const trxKey = cleanOrder.transaction_id.trim().toUpperCase();
      if (
        snapshot.orders.some(
          (o) =>
            o.payment_method === cleanOrder.payment_method &&
            o.transaction_id.trim().toUpperCase() === trxKey
        )
      ) {
        throw new CmsRepositoryError(
          'CONFLICT',
          'Duplicate payment transaction ID for this payment method.'
        );
      }

      let finalOrder = cleanOrder;
      const rawCode = options?.couponCode?.trim().toUpperCase();
      if (rawCode && /^[A-Z0-9_-]{2,32}$/.test(rawCode)) {
        const coupons = snapshot.coupons ?? [];
        const couponIdx = coupons.findIndex(
          (c) => c.code.toUpperCase() === rawCode && c.is_active
        );
        if (couponIdx !== -1) {
          const coupon = coupons[couponIdx];
          if (
            typeof coupon.max_uses === 'number' &&
            (coupon.used_count ?? 0) >= coupon.max_uses
          ) {
            throw new CmsRepositoryError(
              'COUPON_EXHAUSTED',
              `Coupon "${coupon.code}" has reached its maximum usage limit.`
            );
          }

          const subtotal = options?.subtotalBdt ?? cleanOrder.total_bdt;
          const discount = calculateCouponDiscount(coupon, subtotal);
          if (discount > 0) {
            if (
              cleanOrder.customer_id &&
              snapshot.orders.some(
                (o) =>
                  o.customer_id === cleanOrder.customer_id &&
                  o.coupon_code === rawCode &&
                  o.status !== 'cancelled'
              )
            ) {
              throw new CmsRepositoryError('COUPON_ALREADY_USED', COUPON_ALREADY_USED_MESSAGE);
            }
            coupons[couponIdx] = {
              ...coupon,
              used_count: (coupon.used_count ?? 0) + 1,
            };
            snapshot.coupons = coupons;
            finalOrder = {
              ...cleanOrder,
              total_bdt: Math.max(1, subtotal - discount),
              coupon_code: rawCode,
            };
          }
        }
      }

      snapshot.orders = [finalOrder, ...snapshot.orders];
      await this.writeUnlocked(snapshot);
      return finalOrder;
    });
  }

  async getCustomerOrderById(
    orderId: string,
    query: CustomerOrderQuery
  ): Promise<Order | null> {
    const snapshot = await this.readSnapshot();
    const matched = snapshot.orders.find(
      (o) => o.id === orderId && matchesCustomerOrderOwner(o, query)
    );
    return matched ? { ...matched, admin_note: undefined } : null;
  }

  async listCustomerOrders(query: CustomerOrderQuery): Promise<Order[]> {
    const snapshot = await this.readSnapshot();
    return snapshot.orders
      .filter((o) => matchesCustomerOrderOwner(o, query))
      .map((o) => ({ ...o, admin_note: undefined }));
  }

  async clearCustomerFromOrders(customerId: string): Promise<void> {
    if (!customerId.trim()) return;
    await this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      snapshot.orders = snapshot.orders.map((o) =>
        o.customer_id === customerId
          ? { ...o, ...CLEARED_CUSTOMER_FIELDS, customer_id: undefined, admin_note: undefined }
          : o
      );
      await this.writeUnlocked(snapshot);
    });
  }

  async updateOrder(
    id: string,
    patch: { status?: OrderStatus; admin_note?: string }
  ): Promise<Order | null> {
    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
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
        await this.writeUnlocked(snapshot);
      }
      return updated;
    });
  }

  async bulkUpdateOrdersStatus(
    ids: string[],
    status: OrderStatus
  ): Promise<number> {
    const idSet = new Set(ids);
    if (idSet.size === 0) return 0;

    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      let count = 0;
      snapshot.orders = snapshot.orders.map((o) => {
        if (idSet.has(o.id)) {
          count += 1;
          return sanitizeOrder({ ...o, status }) ?? o;
        }
        return o;
      });
      if (count > 0) {
        await this.writeUnlocked(snapshot);
      }
      return count;
    });
  }

  async findActiveCouponByCode(rawCode: unknown): Promise<Coupon | null> {
    if (typeof rawCode !== 'string') return null;
    const code = rawCode.trim().toUpperCase();
    if (!/^[A-Z0-9_-]{2,32}$/.test(code)) return null;

    const snapshot = await this.readSnapshot();
    const matched = (snapshot.coupons ?? []).find(
      (c) => c.code.toUpperCase() === code && c.is_active
    );
    return matched ?? null;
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

  async upsertCoupon(coupon: Coupon): Promise<Coupon> {
    const clean = sanitizeCoupon(coupon);
    if (!clean) {
      throw new CmsRepositoryError(
        'VALIDATION_ERROR',
        'Invalid coupon record.'
      );
    }
    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      const list = snapshot.coupons ?? [];
      const codeConflict = list.some(
        (c) => c.code.toUpperCase() === clean.code.toUpperCase() && c.id !== clean.id
      );
      if (codeConflict) {
        throw new CmsRepositoryError(
          'CONFLICT',
          `Coupon code "${clean.code}" already exists.`
        );
      }
      const existing = list.find((c) => c.id === clean.id);
      // Only orders may change the count, so editing a coupon cannot restart its limit
      const saved: Coupon = existing ? { ...clean, used_count: existing.used_count } : clean;
      snapshot.coupons = existing
        ? list.map((c) => (c.id === clean.id ? saved : c))
        : [saved, ...list];
      await this.writeUnlocked(snapshot);
      return saved;
    });
  }

  async deleteCoupon(id: string): Promise<void> {
    await this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      snapshot.coupons = (snapshot.coupons ?? []).filter((c) => c.id !== id);
      await this.writeUnlocked(snapshot);
    });
  }

  async upsertReview(review: Review): Promise<Review> {
    const cleanReview = sanitizeReview(review);
    if (!cleanReview) {
      throw new CmsRepositoryError(
        'VALIDATION_ERROR',
        'Invalid review record.'
      );
    }
    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      const exists = snapshot.reviews.some((r) => r.id === cleanReview.id);
      snapshot.reviews = exists
        ? snapshot.reviews.map((r) =>
            r.id === cleanReview.id ? cleanReview : r
          )
        : [cleanReview, ...snapshot.reviews];
      await this.writeUnlocked(snapshot);
      return cleanReview;
    });
  }

  async deleteReview(id: string): Promise<void> {
    await this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      snapshot.reviews = snapshot.reviews.filter((r) => r.id !== id);
      await this.writeUnlocked(snapshot);
    });
  }

  async upsertFaq(faq: FaqItem): Promise<FaqItem> {
    const cleanFaq = sanitizeFaq(faq);
    if (!cleanFaq) {
      throw new CmsRepositoryError('VALIDATION_ERROR', 'Invalid FAQ record.');
    }
    return this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      const exists = snapshot.faqs.some((f) => f.id === cleanFaq.id);
      snapshot.faqs = exists
        ? snapshot.faqs.map((f) => (f.id === cleanFaq.id ? cleanFaq : f))
        : [...snapshot.faqs, cleanFaq];
      snapshot.faqs.sort((a, b) => a.sort_order - b.sort_order);
      await this.writeUnlocked(snapshot);
      return cleanFaq;
    });
  }

  async deleteFaq(id: string): Promise<void> {
    await this.mutex.run(async () => {
      const snapshot = await this.readOrSeedUnlocked();
      snapshot.faqs = snapshot.faqs.filter((f) => f.id !== id);
      await this.writeUnlocked(snapshot);
    });
  }
}
