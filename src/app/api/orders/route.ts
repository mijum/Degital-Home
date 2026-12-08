import { NextResponse } from 'next/server';
import {
  CmsRepositoryError,
  computeVerifiedCouponDiscountBdt,
  createOrderRecord,
  readPublicCmsSnapshot,
} from '../../../../backend/lib/cms-store';
import { verifySameOrigin } from '../../../../backend/lib/csrf';
import { getCustomerSession } from '../../../../backend/lib/customer-auth';
import {
  computeOrderVerificationSeal,
  generateUniqueInvoiceId,
  generateUniqueOrderId,
} from '../../../../backend/lib/order-verification';
import {
  consumeRateLimit,
  extractClientIp,
} from '../../../../backend/lib/rate-limit';
import {
  isPlainObject,
  sanitizeOrder,
  sanitizePlainText,
} from '../../../../backend/lib/validation';
import { requireAdminSession } from '@/lib/cms';
import type { CartItem, PaymentMethod } from '@/types/store';

const PHONE_REGEX = /^\+?[0-9][0-9\s-]{6,22}$/;
const TRX_REGEX = /^[A-Za-z0-9_-]{6,40}$/;

/**
 * GET /api/orders — Strictly restricted to authenticated admins (401 for unauthenticated callers).
 * Prevents any public enumeration or BOLA/IDOR leak of customer orders.
 */
export async function GET() {
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) {
    return errorResponse;
  }
  return NextResponse.json(
    { error: 'Use /admin/orders to inspect order records.' },
    { status: 403 }
  );
}

/**
 * POST /api/orders — Public order submission (no payment gateway).
 * - Enforces CSRF same-origin & per-IP rate limiting.
 * - Ignores ALL client-submitted price, total, discount, status, id, role, or admin_note fields.
 * - Recomputes exact BDT totals strictly from server-side CMS product & coupon records.
 * - Forces status = 'pending'.
 * - Returns ONLY minimal confirmation metadata: { ok: true, orderId, referenceCode, status: 'pending', totalBdt, createdAt }.
 */
export async function POST(request: Request) {
  const csrfError = verifySameOrigin(request);
  if (csrfError) {
    return csrfError;
  }

  const customerSession = await getCustomerSession();
  if (!customerSession) {
    return NextResponse.json(
      { error: 'Please sign in or create an account before placing an order.' },
      { status: 401 }
    );
  }

  const ip = extractClientIp(request);
  const rate = consumeRateLimit('public-orders-post', ip, 10, 10 * 60 * 1000);
  if (!rate.allowed) {
    return NextResponse.json(
      { error: 'Too many order submissions. Please wait a few minutes.' },
      {
        status: 429,
        headers: { 'Retry-After': String(rate.retryAfterSeconds ?? 60) },
      }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: 'Invalid JSON request body.' },
      { status: 400 }
    );
  }

  if (!isPlainObject(rawBody)) {
    return NextResponse.json(
      { error: 'Order payload must be a JSON object.' },
      { status: 400 }
    );
  }

  const customerName =
    typeof rawBody.customer_name === 'string'
      ? sanitizePlainText(rawBody.customer_name, 80)
      : '';
  if (!customerName || customerName.length < 2) {
    return NextResponse.json(
      { error: 'Customer name is required (2–80 characters).' },
      { status: 400 }
    );
  }

  const whatsappNumber =
    typeof rawBody.whatsapp_number === 'string'
      ? rawBody.whatsapp_number.trim()
      : '';
  if (!PHONE_REGEX.test(whatsappNumber)) {
    return NextResponse.json(
      { error: 'Valid WhatsApp number is required.' },
      { status: 400 }
    );
  }

  const paymentMethod: PaymentMethod | null =
    rawBody.payment_method === 'bkash' || rawBody.payment_method === 'nagad'
      ? rawBody.payment_method
      : null;
  if (!paymentMethod) {
    return NextResponse.json(
      { error: 'Payment method must be "bkash" or "nagad".' },
      { status: 400 }
    );
  }

  const transactionId =
    typeof rawBody.transaction_id === 'string'
      ? rawBody.transaction_id.trim()
      : '';
  if (!TRX_REGEX.test(transactionId)) {
    return NextResponse.json(
      { error: 'Valid transaction reference ID is required.' },
      { status: 400 }
    );
  }

  if (
    !Array.isArray(rawBody.items) ||
    rawBody.items.length === 0 ||
    rawBody.items.length > 20
  ) {
    return NextResponse.json(
      { error: 'Order must include between 1 and 20 valid subscription items.' },
      { status: 400 }
    );
  }

  // Re-calculate item prices strictly from server-side CMS catalog (ignoring any client price/total/discount)
  const { data: catalogSnapshot } = await readPublicCmsSnapshot();
  const activeProducts = new Map(
    catalogSnapshot.products
      .filter((p) => p.is_active !== false)
      .map((p) => [p.id, p])
  );

  const verifiedItems: CartItem[] = [];
  let serverSubtotalBdt = 0;

  for (const rawItem of rawBody.items) {
    if (!isPlainObject(rawItem)) {
      return NextResponse.json({ error: 'Invalid cart item.' }, { status: 400 });
    }
    const rawProdId = rawItem.product_id ?? rawItem.productId;
    const rawVarId = rawItem.variant_id ?? rawItem.variantId;
    const prodId = typeof rawProdId === 'string' ? rawProdId.trim() : '';
    const varId = typeof rawVarId === 'string' ? rawVarId.trim() : '';
    const qty =
      typeof rawItem.quantity === 'number' &&
      Number.isInteger(rawItem.quantity) &&
      rawItem.quantity >= 1 &&
      rawItem.quantity <= 10
        ? rawItem.quantity
        : 0;

    if (!prodId || !varId || qty === 0) {
      return NextResponse.json(
        {
          error:
            'Each order item requires valid productId, variantId, and quantity (1–10).',
        },
        { status: 400 }
      );
    }

    const matchedProduct = activeProducts.get(prodId);
    const matchedVariant = matchedProduct?.variants.find((v) => v.id === varId);
    if (!matchedProduct || !matchedVariant) {
      return NextResponse.json(
        { error: 'One or more requested subscription variants do not exist.' },
        { status: 400 }
      );
    }

    serverSubtotalBdt += matchedVariant.price_bdt * qty;
    verifiedItems.push({
      id: `${matchedProduct.id}_${matchedVariant.id}`,
      product_id: matchedProduct.id,
      slug: matchedProduct.slug,
      product_name: matchedProduct.name,
      variant_id: matchedVariant.id,
      variant_label: matchedVariant.label,
      price_bdt: matchedVariant.price_bdt,
      quantity: qty,
      brand_gradient: matchedProduct.brand_gradient,
      icon_key: matchedProduct.icon_key,
      ...(matchedProduct.icon_url ? { icon_url: matchedProduct.icon_url } : {}),
    });
  }

  // Re-calculate optional promo coupon strictly from server-side coupon store
  const rawCouponCode = rawBody.coupon_code ?? rawBody.couponCode;
  const verifiedDiscountBdt = await computeVerifiedCouponDiscountBdt(
    rawCouponCode,
    serverSubtotalBdt
  );
  const serverTotalBdt = Math.max(1, serverSubtotalBdt - verifiedDiscountBdt);

  const createdAt = new Date().toISOString();
  const orderId = generateUniqueOrderId();
  const referenceCode = generateUniqueInvoiceId(createdAt);

  const customerEmail =
    typeof rawBody.customer_email === 'string' && rawBody.customer_email.trim()
      ? sanitizePlainText(rawBody.customer_email, 254)
      : customerSession.email;
  const senderNumber =
    typeof rawBody.sender_number === 'string' &&
    PHONE_REGEX.test(rawBody.sender_number.trim())
      ? rawBody.sender_number.trim()
      : whatsappNumber;

  const cleanOrder = sanitizeOrder({
    id: orderId,
    order_number: referenceCode,
    customer_id: customerSession.sub,
    customer_name: customerName,
    customer_email: customerEmail,
    whatsapp_number: whatsappNumber,
    payment_method: paymentMethod,
    sender_number: senderNumber,
    transaction_id: transactionId,
    plan_summary: verifiedItems
      .map((i) => `${i.product_name} · ${i.variant_label} (x${i.quantity})`)
      .join(', ')
      .slice(0, 240),
    items: verifiedItems,
    total_bdt: serverTotalBdt,
    status: 'pending',
    n8n_webhook_dispatched: false,
    created_at: createdAt,
  });

  if (!cleanOrder) {
    return NextResponse.json({ error: 'Invalid order record.' }, { status: 400 });
  }

  try {
    const saved = await createOrderRecord(cleanOrder, {
      customerId: customerSession.sub,
      customerAccessToken: customerSession.supabaseAccessToken,
      ...(typeof rawCouponCode === 'string' && rawCouponCode.trim()
        ? { couponCode: rawCouponCode.trim() }
        : {}),
      subtotalBdt: serverSubtotalBdt,
    });
    const verificationCode = computeOrderVerificationSeal({
      orderId: saved.id,
      referenceCode: saved.order_number,
      totalBdt: saved.total_bdt,
      paymentMethod: saved.payment_method,
      transactionId: saved.transaction_id,
      whatsappNumber: saved.whatsapp_number,
    });
    // Minimal safe confirmation payload — zero PII echo, zero admin notes, zero internal metadata
    return NextResponse.json(
      {
        ok: true,
        orderId: saved.id,
        referenceCode: saved.order_number,
        verificationCode,
        status: 'pending',
        totalBdt: saved.total_bdt,
        createdAt: saved.created_at,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof CmsRepositoryError && err.code === 'COUPON_EXHAUSTED') {
      return NextResponse.json(
        { error: err.message },
        { status: 409 }
      );
    }
    return NextResponse.json(
      { error: 'Unable to save order right now.' },
      { status: 500 }
    );
  }
}
