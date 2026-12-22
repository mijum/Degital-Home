import 'server-only';
import {
  computeVerifiedCouponDiscountBdt,
  createOrderRecord,
  readPublicCmsSnapshot,
} from '@backend/lib/cms-store';
import {
  claimOrAwaitIdempotencyKey,
  computeIdempotencyPayloadHash,
  normalizeTransactionId,
} from '@backend/lib/idempotency';
import {
  computeOrderVerificationSeal,
  generateUniqueInvoiceId,
  generateUniqueOrderId,
} from '@backend/lib/order-verification';
import { isPlainObject, sanitizeOrder } from '@backend/lib/validation';
import {
  applyVerifiedDiscount,
  buildPlanSummary,
  verifyOrderItems,
} from '@backend/services/order-pricing';
import type { PaymentMethod, Product } from '@/types/store';

const CHECKOUT_UNAVAILABLE = 'Checkout is temporarily unavailable. Please try again shortly.';
const CLIENT_KEY_REGEX = /^[A-Za-z0-9_-]{8,128}$/;

/** Checkout fields after the handler validated them. `items` and `couponCode` are still as sent. */
export interface OrderRequest {
  customerName: string;
  customerEmail: string;
  whatsappNumber: string;
  paymentMethod: PaymentMethod;
  senderNumber: string;
  transactionId: string;
  items: readonly unknown[];
  couponCode: unknown;
}

/** The public response body of POST /api/orders. */
export interface OrderConfirmation {
  ok: true;
  orderId: string;
  referenceCode: string;
  verificationCode: string;
  status: 'pending';
  totalBdt: number;
  createdAt: string;
}

/** An order that cannot be placed, with the message and HTTP status the customer gets. */
export class OrderRejectedError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'OrderRejectedError';
    this.status = status;
  }
}

/** Prices the order from the server's catalog, saves it as pending and seals the confirmation. */
export async function placeOrder(
  order: OrderRequest,
  customer: { id: string; accessToken?: string }
): Promise<OrderConfirmation> {
  // Re-calculate item prices strictly from server-side CMS catalog (ignoring any client price/total/discount)
  let catalogProducts: Product[];
  try {
    catalogProducts = (await readPublicCmsSnapshot()).data.products;
  } catch {
    throw new OrderRejectedError(CHECKOUT_UNAVAILABLE, 503);
  }
  const pricing = verifyOrderItems(order.items, catalogProducts);
  if (!pricing.ok) throw new OrderRejectedError(pricing.error, 400);

  // Re-calculate optional promo coupon strictly from server-side coupon store
  let discountBdt: number;
  try {
    discountBdt = await computeVerifiedCouponDiscountBdt(order.couponCode, pricing.subtotalBdt);
  } catch {
    throw new OrderRejectedError(CHECKOUT_UNAVAILABLE, 503);
  }

  const createdAt = new Date().toISOString();
  const cleanOrder = sanitizeOrder({
    id: generateUniqueOrderId(),
    order_number: generateUniqueInvoiceId(createdAt),
    customer_id: customer.id,
    customer_name: order.customerName,
    customer_email: order.customerEmail,
    whatsapp_number: order.whatsappNumber,
    payment_method: order.paymentMethod,
    sender_number: order.senderNumber,
    transaction_id: order.transactionId,
    plan_summary: buildPlanSummary(pricing.items),
    items: pricing.items,
    total_bdt: applyVerifiedDiscount(pricing.subtotalBdt, discountBdt),
    status: 'pending',
    n8n_webhook_dispatched: false,
    created_at: createdAt,
  });
  if (!cleanOrder) throw new OrderRejectedError('Invalid order record.', 400);

  const couponCode = typeof order.couponCode === 'string' ? order.couponCode.trim() : '';
  const saved = await createOrderRecord(cleanOrder, {
    customerId: customer.id,
    customerAccessToken: customer.accessToken,
    ...(couponCode ? { couponCode } : {}),
    subtotalBdt: pricing.subtotalBdt,
  });

  // Minimal safe confirmation payload — zero PII echo, zero admin notes, zero internal metadata
  return {
    ok: true,
    orderId: saved.id,
    referenceCode: saved.order_number,
    verificationCode: computeOrderVerificationSeal({
      orderId: saved.id,
      referenceCode: saved.order_number,
      totalBdt: saved.total_bdt,
      paymentMethod: saved.payment_method,
      transactionId: saved.transaction_id,
      whatsappNumber: saved.whatsapp_number,
    }),
    status: 'pending',
    totalBdt: saved.total_bdt,
    createdAt: saved.created_at,
  };
}

/** The same order gives the same fingerprint, whatever the field order, extra fields or letter case. */
function fingerprintOrder(order: OrderRequest): string {
  return computeIdempotencyPayloadHash({
    ...order,
    transactionId: normalizeTransactionId(order.transactionId),
    couponCode:
      typeof order.couponCode === 'string' ? order.couponCode.trim().toUpperCase() : null,
    items: order.items.map((item) =>
      isPlainObject(item)
        ? [
            item.product_id ?? item.productId ?? null,
            item.variant_id ?? item.variantId ?? null,
            item.quantity ?? null,
          ]
        : null
    ),
  });
}

/**
 * Runs `execute` once per order: a double-click, a retry after a lost response or a refreshed form
 * gets the first order's confirmation back instead of an error or a second order.
 * - `clientKey` is the optional `Idempotency-Key` header. Without a usable one, the order's own
 *   fingerprint is the key, so the storefront needs no change.
 * - Keys belong to one customer; nobody can replay someone else's confirmation.
 * - A rejected order releases its key, so the customer can correct it and try again.
 * The registry is per server process. Across several servers, the database's unique
 * (payment method, transaction ID) index still prevents a second order.
 */
export function placeOrderOnce(params: {
  customerId: string;
  clientKey?: string | null;
  order: OrderRequest;
  execute: () => Promise<OrderConfirmation>;
}): Promise<{ result: OrderConfirmation; replayed: boolean }> {
  const requestHash = fingerprintOrder(params.order);
  const clientKey = params.clientKey?.trim() ?? '';
  return claimOrAwaitIdempotencyKey({
    callerId: params.customerId,
    idempotencyKey: CLIENT_KEY_REGEX.test(clientKey) ? `client:${clientKey}` : `order:${requestHash}`,
    requestHash,
    execute: params.execute,
  });
}
