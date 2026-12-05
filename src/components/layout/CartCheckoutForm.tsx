'use client';

import React, { useId, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  Copy,
  Loader2,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { formatBDT } from '@/data/products';
import { buildOrderWhatsappUrl } from '@/lib/whatsapp';
import type { CartItem, PaymentMethod, SiteSettings } from '@/types/store';

const PHONE_REGEX = /^\+?[0-9][0-9\s-]{6,22}$/;
const TRX_REGEX = /^[A-Za-z0-9_-]{6,40}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export interface CompletedOrderInvoice {
  orderId: string;
  referenceCode: string;
  verificationCode: string;
  createdAt: string;
  customerName: string;
  customerWhatsapp: string;
  customerEmail?: string;
  items: CartItem[];
  subtotalBdt: number;
  discountBdt: number;
  totalBdt: number;
  couponCode?: string;
  paymentMethod: PaymentMethod;
  senderNumber: string;
  transactionId: string;
  whatsappUrl: string;
  popupBlocked?: boolean;
}

interface CartCheckoutFormProps {
  items: CartItem[];
  totalBDT: number;
  siteSettings?: SiteSettings;
  onOrderSuccess: (invoice: CompletedOrderInvoice) => void;
}

interface FieldErrors {
  customerName?: string;
  whatsappNumber?: string;
  senderNumber?: string;
  transactionId?: string;
  customerEmail?: string;
}

export function CartCheckoutForm({
  items,
  totalBDT,
  siteSettings,
  onOrderSuccess,
}: CartCheckoutFormProps) {
  const formId = useId();
  const nameRef = useRef<HTMLInputElement>(null);
  const whatsappRef = useRef<HTMLInputElement>(null);
  const senderRef = useRef<HTMLInputElement>(null);
  const trxRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const [customerName, setCustomerName] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('bkash');
  const [senderNumber, setSenderNumber] = useState('');
  const [transactionId, setTransactionId] = useState('');
  const [couponCode, setCouponCode] = useState('');

  const [errors, setErrors] = useState<FieldErrors>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [copiedNumber, setCopiedNumber] = useState(false);

  const activePayNumber =
    paymentMethod === 'bkash'
      ? siteSettings?.bkash_number || '01700-000000'
      : siteSettings?.nagad_number || '01800-000000';

  const handleCopyPayNumber = async () => {
    try {
      await navigator.clipboard.writeText(activePayNumber.replace(/[^0-9+]/g, ''));
      setCopiedNumber(true);
      window.setTimeout(() => setCopiedNumber(false), 1800);
    } catch {
      // Clipboard blocked in non-HTTPS contexts
    }
  };

  const validateFields = (): FieldErrors => {
    const next: FieldErrors = {};
    const trimmedName = customerName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 80) {
      next.customerName = 'Enter your full name (2–80 characters).';
    }
    if (!PHONE_REGEX.test(whatsappNumber.trim())) {
      next.whatsappNumber = 'Enter a valid WhatsApp number (e.g. 017XXXXXXXX).';
    }
    const trimmedSender = senderNumber.trim();
    if (!PHONE_REGEX.test(trimmedSender)) {
      next.senderNumber =
        'Enter a valid bKash/Nagad sender number (e.g. 017XXXXXXXX).';
    }
    if (!TRX_REGEX.test(transactionId.trim())) {
      next.transactionId =
        'Enter a valid Transaction ID (6–40 letters or numbers).';
    }
    if (!EMAIL_REGEX.test(customerEmail.trim())) {
      next.customerEmail = 'Enter a valid email address.';
    }
    return next;
  };

  const handleBlurField = (field: keyof FieldErrors) => {
    const all = validateFields();
    setErrors((prev) => ({
      ...prev,
      [field]: all[field],
    }));
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setServerError(null);
    const nextErrors = validateFields();
    setErrors(nextErrors);

    if (Object.keys(nextErrors).length > 0) {
      if (nextErrors.customerName) nameRef.current?.focus();
      else if (nextErrors.whatsappNumber) whatsappRef.current?.focus();
      else if (nextErrors.transactionId) trxRef.current?.focus();
      else if (nextErrors.senderNumber) senderRef.current?.focus();
      else if (nextErrors.customerEmail) emailRef.current?.focus();
      return;
    }

    setIsSubmitting(true);
    const trimmedName = customerName.trim();
    const trimmedWhatsapp = whatsappNumber.trim();
    const trimmedEmail = customerEmail.trim();
    const trimmedTrx = transactionId.trim();
    const trimmedCoupon = couponCode.trim();
    const effectiveSender = senderNumber.trim() || trimmedWhatsapp;
    const itemSnapshot = items.map((item) => ({ ...item }));
    const subtotalBdt = itemSnapshot.reduce(
      (sum, item) => sum + item.price_bdt * item.quantity,
      0
    );

    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customer_name: trimmedName,
          customer_email: trimmedEmail,
          whatsapp_number: trimmedWhatsapp,
          payment_method: paymentMethod,
          sender_number: effectiveSender,
          transaction_id: trimmedTrx,
          coupon_code: trimmedCoupon || undefined,
          items: itemSnapshot.map((item) => ({
            product_id: item.product_id,
            variant_id: item.variant_id,
            quantity: item.quantity,
          })),
        }),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        orderId?: string;
        referenceCode?: string;
        verificationCode?: string;
        totalBdt?: number;
        createdAt?: string;
        error?: string;
      } | null;

      if (!res.ok || !payload?.ok || !payload.referenceCode || !payload.orderId) {
        setServerError(
          payload?.error || 'Could not place your order. Please try again.'
        );
        setIsSubmitting(false);
        return;
      }

      const finalTotal =
        typeof payload.totalBdt === 'number' ? payload.totalBdt : subtotalBdt;
      const discountBdt = Math.max(0, subtotalBdt - finalTotal);
      const createdAt = payload.createdAt || new Date().toISOString();
      const verificationCode = payload.verificationCode || '';

      const whatsappUrl = buildOrderWhatsappUrl({
        storeName: siteSettings?.site_name,
        orderId: payload.orderId,
        referenceCode: payload.referenceCode,
        verificationCode: verificationCode || undefined,
        createdAt,
        customerName: trimmedName,
        customerWhatsapp: trimmedWhatsapp,
        customerEmail: trimmedEmail || undefined,
        paymentMethod,
        senderNumber: effectiveSender,
        transactionId: trimmedTrx,
        couponCode: trimmedCoupon || undefined,
        items: itemSnapshot,
        subtotalBdt,
        discountBdt,
        totalBdt: finalTotal,
        siteWhatsappUrl: siteSettings?.whatsapp_url,
      });

      let popupBlocked = false;
      try {
        const opened = window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
        if (!opened) popupBlocked = true;
      } catch {
        popupBlocked = true;
      }

      onOrderSuccess({
        orderId: payload.orderId,
        referenceCode: payload.referenceCode,
        verificationCode,
        createdAt,
        customerName: trimmedName,
        customerWhatsapp: trimmedWhatsapp,
        customerEmail: trimmedEmail || undefined,
        items: itemSnapshot,
        subtotalBdt,
        discountBdt,
        totalBdt: finalTotal,
        couponCode: trimmedCoupon || undefined,
        paymentMethod,
        senderNumber: effectiveSender,
        transactionId: trimmedTrx,
        whatsappUrl,
        popupBlocked,
      });
    } catch {
      setServerError('Network error while saving your order. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      method="POST"
      noValidate
      aria-labelledby={`${formId}-heading`}
      className="space-y-6"
    >
      {/* Header */}
      <div className="theme-divider flex flex-wrap items-center justify-between gap-3 border-b pb-4">
        <div>
          <span className="theme-text-accent text-xs font-bold uppercase tracking-widest">
            Secure Manual Payment
          </span>
          <h1
            id={`${formId}-heading`}
            className="theme-text-primary mt-0.5 text-2xl font-extrabold tracking-tight"
          >
            Complete Your Order
          </h1>
          <p className="theme-text-muted mt-1 text-xs font-medium">
            Send payment via bKash or Nagad, enter your TrxID, and get your
            official invoice &amp; instant WhatsApp confirmation.
          </p>
        </div>
        <Link
          href="/products"
          className="glass-pill theme-text-secondary inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition-transform duration-150 active:scale-95"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Continue Shopping</span>
        </Link>
      </div>

      {/* Order Summary */}
      <section aria-label="Order summary" className="glass-inset rounded-2xl p-4">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="theme-text-primary text-xs font-extrabold uppercase tracking-wider">
            Order Summary ({items.reduce((sum, i) => sum + i.quantity, 0)}{' '}
            item{items.reduce((sum, i) => sum + i.quantity, 0) === 1 ? '' : 's'})
          </h2>
          <span className="theme-text-accent text-base font-extrabold tabular-nums">
            {formatBDT(totalBDT)}
          </span>
        </div>
        <ul className="divide-y divide-slate-400/15">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <p className="theme-text-primary truncate font-bold">
                  {item.product_name}
                </p>
                <p className="theme-text-muted truncate text-[11px] font-medium">
                  {item.variant_label} · Qty {item.quantity} ×{' '}
                  {formatBDT(item.price_bdt)}
                </p>
              </div>
              <span className="theme-text-primary shrink-0 font-bold tabular-nums">
                {formatBDT(item.price_bdt * item.quantity)}
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* Payment Method Radio Group */}
      <fieldset className="space-y-3">
        <legend className="theme-text-primary text-xs font-extrabold uppercase tracking-wider">
          1. Choose Payment Method <span aria-hidden="true">*</span>
        </legend>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {(
            [
              {
                value: 'bkash',
                label: 'bKash Send Money',
                accent: 'ring-pink-500/40 bg-pink-500/10',
              },
              {
                value: 'nagad',
                label: 'Nagad Send Money',
                accent: 'ring-orange-500/40 bg-orange-500/10',
              },
            ] as const
          ).map((option) => {
            const checked = paymentMethod === option.value;
            const radioId = `${formId}-pay-${option.value}`;
            return (
              <label
                key={option.value}
                htmlFor={radioId}
                className={`flex min-h-12 cursor-pointer items-center justify-center gap-2.5 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
                  checked
                    ? `${option.accent} theme-text-primary ring-2`
                    : 'glass-inset theme-text-secondary'
                }`}
              >
                <input
                  id={radioId}
                  type="radio"
                  name="payment_method"
                  value={option.value}
                  checked={checked}
                  onChange={() => setPaymentMethod(option.value)}
                  className="h-4 w-4 accent-indigo-600"
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>

        <div className="glass-inset flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
          <div className="min-w-0">
            <p className="theme-text-muted text-xs font-semibold">
              Send{' '}
              <strong className="theme-text-primary">
                {formatBDT(totalBDT)}
              </strong>{' '}
              to ({paymentMethod === 'bkash' ? 'bKash' : 'Nagad'} Personal)
            </p>
            <p className="theme-text-primary mt-0.5 text-base font-extrabold tracking-wide tabular-nums">
              {activePayNumber}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyPayNumber}
            className="glass-pill theme-text-primary inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-xs font-bold transition active:scale-95"
          >
            {copiedNumber ? (
              <>
                <Check
                  className="h-3.5 w-3.5 text-emerald-500"
                  aria-hidden="true"
                />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Copy Number</span>
              </>
            )}
          </button>
        </div>
      </fieldset>

      {/* Customer & Verification Details */}
      <div className="space-y-4">
        <p className="theme-text-primary text-xs font-extrabold uppercase tracking-wider">
          2. Your Delivery &amp; Payment Details
        </p>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${formId}-name`}
              className="theme-text-primary mb-1.5 block text-xs font-bold"
            >
              Your Full Name <span aria-hidden="true">*</span>
            </label>
            <input
              ref={nameRef}
              id={`${formId}-name`}
              name="customer_name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              autoComplete="name"
              enterKeyHint="next"
              value={customerName}
              onChange={(e) => {
                setCustomerName(e.target.value);
                if (errors.customerName) {
                  setErrors((prev) => ({ ...prev, customerName: undefined }));
                }
              }}
              onBlur={() => handleBlurField('customerName')}
              aria-invalid={Boolean(errors.customerName)}
              aria-describedby={
                errors.customerName ? `${formId}-name-err` : undefined
              }
              placeholder="e.g. Tanvir Ahmed"
              className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
            />
            {errors.customerName && (
              <p
                id={`${formId}-name-err`}
                role="alert"
                className="mt-1 text-xs font-semibold text-rose-500"
              >
                {errors.customerName}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`${formId}-whatsapp`}
              className="theme-text-primary mb-1.5 block text-xs font-bold"
            >
              Your WhatsApp Number <span aria-hidden="true">*</span>
            </label>
            <input
              ref={whatsappRef}
              id={`${formId}-whatsapp`}
              name="whatsapp_number"
              type="tel"
              inputMode="tel"
              required
              autoComplete="tel"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              value={whatsappNumber}
              onChange={(e) => {
                setWhatsappNumber(e.target.value);
                if (errors.whatsappNumber) {
                  setErrors((prev) => ({ ...prev, whatsappNumber: undefined }));
                }
              }}
              onBlur={() => handleBlurField('whatsappNumber')}
              aria-invalid={Boolean(errors.whatsappNumber)}
              aria-describedby={`${formId}-whatsapp-help${
                errors.whatsappNumber ? ` ${formId}-whatsapp-err` : ''
              }`}
              placeholder="01XXXXXXXXX"
              className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
            />
            <p
              id={`${formId}-whatsapp-help`}
              className="theme-text-muted mt-1 text-[11px]"
            >
              Subscription credentials will be delivered to this WhatsApp.
            </p>
            {errors.whatsappNumber && (
              <p
                id={`${formId}-whatsapp-err`}
                role="alert"
                className="mt-1 text-xs font-semibold text-rose-500"
              >
                {errors.whatsappNumber}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${formId}-trx`}
              className="theme-text-primary mb-1.5 block text-xs font-bold"
            >
              {paymentMethod === 'bkash' ? 'bKash' : 'Nagad'} Transaction ID
              (TrxID) <span aria-hidden="true">*</span>
            </label>
            <input
              ref={trxRef}
              id={`${formId}-trx`}
              name="transaction_id"
              type="text"
              required
              minLength={6}
              maxLength={40}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              value={transactionId}
              onChange={(e) => {
                setTransactionId(e.target.value);
                if (errors.transactionId) {
                  setErrors((prev) => ({ ...prev, transactionId: undefined }));
                }
              }}
              onBlur={() => handleBlurField('transactionId')}
              aria-invalid={Boolean(errors.transactionId)}
              aria-describedby={
                errors.transactionId ? `${formId}-trx-err` : undefined
              }
              placeholder="e.g. BJK84X92PL"
              className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
            />
            {errors.transactionId && (
              <p
                id={`${formId}-trx-err`}
                role="alert"
                className="mt-1 text-xs font-semibold text-rose-500"
              >
                {errors.transactionId}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor={`${formId}-sender`}
              className="theme-text-primary mb-1.5 block text-xs font-bold"
            >
              Sender Number <span aria-hidden="true">*</span>
            </label>
            <input
              ref={senderRef}
              id={`${formId}-sender`}
              name="sender_number"
              type="tel"
              inputMode="tel"
              required
              autoComplete="tel"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              value={senderNumber}
              onChange={(e) => {
                setSenderNumber(e.target.value);
                if (errors.senderNumber) {
                  setErrors((prev) => ({ ...prev, senderNumber: undefined }));
                }
              }}
              onBlur={() => handleBlurField('senderNumber')}
              aria-invalid={Boolean(errors.senderNumber)}
              aria-describedby={
                errors.senderNumber ? `${formId}-sender-err` : undefined
              }
              placeholder="e.g. 017XXXXXXXX"
              className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
            />
            {errors.senderNumber && (
              <p
                id={`${formId}-sender-err`}
                role="alert"
                className="mt-1 text-xs font-semibold text-rose-500"
              >
                {errors.senderNumber}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor={`${formId}-coupon`}
              className="theme-text-primary mb-1.5 block text-xs font-bold"
            >
              Promo Code (optional)
            </label>
            <input
              id={`${formId}-coupon`}
              name="coupon_code"
              type="text"
              maxLength={32}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="next"
              value={couponCode}
              onChange={(e) => setCouponCode(e.target.value)}
              placeholder="e.g. WELCOME10"
              className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
            />
          </div>

          <div>
            <label
              htmlFor={`${formId}-email`}
              className="theme-text-primary mb-1.5 block text-xs font-bold"
            >
              Email Address <span aria-hidden="true">*</span>
            </label>
            <input
              ref={emailRef}
              id={`${formId}-email`}
              name="customer_email"
              type="email"
              required
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              enterKeyHint="done"
              value={customerEmail}
              onChange={(e) => {
                setCustomerEmail(e.target.value);
                if (errors.customerEmail) {
                  setErrors((prev) => ({ ...prev, customerEmail: undefined }));
                }
              }}
              onBlur={() => handleBlurField('customerEmail')}
              aria-invalid={Boolean(errors.customerEmail)}
              aria-describedby={
                errors.customerEmail ? `${formId}-email-err` : undefined
              }
              placeholder="you@example.com"
              className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
            />
            {errors.customerEmail && (
              <p
                id={`${formId}-email-err`}
                role="alert"
                className="mt-1 text-xs font-semibold text-rose-500"
              >
                {errors.customerEmail}
              </p>
            )}
          </div>
        </div>
      </div>

      {serverError && (
        <div
          role="alert"
          className="rounded-2xl bg-rose-500/15 px-4 py-3 text-xs font-semibold text-rose-500 ring-1 ring-rose-500/30"
        >
          {serverError}
        </div>
      )}

      {/* Submit Footer */}
      <div className="theme-divider border-t pt-4">
        <button
          type="submit"
          disabled={isSubmitting}
          className="brand-cta flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-white shadow-lg ring-1 ring-white/20 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Saving Order &amp; Generating Invoice...</span>
            </>
          ) : (
            <>
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
              <span>Confirm Order · {formatBDT(totalBDT)}</span>
            </>
          )}
        </button>
        <p className="theme-text-muted mt-2.5 flex items-center justify-center gap-1.5 text-xs font-medium">
          <ShieldCheck
            className="h-4 w-4 text-emerald-500"
            aria-hidden="true"
          />
          <span>
            Order saves to Supabase, generates your invoice &amp; opens WhatsApp
          </span>
        </p>
      </div>
    </form>
  );
}
