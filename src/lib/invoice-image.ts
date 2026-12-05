'use client';

import type { CompletedOrderInvoice } from '@/components/layout/CartCheckoutForm';
import { formatDhakaDateTime } from '@/lib/whatsapp';

function formatBdtPlain(amount: number): string {
  return `BDT ${Math.round(amount).toLocaleString('en-BD')}`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let out = text;
  while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
    out = out.slice(0, -1);
  }
  return `${out}…`;
}

export interface InvoiceImageOptions {
  invoice: CompletedOrderInvoice;
  storeName?: string;
  storeTagline?: string;
}

/**
 * Renders a crisp, high-DPI (2x) official Digital Home Order Invoice PNG
 * directly in the browser (zero external dependencies).
 */
export async function generateInvoicePngBlob({
  invoice,
  storeName = 'Digital Home',
  storeTagline = 'Instant Digital Subscriptions in Bangladesh',
}: InvoiceImageOptions): Promise<Blob> {
  const width = 900;
  const rowHeight = 56;
  const itemsHeight = Math.max(1, invoice.items.length) * rowHeight;
  const hasDiscount = invoice.discountBdt > 0;
  const totalsHeight = hasDiscount ? 116 : 86;
  const height = 500 + itemsHeight + totalsHeight;
  const scale = 2;

  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable.');
  }

  ctx.scale(scale, scale);

  // Page background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Outer card
  const pad = 32;
  const cardX = pad;
  const cardY = pad;
  const cardW = width - pad * 2;
  const cardH = height - pad * 2;

  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  // Top gradient accent bar
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, 10, 20);
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY);
  grad.addColorStop(0, '#4f46e5');
  grad.addColorStop(0.5, '#7c3aed');
  grad.addColorStop(1, '#ec4899');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();

  const innerX = cardX + 36;
  const innerRight = cardX + cardW - 36;
  const innerW = innerRight - innerX;
  let y = cardY + 48;

  // Store Header (Left)
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 28px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(storeName, innerX, y);

  ctx.fillStyle = '#64748b';
  ctx.font = '500 13px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(storeTagline, innerX, y + 22);

  // Status Pill & Invoice IDs (Right)
  const statusText = 'PENDING VERIFICATION';
  ctx.font = '800 11px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  const statusW = ctx.measureText(statusText).width + 24;
  drawRoundedRect(ctx, innerRight - statusW, y - 22, statusW, 24, 12);
  ctx.fillStyle = '#fef3c7';
  ctx.fill();
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = '#b45309';
  ctx.textAlign = 'center';
  ctx.fillText(statusText, innerRight - statusW / 2, y - 6);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 16px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(`Invoice #${invoice.referenceCode}`, innerRight, y + 24);

  ctx.fillStyle = '#475569';
  ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.fillText(`Order ID: ${invoice.orderId}`, innerRight, y + 44);

  if (invoice.verificationCode) {
    const sealLabel = `SEAL: ${invoice.verificationCode}`;
    ctx.font = '800 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
    const sealW = ctx.measureText(sealLabel).width + 22;
    drawRoundedRect(ctx, innerRight - sealW, y + 53, sealW, 24, 12);
    ctx.fillStyle = '#eef2ff';
    ctx.fill();
    ctx.strokeStyle = '#818cf8';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#4338ca';
    ctx.textAlign = 'center';
    ctx.fillText(sealLabel, innerRight - sealW / 2, y + 69);
  }

  ctx.textAlign = 'left';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 12px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(
    `Issued: ${formatDhakaDateTime(invoice.createdAt)} (Asia/Dhaka)`,
    innerX,
    y + 62
  );

  // Divider
  y += 94;
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, y);
  ctx.lineTo(innerRight, y);
  ctx.stroke();

  // Metadata 2-Column Boxes
  y += 22;
  const boxGap = 18;
  const boxW = (innerW - boxGap) / 2;
  const boxH = 112;

  // Left Box: Billed To
  drawRoundedRect(ctx, innerX, y, boxW, boxH, 14);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '800 11px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('BILLED TO', innerX + 18, y + 24);

  const drawKv = (
    boxX: number,
    rowY: number,
    label: string,
    value: string,
    valueColor = '#0f172a',
    mono = false
  ) => {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#64748b';
    ctx.font = '600 12px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(label, boxX + 18, rowY);

    ctx.textAlign = 'right';
    ctx.fillStyle = valueColor;
    ctx.font = mono
      ? '800 12px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
      : '700 12px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, value, boxW - 140), boxX + boxW - 18, rowY);
  };

  drawKv(innerX, y + 50, 'Customer', invoice.customerName);
  drawKv(innerX, y + 73, 'WhatsApp', invoice.customerWhatsapp, '#0f172a', true);
  drawKv(
    innerX,
    y + 96,
    'Email',
    invoice.customerEmail || '—',
    '#475569'
  );

  // Right Box: Payment Verification
  const rightBoxX = innerX + boxW + boxGap;
  drawRoundedRect(ctx, rightBoxX, y, boxW, boxH, 14);
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.font = '800 11px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PAYMENT VERIFICATION', rightBoxX + 18, y + 24);

  const paymentLabel = invoice.paymentMethod === 'bkash' ? 'bKash' : 'Nagad';
  drawKv(rightBoxX, y + 50, 'Method', `${paymentLabel} Send Money`);
  drawKv(rightBoxX, y + 73, 'Sender', invoice.senderNumber, '#0f172a', true);
  drawKv(
    rightBoxX,
    y + 96,
    'TrxID',
    invoice.transactionId,
    '#4338ca',
    true
  );

  // Itemized Table
  y += boxH + 24;
  const tableHeaderH = 40;
  const tableTotalH = tableHeaderH + itemsHeight + totalsHeight;

  drawRoundedRect(ctx, innerX, y, innerW, tableTotalH, 14);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  // Table header band
  ctx.save();
  drawRoundedRect(ctx, innerX, y, innerW, tableHeaderH, 14);
  ctx.fillStyle = '#f1f5f9';
  ctx.fill();
  ctx.restore();

  const colPlanX = innerX + 18;
  const colQtyX = innerX + innerW - 260;
  const colUnitX = innerX + innerW - 140;
  const colAmountX = innerRight - 18;

  ctx.fillStyle = '#475569';
  ctx.font = '800 11px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('PLAN & DURATION', colPlanX, y + 24);
  ctx.textAlign = 'center';
  ctx.fillText('QTY', colQtyX, y + 24);
  ctx.textAlign = 'right';
  ctx.fillText('UNIT PRICE', colUnitX, y + 24);
  ctx.fillText('AMOUNT', colAmountX, y + 24);

  // Item rows
  let rowY = y + tableHeaderH;
  for (let i = 0; i < invoice.items.length; i++) {
    const item = invoice.items[i];
    if (i > 0) {
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX + 14, rowY);
      ctx.lineTo(innerRight - 14, rowY);
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 14px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, item.product_name, 360), colPlanX, rowY + 24);

    ctx.fillStyle = '#64748b';
    ctx.font = '500 12px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, item.variant_label, 360), colPlanX, rowY + 42);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = '700 13px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(String(item.quantity), colQtyX, rowY + 32);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#475569';
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(formatBdtPlain(item.price_bdt), colUnitX, rowY + 32);

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 13px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      formatBdtPlain(item.price_bdt * item.quantity),
      colAmountX,
      rowY + 32
    );

    rowY += rowHeight;
  }

  // Totals separator
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX + 14, rowY);
  ctx.lineTo(innerRight - 14, rowY);
  ctx.stroke();

  let totY = rowY + 28;
  ctx.textAlign = 'right';
  ctx.fillStyle = '#475569';
  ctx.font = '600 13px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText('Subtotal', colUnitX, totY);
  ctx.fillStyle = '#0f172a';
  ctx.font = '700 13px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(formatBdtPlain(invoice.subtotalBdt), colAmountX, totY);

  if (hasDiscount) {
    totY += 26;
    ctx.fillStyle = '#059669';
    ctx.font = '600 13px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(
      `Promo Discount${invoice.couponCode ? ` (${invoice.couponCode.toUpperCase()})` : ''}`,
      colUnitX,
      totY
    );
    ctx.font = '700 13px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
    ctx.fillText(`-${formatBdtPlain(invoice.discountBdt)}`, colAmountX, totY);
  }

  totY += 34;
  ctx.fillStyle = '#0f172a';
  ctx.font = '800 16px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText('Grand Total', colUnitX, totY);
  ctx.fillStyle = '#4338ca';
  ctx.font = '800 18px "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  ctx.fillText(formatBdtPlain(invoice.totalBdt), colAmountX, totY);

  // Anti-fraud verification footer
  const footerY = cardY + cardH - 26;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  const sealSegment = invoice.verificationCode
    ? `  |  ${invoice.verificationCode}`
    : '';
  ctx.fillText(
    `Verified ${storeName} Record  •  ${invoice.referenceCode}  |  ${invoice.orderId}${sealSegment}`,
    width / 2,
    footerY
  );

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode invoice PNG image.'));
    }, 'image/png');
  });
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}
