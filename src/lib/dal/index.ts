import 'server-only';
import * as React from 'react';
import { cookies } from 'next/headers';
import {
  ADMIN_COOKIE_NAME,
  LEGACY_ADMIN_COOKIE_NAME,
  type AdminSessionPayload,
  verifyAdminSession,
} from '../../../backend/lib/auth';
import {
  CUSTOMER_COOKIE_NAME,
  LEGACY_CUSTOMER_COOKIE_NAME,
  type CustomerSessionPayload,
  verifyCustomerSession,
} from '../../../backend/lib/customer-auth';
import {
  getCustomerOrderByIdRecord,
  listCustomerOrdersRecord,
  readPublicCmsSnapshot,
} from '../../../backend/lib/cms-store';
import type {
  FaqItem,
  Order,
  Product,
  Review,
  SiteSettings,
} from '@/types/store';

function taintObjectIfSupported(obj: object, message: string): void {
  const taintObjFn = (
    React as unknown as {
      experimental_taintObjectReference?: (msg: string, ref: object) => void;
    }
  ).experimental_taintObjectReference;
  if (typeof taintObjFn === 'function') {
    try {
      taintObjFn(message, obj);
    } catch {
      // Ignore if called on frozen/primitive value
    }
  }
}

function taintValueIfSupported(value: string | undefined, message: string): void {
  if (!value || value.length < 8) return;
  const taintValFn = (
    React as unknown as {
      experimental_taintUniqueValue?: (
        msg: string,
        lifetime: object,
        val: string
      ) => void;
    }
  ).experimental_taintUniqueValue;
  if (typeof taintValFn === 'function') {
    try {
      taintValFn(message, globalThis, value);
    } catch {
      // Ignore if not enabled in current test runner
    }
  }
}

/**
 * Projects a narrow, client-safe Product DTO without any internal metadata.
 */
export function projectPublicProductDto(product: Product): Product {
  return {
    id: product.id,
    slug: product.slug,
    name: product.name,
    short_name: product.short_name,
    category: product.category,
    tagline: product.tagline,
    description: product.description,
    starting_price_bdt: product.starting_price_bdt,
    billing_cycle_label: product.billing_cycle_label,
    brand_color: product.brand_color,
    brand_gradient: product.brand_gradient,
    glow_color: product.glow_color,
    icon_key: product.icon_key,
    ...(product.icon_url ? { icon_url: product.icon_url } : {}),
    ...(product.thumbnail_url ? { thumbnail_url: product.thumbnail_url } : {}),
    ...(product.badge ? { badge: product.badge } : {}),
    features: [...product.features],
    variants: product.variants.map((v) => ({
      id: v.id,
      product_id: v.product_id,
      label: v.label,
      duration_months: v.duration_months,
      price_bdt: v.price_bdt,
      delivery_type: v.delivery_type,
      ...(v.original_price_bdt !== undefined
        ? { original_price_bdt: v.original_price_bdt }
        : {}),
      ...(v.badge ? { badge: v.badge } : {}),
      ...(v.is_default !== undefined ? { is_default: v.is_default } : {}),
    })),
    ...(product.shared_copy ? { shared_copy: { ...product.shared_copy } } : {}),
    ...(product.private_copy ? { private_copy: { ...product.private_copy } } : {}),
    is_featured: product.is_featured,
    is_active: product.is_active,
    stock_status: product.stock_status,
    sort_order: product.sort_order,
  };
}

/**
 * Projects a narrow Customer Order DTO, strictly stripping internal `admin_note`
 * and tainting the raw database record so it can never leak across the RSC boundary.
 */
export function projectCustomerOrderDto(
  rawOrder: Order
): Omit<Order, 'admin_note'> {
  taintObjectIfSupported(
    rawOrder,
    'Raw order records must be projected via projectCustomerOrderDto before passing to Client Components.'
  );
  return {
    id: rawOrder.id,
    order_number: rawOrder.order_number,
    customer_id: rawOrder.customer_id,
    customer_name: rawOrder.customer_name,
    customer_email: rawOrder.customer_email,
    whatsapp_number: rawOrder.whatsapp_number,
    payment_method: rawOrder.payment_method,
    sender_number: rawOrder.sender_number,
    transaction_id: rawOrder.transaction_id,
    plan_summary: rawOrder.plan_summary,
    items: rawOrder.items.map((item) => ({ ...item })),
    total_bdt: rawOrder.total_bdt,
    status: rawOrder.status,
    n8n_webhook_dispatched: rawOrder.n8n_webhook_dispatched,
    created_at: rawOrder.created_at,
  };
}

export function projectPublicReviewDto(review: Review): Review {
  return {
    id: review.id,
    customer_name: review.customer_name,
    initials: review.initials,
    city: review.city,
    rating: review.rating,
    plan_tag: review.plan_tag,
    product_slug: review.product_slug ?? '',
    comment: review.comment,
    verified: review.verified,
    avatar_gradient: review.avatar_gradient,
    created_at: review.created_at,
  };
}

export function projectPublicFaqDto(faq: FaqItem): FaqItem {
  return {
    id: faq.id,
    question: faq.question,
    answer: faq.answer,
    sort_order: faq.sort_order,
    is_active: faq.is_active,
  };
}

export function projectPublicSiteSettingsDto(
  settings: SiteSettings
): SiteSettings {
  return { ...settings };
}

/**
 * Verifies the active admin session inside the Server-Only DAL and taints any
 * embedded upstream access token so it cannot be serialized to Client Components.
 */
export async function verifyAdminDalSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(ADMIN_COOKIE_NAME)?.value ??
    cookieStore.get(LEGACY_ADMIN_COOKIE_NAME)?.value;
  const session = await verifyAdminSession(token);
  if (session) {
    taintValueIfSupported(
      session.supabaseAccessToken,
      'Do not pass AdminSessionPayload.supabaseAccessToken to Client Components.'
    );
  }
  return session;
}

/**
 * Verifies the active customer session inside the Server-Only DAL and taints any
 * embedded upstream access token so it cannot be serialized to Client Components.
 */
export async function verifyCustomerDalSession(): Promise<CustomerSessionPayload | null> {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(CUSTOMER_COOKIE_NAME)?.value ??
    cookieStore.get(LEGACY_CUSTOMER_COOKIE_NAME)?.value;
  const session = await verifyCustomerSession(token);
  if (session) {
    taintValueIfSupported(
      session.supabaseAccessToken,
      'Do not pass CustomerSessionPayload.supabaseAccessToken to Client Components.'
    );
  }
  return session;
}

/**
 * Returns projected public storefront DTOs from the CMS snapshot.
 */
export async function getPublicStorefrontDal() {
  const { data, source } = await readPublicCmsSnapshot();
  return {
    source,
    siteSettings: projectPublicSiteSettingsDto(data.site_settings),
    products: data.products
      .filter((p) => p.is_active !== false)
      .map(projectPublicProductDto),
    reviews: data.reviews.map(projectPublicReviewDto),
    faqs: data.faqs
      .filter((f) => f.is_active !== false)
      .map(projectPublicFaqDto),
  };
}

/**
 * Enforces anti-IDOR object ownership (`customer_id === session.sub`) and projects
 * narrow customer order DTOs without `admin_note`.
 */
export async function getCustomerOrdersDal(): Promise<
  Array<Omit<Order, 'admin_note'>>
> {
  const session = await verifyCustomerDalSession();
  if (!session) {
    return [];
  }
  const orders = await listCustomerOrdersRecord({
    customerId: session.sub,
    customerEmail: session.email,
  });
  return orders.map(projectCustomerOrderDto);
}

export async function getCustomerOrderByIdDal(
  orderId: string
): Promise<Omit<Order, 'admin_note'> | null> {
  const session = await verifyCustomerDalSession();
  if (!session) {
    return null;
  }
  const order = await getCustomerOrderByIdRecord(orderId, {
    customerId: session.sub,
    customerEmail: session.email,
  });
  return order ? projectCustomerOrderDto(order) : null;
}
