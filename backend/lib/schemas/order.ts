import { z } from 'zod';
import {
  assertNoPrototypePollution,
  COUPON_CODE_REGEX,
  isPlainObject,
  isSafeRecordId,
  TAILWIND_GRADIENT_REGEX,
  type ValidationResult,
} from './primitives';
import { brandIconKeySchema, type BrandIconKey } from './product';
import { isSafeProductMediaUrl } from './url';

export const paymentMethodSchema = z.enum(['bkash', 'nagad']);
export const orderStatusSchema = z.enum(['pending', 'delivered', 'cancelled']);

export const cartItemSchema = z.object({
  id: z.string(),
  product_id: z.string(),
  slug: z.string(),
  product_name: z.string(),
  variant_id: z.string(),
  variant_label: z.string(),
  price_bdt: z.number(),
  quantity: z.number(),
  brand_gradient: z.string(),
  icon_key: brandIconKeySchema,
  icon_url: z.string().optional(),
});

export const orderSchema = z.object({
  id: z.string(),
  order_number: z.string(),
  customer_id: z.string().optional(),
  customer_name: z.string(),
  customer_email: z.string(),
  whatsapp_number: z.string(),
  payment_method: paymentMethodSchema,
  transaction_id: z.string(),
  sender_number: z.string(),
  plan_summary: z.string(),
  items: z.array(cartItemSchema),
  total_bdt: z.number(),
  coupon_code: z.string().optional(),
  status: orderStatusSchema,
  admin_note: z.string().optional(),
  n8n_webhook_dispatched: z.boolean().optional(),
  created_at: z.string(),
});

export type PaymentMethod = z.infer<typeof paymentMethodSchema>;
export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type CartItem = z.infer<typeof cartItemSchema>;
export type Order = z.infer<typeof orderSchema>;

function readCouponCode(raw: unknown): string | undefined {
  const code = typeof raw === 'string' ? raw.trim().toUpperCase() : '';
  return COUPON_CODE_REGEX.test(code) ? code : undefined;
}

const BRAND_ICON_KEYS = new Set<BrandIconKey>(brandIconKeySchema.options);
const PAYMENT_METHODS = new Set<PaymentMethod>(paymentMethodSchema.options);
const ORDER_STATUSES = new Set<OrderStatus>(orderStatusSchema.options);

export function stripCartItem(raw: unknown): CartItem {
  const obj = isPlainObject(raw) ? raw : {};
  const gradCandidate =
    typeof obj.brand_gradient === 'string' ? obj.brand_gradient.trim() : '';
  return {
    id: typeof obj.id === 'string' ? obj.id.slice(0, 120) : '',
    product_id:
      typeof obj.product_id === 'string' ? obj.product_id.slice(0, 80) : '',
    slug: typeof obj.slug === 'string' ? obj.slug.slice(0, 90) : '',
    product_name:
      typeof obj.product_name === 'string'
        ? obj.product_name.slice(0, 120)
        : '',
    variant_id:
      typeof obj.variant_id === 'string' ? obj.variant_id.slice(0, 80) : '',
    variant_label:
      typeof obj.variant_label === 'string'
        ? obj.variant_label.slice(0, 80)
        : '',
    price_bdt:
      typeof obj.price_bdt === 'number' && Number.isFinite(obj.price_bdt)
        ? Math.max(0, Math.round(obj.price_bdt))
        : 0,
    quantity:
      typeof obj.quantity === 'number' && Number.isFinite(obj.quantity)
        ? Math.max(1, Math.min(100, Math.round(obj.quantity)))
        : 1,
    brand_gradient:
      gradCandidate && TAILWIND_GRADIENT_REGEX.test(gradCandidate)
        ? gradCandidate.slice(0, 120)
        : 'from-indigo-500 to-violet-600',
    icon_key:
      typeof obj.icon_key === 'string' &&
      BRAND_ICON_KEYS.has(obj.icon_key as BrandIconKey)
        ? (obj.icon_key as BrandIconKey)
        : 'netflix',
    ...(isSafeProductMediaUrl(obj.icon_url)
      ? { icon_url: obj.icon_url.trim() }
      : {}),
  };
}

export function sanitizeOrder(raw: unknown): Order | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || !isSafeRecordId(raw.id.trim())) {
    return null;
  }
  const id = raw.id.trim();
  if (typeof raw.customer_name !== 'string' || !raw.customer_name.trim()) {
    return null;
  }

  const order_number =
    typeof raw.order_number === 'string' && raw.order_number.trim()
      ? raw.order_number.trim().slice(0, 60)
      : id;
  const customer_id =
    typeof raw.customer_id === 'string' && raw.customer_id.trim()
      ? raw.customer_id.trim().slice(0, 80)
      : undefined;
  const customer_name = raw.customer_name.trim().slice(0, 80);
  const customer_email =
    typeof raw.customer_email === 'string'
      ? raw.customer_email.trim().slice(0, 254)
      : '';
  const whatsapp_number =
    typeof raw.whatsapp_number === 'string'
      ? raw.whatsapp_number.trim().slice(0, 40)
      : '';
  const payment_method: PaymentMethod =
    typeof raw.payment_method === 'string' &&
    PAYMENT_METHODS.has(raw.payment_method as PaymentMethod)
      ? (raw.payment_method as PaymentMethod)
      : 'bkash';
  const transaction_id =
    typeof raw.transaction_id === 'string'
      ? raw.transaction_id.trim().slice(0, 80)
      : '';
  const sender_number =
    typeof raw.sender_number === 'string'
      ? raw.sender_number.trim().slice(0, 40)
      : '';
  const plan_summary =
    typeof raw.plan_summary === 'string'
      ? raw.plan_summary.trim().slice(0, 240)
      : '';
  const items = Array.isArray(raw.items)
    ? raw.items.slice(0, 50).map(stripCartItem)
    : [];
  const total_bdt =
    typeof raw.total_bdt === 'number' &&
    Number.isFinite(raw.total_bdt) &&
    raw.total_bdt >= 0
      ? Math.round(raw.total_bdt)
      : 0;
  const status: OrderStatus =
    typeof raw.status === 'string' &&
    ORDER_STATUSES.has(raw.status as OrderStatus)
      ? (raw.status as OrderStatus)
      : 'pending';
  const coupon_code = readCouponCode(raw.coupon_code);
  const admin_note =
    typeof raw.admin_note === 'string' && raw.admin_note.trim()
      ? raw.admin_note.trim().slice(0, 1000)
      : undefined;
  const n8n_webhook_dispatched =
    typeof raw.n8n_webhook_dispatched === 'boolean'
      ? raw.n8n_webhook_dispatched
      : undefined;
  const created_at =
    typeof raw.created_at === 'string' && raw.created_at.trim()
      ? raw.created_at.trim().slice(0, 64)
      : new Date().toISOString();

  return {
    id,
    order_number,
    ...(customer_id !== undefined ? { customer_id } : {}),
    customer_name,
    customer_email,
    whatsapp_number,
    payment_method,
    transaction_id,
    sender_number,
    plan_summary,
    items,
    total_bdt,
    ...(coupon_code !== undefined ? { coupon_code } : {}),
    status,
    ...(admin_note !== undefined ? { admin_note } : {}),
    ...(n8n_webhook_dispatched !== undefined ? { n8n_webhook_dispatched } : {}),
    created_at,
  };
}

export function stripOrder(raw: unknown): Order {
  const sanitized = sanitizeOrder(raw);
  if (sanitized) return sanitized;

  const obj = isPlainObject(raw) ? raw : {};
  const id =
    typeof obj.id === 'string' && isSafeRecordId(obj.id.trim())
      ? obj.id.trim()
      : `ord_${Date.now()}`;
  const order_number =
    typeof obj.order_number === 'string'
      ? obj.order_number.trim().slice(0, 60)
      : id;
  const customer_id =
    typeof obj.customer_id === 'string' && obj.customer_id.trim()
      ? obj.customer_id.trim().slice(0, 80)
      : undefined;
  const customer_name =
    typeof obj.customer_name === 'string'
      ? obj.customer_name.trim().slice(0, 80)
      : '';
  const customer_email =
    typeof obj.customer_email === 'string'
      ? obj.customer_email.trim().slice(0, 254)
      : '';
  const whatsapp_number =
    typeof obj.whatsapp_number === 'string'
      ? obj.whatsapp_number.trim().slice(0, 40)
      : '';
  const payment_method: PaymentMethod =
    typeof obj.payment_method === 'string' &&
    PAYMENT_METHODS.has(obj.payment_method as PaymentMethod)
      ? (obj.payment_method as PaymentMethod)
      : 'bkash';
  const transaction_id =
    typeof obj.transaction_id === 'string'
      ? obj.transaction_id.trim().slice(0, 80)
      : '';
  const sender_number =
    typeof obj.sender_number === 'string'
      ? obj.sender_number.trim().slice(0, 40)
      : '';
  const plan_summary =
    typeof obj.plan_summary === 'string'
      ? obj.plan_summary.trim().slice(0, 240)
      : '';
  const items = Array.isArray(obj.items)
    ? obj.items.slice(0, 50).map(stripCartItem)
    : [];
  const total_bdt =
    typeof obj.total_bdt === 'number' &&
    Number.isFinite(obj.total_bdt) &&
    obj.total_bdt >= 0
      ? Math.round(obj.total_bdt)
      : 0;
  const status: OrderStatus =
    typeof obj.status === 'string' &&
    ORDER_STATUSES.has(obj.status as OrderStatus)
      ? (obj.status as OrderStatus)
      : 'pending';
  const coupon_code = readCouponCode(obj.coupon_code);
  const admin_note =
    typeof obj.admin_note === 'string' && obj.admin_note.trim()
      ? obj.admin_note.trim().slice(0, 1000)
      : undefined;
  const n8n_webhook_dispatched =
    typeof obj.n8n_webhook_dispatched === 'boolean'
      ? obj.n8n_webhook_dispatched
      : undefined;
  const created_at =
    typeof obj.created_at === 'string' && obj.created_at.trim()
      ? obj.created_at.trim().slice(0, 64)
      : new Date().toISOString();

  return {
    id,
    order_number,
    ...(customer_id !== undefined ? { customer_id } : {}),
    customer_name,
    customer_email,
    whatsapp_number,
    payment_method,
    transaction_id,
    sender_number,
    plan_summary,
    items,
    total_bdt,
    ...(coupon_code !== undefined ? { coupon_code } : {}),
    status,
    ...(admin_note !== undefined ? { admin_note } : {}),
    ...(n8n_webhook_dispatched !== undefined ? { n8n_webhook_dispatched } : {}),
    created_at,
  };
}

export function validateOrderStatusInput(
  raw: unknown
): ValidationResult<OrderStatus> {
  const schema = assertNoPrototypePollution(
    z.object({
      status: orderStatusSchema,
    }),
    'Request body must be a JSON object.'
  );
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === 'status') {
      return { ok: false, error: 'Invalid order status.' };
    }
    return {
      ok: false,
      error: issue?.message || 'Request body must be a JSON object.',
    };
  }
  return { ok: true, data: parsed.data.status };
}

export function validateOrderPatchInput(
  raw: unknown
): ValidationResult<{ status?: OrderStatus; admin_note?: string }> {
  const schema = assertNoPrototypePollution(
    z.object({
      status: orderStatusSchema.optional(),
      admin_note: z
        .string({ message: 'admin_note must be a string.' })
        .max(1000, 'admin_note must not exceed 1000 characters.')
        .transform((val) => val.trim())
        .optional(),
    }),
    'Request body must be a JSON object.'
  );
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    if (issue?.path[0] === 'status') {
      return { ok: false, error: 'Invalid order status.' };
    }
    return { ok: false, error: issue?.message || 'Invalid order patch.' };
  }
  if (
    parsed.data.status === undefined &&
    parsed.data.admin_note === undefined
  ) {
    return { ok: false, error: 'Provide status or admin_note to update.' };
  }
  return { ok: true, data: parsed.data };
}
