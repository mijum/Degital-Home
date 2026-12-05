import type { CartItem, PaymentMethod } from '@/types/store';

const DEFAULT_STORE_WHATSAPP_NUMBER = '8801948189331';

/**
 * Formats an ISO timestamp in Bangladesh Standard Time (Asia/Dhaka).
 */
export function formatDhakaDateTime(isoString?: string): string {
  const date = isoString ? new Date(isoString) : new Date();
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  try {
    return new Intl.DateTimeFormat('en-BD', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(safeDate);
  } catch {
    return safeDate.toISOString();
  }
}

/**
 * Normalizes a Bangladesh or international phone number into digits-only
 * format suitable for `https://wa.me/<digits>`.
 */
export function normalizeWhatsappDigits(raw: string | undefined | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  // Local Bangladesh 11-digit mobile number (e.g. 01948189331 -> 8801948189331)
  if (digits.length === 11 && digits.startsWith('01')) {
    return `88${digits}`;
  }
  // 10-digit Bangladesh number missing leading 0 (e.g. 1948189331 -> 8801948189331)
  if (digits.length === 10 && digits.startsWith('1')) {
    return `880${digits}`;
  }
  return digits;
}

/**
 * Resolves the store owner's WhatsApp number for checkout notifications.
 * Prioritizes NEXT_PUBLIC_WHATSAPP_NUMBER, then siteSettings.whatsapp_url,
 * then falls back to the configured store default.
 */
export function resolveStoreWhatsappNumber(siteWhatsappUrl?: string): string {
  const fromEnv = normalizeWhatsappDigits(process.env.NEXT_PUBLIC_WHATSAPP_NUMBER);
  if (fromEnv.length >= 10) {
    return fromEnv;
  }

  if (siteWhatsappUrl) {
    const match = siteWhatsappUrl.match(/wa\.me\/(\d{10,15})/i);
    if (match?.[1] && match[1] !== '8801700000000') {
      return match[1];
    }
  }

  return DEFAULT_STORE_WHATSAPP_NUMBER;
}

export interface OrderWhatsappMessageInput {
  storeName?: string;
  orderId?: string;
  referenceCode: string;
  verificationCode?: string;
  createdAt?: string;
  customerName: string;
  customerWhatsapp: string;
  customerEmail?: string;
  paymentMethod: PaymentMethod;
  senderNumber: string;
  transactionId: string;
  couponCode?: string;
  items: CartItem[];
  subtotalBdt?: number;
  discountBdt?: number;
  totalBdt: number;
  siteWhatsappUrl?: string;
}

export function formatOrderWhatsappMessage(
  input: OrderWhatsappMessageInput
): string {
  const storeName = input.storeName?.trim() || 'Digital Home';
  const paymentLabel = input.paymentMethod === 'bkash' ? 'bKash' : 'Nagad';
  const formattedDate = formatDhakaDateTime(input.createdAt);

  const computedSubtotal =
    typeof input.subtotalBdt === 'number'
      ? input.subtotalBdt
      : input.items.reduce((sum, item) => sum + item.price_bdt * item.quantity, 0);
  const computedDiscount =
    typeof input.discountBdt === 'number'
      ? input.discountBdt
      : Math.max(0, computedSubtotal - input.totalBdt);

  const itemsBlock = input.items
    .map((item, idx) => {
      const unitPrice = item.price_bdt.toLocaleString('en-BD');
      const lineTotal = (item.price_bdt * item.quantity).toLocaleString('en-BD');
      return `${idx + 1}. ${item.product_name} — ${item.variant_label}\n   Qty: ${item.quantity} × ৳${unitPrice} = ৳${lineTotal}`;
    })
    .join('\n');

  const lines = [
    `*ORDER INVOICE — ${storeName}*`,
    '----------------------------',
    `Invoice ID: *${input.referenceCode}*`,
    ...(input.orderId ? [`Order ID: ${input.orderId}`] : []),
    ...(input.verificationCode
      ? [`Verification Seal: *${input.verificationCode}*`]
      : []),
    `Date (BDT): ${formattedDate}`,
    'Status: Pending Verification',
    '',
    '*Customer Details*',
    `Name: ${input.customerName}`,
    `WhatsApp: ${input.customerWhatsapp}`,
    ...(input.customerEmail ? [`Email: ${input.customerEmail}`] : []),
    '',
    '*Itemized Summary*',
    itemsBlock,
    '',
    '*Billing Summary*',
    `Subtotal: ৳${computedSubtotal.toLocaleString('en-BD')}`,
    ...(computedDiscount > 0
      ? [
          `Promo Discount${input.couponCode ? ` (${input.couponCode.toUpperCase()})` : ''}: -৳${computedDiscount.toLocaleString('en-BD')}`,
        ]
      : []),
    `*Grand Total: ৳${input.totalBdt.toLocaleString('en-BD')}*`,
    '',
    '*Payment Details*',
    `Method: ${paymentLabel}`,
    `Sender Number: ${input.senderNumber}`,
    `Transaction ID (TrxID): *${input.transactionId}*`,
    ...(input.couponCode && computedDiscount === 0
      ? [`Promo Code Entered: ${input.couponCode.toUpperCase()}`]
      : []),
    '----------------------------',
    'Please verify my payment and activate my subscription.',
  ];

  return lines.join('\n');
}

export function buildOrderWhatsappUrl(input: OrderWhatsappMessageInput): string {
  const storeDigits = resolveStoreWhatsappNumber(input.siteWhatsappUrl);
  const text = formatOrderWhatsappMessage(input);
  return `https://wa.me/${storeDigits}?text=${encodeURIComponent(text)}`;
}
