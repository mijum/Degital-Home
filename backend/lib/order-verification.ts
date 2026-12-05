import { createHmac, randomBytes } from 'node:crypto';
import { getValidatedServerEnv } from './env';

export interface OrderFingerprintInput {
  orderId: string;
  referenceCode: string;
  totalBdt: number;
  paymentMethod: string;
  transactionId: string;
  whatsappNumber: string;
}

/**
 * Cryptographically unique database Order ID (64-bit random hex).
 */
export function generateUniqueOrderId(): string {
  return `ord_${randomBytes(8).toString('hex')}`;
}

/**
 * Cryptographically unique Invoice ID (e.g. "DH-261205-A9F4C21B").
 * Enforced UNIQUE in public.orders (order_number).
 */
export function generateUniqueInvoiceId(createdAtIso: string): string {
  const stamp = createdAtIso.slice(2, 10).replace(/-/g, '');
  const rand = randomBytes(4).toString('hex').toUpperCase();
  return `DH-${stamp}-${rand}`;
}

/**
 * Deterministic, tamper-proof HMAC-SHA256 anti-fraud verification seal
 * (e.g. "VRF-8F3A-C91D") signed with the server-only SESSION_SECRET.
 * Prevents fake/edited invoices or WhatsApp messages from passing verification.
 */
export function computeOrderVerificationSeal(
  input: OrderFingerprintInput
): string {
  const { sessionSecret } = getValidatedServerEnv();
  const canonical = [
    input.orderId.trim(),
    input.referenceCode.trim().toUpperCase(),
    String(Math.round(input.totalBdt)),
    input.paymentMethod.trim().toLowerCase(),
    input.transactionId.trim().toUpperCase(),
    input.whatsappNumber.replace(/\D/g, ''),
  ].join('|');

  const digest = createHmac('sha256', sessionSecret)
    .update(canonical)
    .digest('hex')
    .slice(0, 8)
    .toUpperCase();

  return `VRF-${digest.slice(0, 4)}-${digest.slice(4, 8)}`;
}
