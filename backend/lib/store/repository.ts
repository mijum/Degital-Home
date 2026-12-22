import {
  DEFAULT_COUPONS,
  DEFAULT_FAQS,
  DEFAULT_SITE_SETTINGS,
  PRODUCTS,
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
import {
  sanitizeCoupon,
  sanitizeFaq,
  sanitizeOrder,
  sanitizeProduct,
  sanitizeReview,
  sanitizeSiteSettings,
} from '../validation';

export type CmsErrorCode =
  | 'NOT_FOUND'
  | 'CONFLICT'
  | 'COUPON_EXHAUSTED'
  | 'COUPON_ALREADY_USED'
  | 'COUPON_INVALID'
  | 'UNAUTHORIZED'
  | 'FORBIDDEN'
  | 'VALIDATION_ERROR'
  | 'PERSISTENCE_DISABLED'
  | 'UPSTREAM_ERROR';

function defaultStatusForCode(code: CmsErrorCode): number {
  switch (code) {
    case 'NOT_FOUND':
      return 404;
    case 'CONFLICT':
    case 'COUPON_EXHAUSTED':
    case 'COUPON_ALREADY_USED':
      return 409;
    case 'COUPON_INVALID':
    case 'VALIDATION_ERROR':
      return 400;
    case 'UNAUTHORIZED':
      return 401;
    case 'FORBIDDEN':
      return 403;
    case 'PERSISTENCE_DISABLED':
      return 503;
    case 'UPSTREAM_ERROR':
      return 502;
  }
}

export class CmsRepositoryError extends Error {
  readonly code: CmsErrorCode;
  readonly status: number;
  readonly cause?: unknown;

  constructor(
    code: CmsErrorCode,
    message: string,
    options?: { status?: number; cause?: unknown }
  ) {
    super(message);
    this.name = 'CmsRepositoryError';
    this.code = code;
    this.status = options?.status ?? defaultStatusForCode(code);
    this.cause = options?.cause;
  }
}

export interface AdminAuthContext {
  authToken?: string;
}

export interface CustomerOrderQuery {
  customerId: string;
  customerEmail?: string;
}

export interface CreateOrderOptions {
  customerId?: string;
  couponCode?: string;
  subtotalBdt?: number;
}

export interface CmsRepository {
  readonly source: 'local' | 'supabase';

  readPublicSnapshot(): Promise<CmsSnapshot>;
  readAdminSnapshot(ctx?: AdminAuthContext): Promise<CmsSnapshot>;
  restoreSnapshot(
    raw: Partial<CmsSnapshot>,
    ctx?: AdminAuthContext
  ): Promise<CmsSnapshot>;
  resetSnapshot(ctx?: AdminAuthContext): Promise<CmsSnapshot>;

  saveSiteSettings(
    settings: SiteSettings,
    ctx?: AdminAuthContext
  ): Promise<SiteSettings>;

  upsertProduct(product: Product, ctx?: AdminAuthContext): Promise<Product>;
  deleteProduct(id: string, ctx?: AdminAuthContext): Promise<void>;
  bulkUpdateProducts(
    ids: string[],
    action: 'activate' | 'deactivate' | 'delete',
    ctx?: AdminAuthContext
  ): Promise<Product[]>;
  reorderProducts(
    orderedIds: string[],
    ctx?: AdminAuthContext
  ): Promise<Product[]>;

  createOrder(order: Order, options?: CreateOrderOptions): Promise<Order>;
  getCustomerOrderById(
    orderId: string,
    query: CustomerOrderQuery
  ): Promise<Order | null>;
  listCustomerOrders(query: CustomerOrderQuery): Promise<Order[]>;
  /** For account deletion: keeps the sale, drops who bought it. */
  clearCustomerFromOrders(customerId: string): Promise<void>;
  updateOrder(
    id: string,
    patch: { status?: OrderStatus; admin_note?: string },
    ctx?: AdminAuthContext
  ): Promise<Order | null>;
  bulkUpdateOrdersStatus(
    ids: string[],
    status: OrderStatus,
    ctx?: AdminAuthContext
  ): Promise<number>;

  findActiveCouponByCode(rawCode: unknown): Promise<Coupon | null>;
  computeVerifiedCouponDiscountBdt(
    rawCode: unknown,
    subtotalBdt: number
  ): Promise<number>;
  upsertCoupon(coupon: Coupon, ctx?: AdminAuthContext): Promise<Coupon>;
  deleteCoupon(id: string, ctx?: AdminAuthContext): Promise<void>;

  upsertReview(review: Review, ctx?: AdminAuthContext): Promise<Review>;
  deleteReview(id: string, ctx?: AdminAuthContext): Promise<void>;
  upsertFaq(faq: FaqItem, ctx?: AdminAuthContext): Promise<FaqItem>;
  deleteFaq(id: string, ctx?: AdminAuthContext): Promise<void>;
}

export function buildSeedSnapshot(): CmsSnapshot {
  return {
    site_settings: sanitizeSiteSettings(
      DEFAULT_SITE_SETTINGS,
      DEFAULT_SITE_SETTINGS
    ),
    products: PRODUCTS.map((p, idx) =>
      sanitizeProduct({ ...p, sort_order: p.sort_order ?? idx + 1 })
    ).filter((p): p is Product => p !== null),
    // Orders and reviews only ever come from real customers, so a new or reset shop starts without any
    orders: [],
    reviews: [],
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

export function calculateCouponDiscount(
  coupon: Coupon,
  subtotalBdt: number
): number {
  if (!Number.isFinite(subtotalBdt) || subtotalBdt <= 0) return 0;
  if (!coupon.is_active) return 0;
  if (subtotalBdt < coupon.min_order_bdt) return 0;
  if (
    typeof coupon.max_uses === 'number' &&
    (coupon.used_count ?? 0) >= coupon.max_uses
  ) {
    return 0;
  }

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

  return Math.max(0, Math.min(subtotalBdt - 1, rawDiscount));
}

/** What replaces the personal details on an order when its customer deletes their account. */
export const CLEARED_CUSTOMER_FIELDS = {
  customer_name: 'Deleted customer',
  customer_email: '',
  whatsapp_number: '',
  sender_number: '',
} as const;

export const COUPON_ALREADY_USED_MESSAGE = 'You have already used this coupon.';

export function matchesCustomerOrderOwner(
  order: Order,
  query: CustomerOrderQuery
): boolean {
  if (order.customer_id) {
    return order.customer_id === query.customerId;
  }
  if (!query.customerEmail) {
    return false;
  }
  return (
    order.customer_email.trim().toLowerCase() ===
    query.customerEmail.trim().toLowerCase()
  );
}
