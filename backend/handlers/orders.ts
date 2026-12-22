import 'server-only';
import { NextResponse } from 'next/server';
import { CmsRepositoryError } from '@backend/lib/cms-store';
import { verifySameOrigin } from '@backend/lib/csrf';
import { getCustomerSession } from '@backend/lib/customer-auth';
import { IdempotencyConflictError } from '@backend/lib/idempotency';
import { consumeRateLimit, extractClientIp } from '@backend/lib/rate-limit';
import { isPlainObject, sanitizePlainText, validateRecordId } from '@backend/lib/validation';
import {
  OrderRejectedError,
  placeOrder,
  placeOrderOnce,
  type OrderRequest,
} from '@backend/services/order-placement';
import { jsonError, readJsonBody, type IdRouteContext } from '@backend/handlers/http';
import { requireAdminSession } from '@backend/lib/admin-session';
import type { PaymentMethod } from '@/types/store';

const PHONE_REGEX = /^\+?[0-9][0-9\s-]{6,22}$/;
const TRX_REGEX = /^[A-Za-z0-9_-]{6,40}$/;
const DUPLICATE_ORDER =
  'This order was already submitted, or this transaction ID has already been used for another order.';
const REUSED_KEY = 'This checkout request was already used for a different order. Please refresh and try again.';

/**
 * GET /api/orders — Strictly restricted to authenticated admins (401 for unauthenticated callers).
 * Prevents any public enumeration or BOLA/IDOR leak of customer orders.
 */
export async function blockOrderListing() {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;
  return jsonError('Use /admin/orders to inspect order records.', 403);
}

/**
 * POST /api/orders — Public order submission (no payment gateway).
 * - Enforces CSRF same-origin & per-IP rate limiting.
 * - Ignores ALL client-submitted price, total, discount, status, id, role, or admin_note fields.
 * - Recomputes exact BDT totals strictly from server-side CMS product & coupon records.
 * - Forces status = 'pending'.
 * - Submitting the same order again (double-click, retry) returns the first order's confirmation.
 * - Returns ONLY minimal confirmation metadata: { ok: true, orderId, referenceCode, status: 'pending', totalBdt, createdAt }.
 */
export async function submitOrder(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;

  const customerSession = await getCustomerSession();
  if (!customerSession) {
    return jsonError('Please sign in or create an account before placing an order.', 401);
  }

  const ip = extractClientIp(request);
  const rate = consumeRateLimit('public-orders-post', ip, 10, 10 * 60 * 1000);
  if (!rate.allowed) {
    return jsonError('Too many order submissions. Please wait a few minutes.', 429, {
      headers: { 'Retry-After': String(rate.retryAfterSeconds ?? 60) },
    });
  }

  const parsed = await readJsonBody(request);
  if (!parsed.ok) return parsed.response;
  const rawBody = parsed.body;

  if (!isPlainObject(rawBody)) {
    return jsonError('Order payload must be a JSON object.', 400);
  }

  const customerName =
    typeof rawBody.customer_name === 'string'
      ? sanitizePlainText(rawBody.customer_name, 80)
      : '';
  if (!customerName || customerName.length < 2) {
    return jsonError('Customer name is required (2–80 characters).', 400);
  }

  const whatsappNumber =
    typeof rawBody.whatsapp_number === 'string' ? rawBody.whatsapp_number.trim() : '';
  if (!PHONE_REGEX.test(whatsappNumber)) {
    return jsonError('Valid WhatsApp number is required.', 400);
  }

  const paymentMethod: PaymentMethod | null =
    rawBody.payment_method === 'bkash' || rawBody.payment_method === 'nagad'
      ? rawBody.payment_method
      : null;
  if (!paymentMethod) {
    return jsonError('Payment method must be "bkash" or "nagad".', 400);
  }

  const transactionId =
    typeof rawBody.transaction_id === 'string' ? rawBody.transaction_id.trim() : '';
  if (!TRX_REGEX.test(transactionId)) {
    return jsonError('Valid transaction reference ID is required.', 400);
  }

  if (!Array.isArray(rawBody.items) || rawBody.items.length === 0 || rawBody.items.length > 20) {
    return jsonError('Order must include between 1 and 20 valid subscription items.', 400);
  }

  const order: OrderRequest = {
    customerName,
    customerEmail:
      typeof rawBody.customer_email === 'string' && rawBody.customer_email.trim()
        ? sanitizePlainText(rawBody.customer_email, 254)
        : customerSession.email,
    whatsappNumber,
    paymentMethod,
    senderNumber:
      typeof rawBody.sender_number === 'string' && PHONE_REGEX.test(rawBody.sender_number.trim())
        ? rawBody.sender_number.trim()
        : whatsappNumber,
    transactionId,
    items: rawBody.items,
    couponCode: rawBody.coupon_code ?? rawBody.couponCode,
  };

  try {
    const { result, replayed } = await placeOrderOnce({
      customerId: customerSession.sub,
      clientKey: request.headers.get('idempotency-key'),
      order,
      execute: () =>
        placeOrder(order, {
          id: customerSession.sub,
          accessToken: customerSession.supabaseAccessToken,
        }),
    });
    return NextResponse.json(result, {
      status: 201,
      ...(replayed ? { headers: { 'Idempotency-Replayed': 'true' } } : {}),
    });
  } catch (err) {
    if (err instanceof OrderRejectedError) return jsonError(err.message, err.status);
    if (err instanceof IdempotencyConflictError) return jsonError(REUSED_KEY, 409);
    if (err instanceof CmsRepositoryError && err.code === 'COUPON_EXHAUSTED') {
      return jsonError(err.message, 409);
    }
    // Duplicate order, or a bKash/Nagad transaction ID already used for another order.
    // The repository's message is internal (it names tables and statuses), so it is not echoed.
    if (err instanceof CmsRepositoryError && err.code === 'CONFLICT') {
      return jsonError(DUPLICATE_ORDER, 409);
    }
    return jsonError('Unable to save order right now.', 500);
  }
}

/**
 * GET /api/orders/[id] — Block all unauthenticated order lookups by ID (401).
 * Prevents BOLA / IDOR enumeration of customer phone numbers, emails, and transaction IDs.
 */
export async function blockOrderLookup(_request: Request, { params }: IdRouteContext) {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;
  const { id } = await params;
  const idCheck = validateRecordId(id);
  if (!idCheck.ok) return jsonError(idCheck.error, 400);
  return jsonError('Use /admin/orders to inspect order records.', 403);
}

/** PATCH /api/orders/[id] — public path closed; admins use /api/admin/orders/[id]. */
export async function blockOrderPatch(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;
  return jsonError('Use /api/admin/orders/[id] for authenticated order updates.', 403);
}

/** DELETE /api/orders/[id] — orders are never deleted through the API. */
export async function blockOrderDelete(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) return csrfError;
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) return errorResponse;
  return jsonError('Order deletion is restricted.', 403);
}
