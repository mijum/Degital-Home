'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  ImageDown,
  Loader2,
  MessageCircle,
  Printer,
  Share2,
  Sparkles,
} from 'lucide-react';
import type { CompletedOrderInvoice } from '@/components/layout/CartCheckoutForm';
import { formatBDT } from '@/data/products';
import {
  generateInvoicePngBlob,
  triggerBlobDownload,
} from '@/lib/invoice-image';
import { formatDhakaDateTime } from '@/lib/whatsapp';
import type { SiteSettings } from '@/types/store';

interface OrderInvoiceCardProps {
  invoice: CompletedOrderInvoice;
  siteSettings?: SiteSettings;
}

export function OrderInvoiceCard({
  invoice,
  siteSettings,
}: OrderInvoiceCardProps) {
  const storeName = siteSettings?.site_name?.trim() || 'Digital Home';
  const storeTagline =
    siteSettings?.site_tagline?.trim() ||
    'Instant Digital Subscriptions in Bangladesh';
  const formattedDate = formatDhakaDateTime(invoice.createdAt);
  const paymentLabel = invoice.paymentMethod === 'bkash' ? 'bKash' : 'Nagad';

  const [isDownloadingPng, setIsDownloadingPng] = useState(false);
  const [isSharingImage, setIsSharingImage] = useState(false);
  const [shareStatusMessage, setShareStatusMessage] = useState<string | null>(
    null
  );
  const cachedPngBlobRef = useRef<Blob | null>(null);

  const invoiceFilename = `DigitalHome-Invoice-${invoice.referenceCode}.png`;

  // Pre-generate high-DPI invoice PNG on mount so sharing/downloading is instant
  useEffect(() => {
    let active = true;
    generateInvoicePngBlob({ invoice, storeName, storeTagline })
      .then((blob) => {
        if (active) cachedPngBlobRef.current = blob;
      })
      .catch(() => {
        // Fallback to on-demand generation on click
      });
    return () => {
      active = false;
    };
  }, [invoice, storeName, storeTagline]);

  const getOrCreatePngBlob = async (): Promise<Blob> => {
    if (cachedPngBlobRef.current) return cachedPngBlobRef.current;
    const blob = await generateInvoicePngBlob({
      invoice,
      storeName,
      storeTagline,
    });
    cachedPngBlobRef.current = blob;
    return blob;
  };

  const handlePrintInvoice = () => {
    window.print();
  };

  const handleDownloadPng = async () => {
    if (isDownloadingPng) return;
    setIsDownloadingPng(true);
    setShareStatusMessage(null);
    try {
      const blob = await getOrCreatePngBlob();
      triggerBlobDownload(blob, invoiceFilename);
      setShareStatusMessage(
        `Saved ${invoiceFilename} to your device. You can also attach it in WhatsApp.`
      );
    } catch {
      setShareStatusMessage(
        'Could not generate PNG image in this browser. Use Save PDF / Print instead.'
      );
    } finally {
      setIsDownloadingPng(false);
    }
  };

  const handleShareInvoiceImage = async () => {
    if (isSharingImage) return;
    setIsSharingImage(true);
    setShareStatusMessage(null);
    try {
      const blob = await getOrCreatePngBlob();
      const pngFile = new File([blob], invoiceFilename, { type: 'image/png' });

      // Mobile / supported browsers: native share sheet with the actual PNG image attached
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.canShare === 'function' &&
        typeof navigator.share === 'function' &&
        navigator.canShare({ files: [pngFile] })
      ) {
        try {
          await navigator.share({
            files: [pngFile],
            title: `${storeName} Invoice #${invoice.referenceCode}`,
            text: `Invoice #${invoice.referenceCode} | Order ID: ${invoice.orderId}${
              invoice.verificationCode ? ` | Seal: ${invoice.verificationCode}` : ''
            }`,
          });
          setShareStatusMessage('Invoice image shared! Select WhatsApp to send it.');
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
          // Fall through to download + clipboard + WhatsApp open
        }
      }

      // Desktop: copy PNG image to clipboard, download PNG, and open WhatsApp chat
      let copiedToClipboard = false;
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function' &&
        typeof ClipboardItem !== 'undefined'
      ) {
        try {
          await navigator.clipboard.write([
            new ClipboardItem({ 'image/png': blob }),
          ]);
          copiedToClipboard = true;
        } catch {
          // Clipboard image write may be restricted in some browsers
        }
      }

      triggerBlobDownload(blob, invoiceFilename);
      window.open(invoice.whatsappUrl, '_blank', 'noopener,noreferrer');
      setShareStatusMessage(
        copiedToClipboard
          ? `Invoice PNG copied to clipboard & downloaded! Press Ctrl+V in WhatsApp to paste and send your invoice image.`
          : `Invoice PNG downloaded (${invoiceFilename}) & WhatsApp opened — attach the image in chat to send it.`
      );
    } catch {
      window.open(invoice.whatsappUrl, '_blank', 'noopener,noreferrer');
    } finally {
      setIsSharingImage(false);
    }
  };

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="order-invoice-card"
      className="invoice-printable space-y-6"
    >
      {/* Success Banner (hidden when printing) */}
      <div className="print-hidden flex flex-col items-start justify-between gap-3 rounded-2xl bg-emerald-500/12 px-4 py-3.5 ring-1 ring-emerald-500/30 sm:flex-row sm:items-center">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-500">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <p className="theme-text-primary text-sm font-extrabold">
              Order Saved &amp; Invoice Generated
            </p>
            <p className="theme-text-secondary mt-0.5 text-xs font-medium">
              To confirm your order, please WhatsApp this invoice for fast
              delivery. Tap <strong>Send Invoice Image to WhatsApp</strong>{' '}
              below, or download it as PNG / PDF.
            </p>
          </div>
        </div>
      </div>

      {/* Printable Invoice Header */}
      <div className="theme-divider flex flex-col justify-between gap-4 border-b pb-5 sm:flex-row sm:items-start">
        <div className="flex items-center gap-3">
          <div className="invoice-brand-badge flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-500 via-violet-500 to-fuchsia-500 text-white shadow-md">
            <Sparkles className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="theme-text-primary text-xl font-extrabold tracking-tight">
              {storeName}
            </h1>
            <p className="theme-text-muted text-xs font-medium">
              {storeTagline}
            </p>
          </div>
        </div>

        <div className="text-left sm:text-right">
          <span className="inline-flex items-center rounded-full bg-amber-500/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-amber-600 ring-1 ring-amber-500/30 dark:text-amber-400">
            Pending Verification
          </span>
          <p className="theme-text-primary mt-2 text-sm font-extrabold tabular-nums">
            Invoice #{invoice.referenceCode}
          </p>
          <p className="theme-text-secondary mt-0.5 font-mono text-[11px] font-bold">
            Order ID: {invoice.orderId}
          </p>
          {invoice.verificationCode && (
            <p className="mt-1 inline-flex items-center rounded-full bg-indigo-500/12 px-2.5 py-0.5 font-mono text-[11px] font-extrabold text-indigo-600 ring-1 ring-indigo-500/30 dark:text-indigo-300">
              Seal: {invoice.verificationCode}
            </p>
          )}
          <p className="theme-text-muted mt-1 text-xs font-medium">
            {formattedDate} (Asia/Dhaka)
          </p>
        </div>
      </div>

      {/* Customer & Payment Metadata Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="glass-inset invoice-box rounded-2xl p-4">
          <h2 className="theme-text-muted text-[11px] font-extrabold uppercase tracking-wider">
            Billed To
          </h2>
          <dl className="mt-2 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="theme-text-muted font-semibold">Customer</dt>
              <dd className="theme-text-primary text-right font-bold">
                {invoice.customerName}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="theme-text-muted font-semibold">WhatsApp</dt>
              <dd className="theme-text-primary text-right font-bold tabular-nums">
                {invoice.customerWhatsapp}
              </dd>
            </div>
            {invoice.customerEmail && (
              <div className="flex justify-between gap-2">
                <dt className="theme-text-muted font-semibold">Email</dt>
                <dd className="theme-text-primary truncate text-right font-semibold">
                  {invoice.customerEmail}
                </dd>
              </div>
            )}
          </dl>
        </div>

        <div className="glass-inset invoice-box rounded-2xl p-4">
          <h2 className="theme-text-muted text-[11px] font-extrabold uppercase tracking-wider">
            Payment Verification
          </h2>
          <dl className="mt-2 space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="theme-text-muted font-semibold">Method</dt>
              <dd className="theme-text-primary text-right font-bold">
                {paymentLabel}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="theme-text-muted font-semibold">Sender Number</dt>
              <dd className="theme-text-primary text-right font-bold tabular-nums">
                {invoice.senderNumber}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="theme-text-muted font-semibold">Transaction ID</dt>
              <dd className="theme-text-accent text-right font-extrabold">
                {invoice.transactionId}
              </dd>
            </div>
          </dl>
        </div>
      </div>

      {/* Itemized Table */}
      <div className="glass-inset invoice-box overflow-x-auto rounded-2xl">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr className="theme-divider border-b">
              <th
                scope="col"
                className="theme-text-muted px-4 py-3 text-[11px] font-extrabold uppercase tracking-wider"
              >
                Plan &amp; Duration
              </th>
              <th
                scope="col"
                className="theme-text-muted px-3 py-3 text-center text-[11px] font-extrabold uppercase tracking-wider"
              >
                Qty
              </th>
              <th
                scope="col"
                className="theme-text-muted px-3 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider"
              >
                Unit Price
              </th>
              <th
                scope="col"
                className="theme-text-muted px-4 py-3 text-right text-[11px] font-extrabold uppercase tracking-wider"
              >
                Amount
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-400/15">
            {invoice.items.map((item) => (
              <tr key={item.id}>
                <td className="px-4 py-3">
                  <p className="theme-text-primary font-bold">
                    {item.product_name}
                  </p>
                  <p className="theme-text-muted text-[11px] font-medium">
                    {item.variant_label}
                  </p>
                </td>
                <td className="theme-text-primary px-3 py-3 text-center font-bold tabular-nums">
                  {item.quantity}
                </td>
                <td className="theme-text-secondary px-3 py-3 text-right font-semibold tabular-nums">
                  {formatBDT(item.price_bdt)}
                </td>
                <td className="theme-text-primary px-4 py-3 text-right font-extrabold tabular-nums">
                  {formatBDT(item.price_bdt * item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot className="theme-divider border-t">
            <tr>
              <td
                colSpan={3}
                className="theme-text-secondary px-4 pt-3 pb-1 text-right font-semibold"
              >
                Subtotal
              </td>
              <td className="theme-text-primary px-4 pt-3 pb-1 text-right font-bold tabular-nums">
                {formatBDT(invoice.subtotalBdt)}
              </td>
            </tr>
            {invoice.discountBdt > 0 && (
              <tr>
                <td
                  colSpan={3}
                  className="px-4 py-1 text-right font-semibold text-emerald-600 dark:text-emerald-400"
                >
                  Promo Discount
                  {invoice.couponCode
                    ? ` (${invoice.couponCode.toUpperCase()})`
                    : ''}
                </td>
                <td className="px-4 py-1 text-right font-bold text-emerald-600 tabular-nums dark:text-emerald-400">
                  -{formatBDT(invoice.discountBdt)}
                </td>
              </tr>
            )}
            <tr>
              <td
                colSpan={3}
                className="theme-text-primary px-4 pt-2 pb-3 text-right text-sm font-extrabold"
              >
                Grand Total (BDT)
              </td>
              <td className="theme-text-accent px-4 pt-2 pb-3 text-right text-base font-extrabold tabular-nums">
                {formatBDT(invoice.totalBdt)}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>

      {/* Invoice Footnote */}
      <p className="theme-text-muted text-center text-[11px] font-medium">
        Thank you for choosing {storeName}. Verified server record:{' '}
        <span className="font-mono font-bold">{invoice.referenceCode}</span> ·{' '}
        <span className="font-mono font-bold">{invoice.orderId}</span>
        {invoice.verificationCode ? (
          <>
            {' '}
            ·{' '}
            <span className="font-mono font-bold">
              {invoice.verificationCode}
            </span>
          </>
        ) : null}
      </p>

      {/* Primary Actions (hidden when printing) */}
      <div className="print-hidden theme-divider space-y-3 border-t pt-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <button
            type="button"
            onClick={handleShareInvoiceImage}
            disabled={isSharingImage}
            className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 text-sm font-bold text-white shadow-lg shadow-emerald-600/25 transition-transform duration-200 ease-out hover:-translate-y-0.5 hover:bg-emerald-500 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isSharingImage ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Preparing Invoice Image...</span>
              </>
            ) : (
              <>
                <Share2 className="h-4 w-4" aria-hidden="true" />
                <span>Send Invoice Image to WhatsApp</span>
              </>
            )}
          </button>

          <a
            href={invoice.whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="glass-pill theme-text-primary inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-5 text-sm font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.98]"
          >
            <MessageCircle
              className="h-4 w-4 text-emerald-500"
              aria-hidden="true"
            />
            <span>Open WhatsApp Chat</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            onClick={handleDownloadPng}
            disabled={isDownloadingPng}
            className="glass-pill theme-text-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] disabled:opacity-70"
          >
            {isDownloadingPng ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Generating PNG...</span>
              </>
            ) : (
              <>
                <ImageDown className="h-4 w-4 text-indigo-500" aria-hidden="true" />
                <span>Download Invoice (PNG)</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handlePrintInvoice}
            className="glass-pill theme-text-primary inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 text-xs font-bold transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98]"
          >
            <Printer className="h-4 w-4 text-violet-500" aria-hidden="true" />
            <span>Save PDF / Print Invoice</span>
            <Download className="h-3.5 w-3.5 opacity-70" aria-hidden="true" />
          </button>
        </div>

        {shareStatusMessage && (
          <p
            role="status"
            className="rounded-2xl bg-indigo-500/10 px-3.5 py-2.5 text-center text-xs font-semibold text-indigo-600 ring-1 ring-indigo-500/25 dark:text-indigo-300"
          >
            {shareStatusMessage}
          </p>
        )}
      </div>

      <div className="print-hidden text-center">
        <Link
          href="/products"
          className="theme-text-secondary inline-flex items-center gap-1 text-xs font-bold hover:underline"
        >
          Browse More Subscriptions
        </Link>
      </div>
    </div>
  );
}
