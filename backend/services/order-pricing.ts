import 'server-only';
import { isPlainObject } from '@backend/lib/validation';
import type { CartItem, Product } from '@/types/store';

/**
 * Server-side order pricing. Prices come only from the CMS catalog: any price, total or
 * discount the client sends is ignored.
 */

export type VerifiedOrderItems =
  | { ok: true; items: CartItem[]; subtotalBdt: number }
  | { ok: false; error: string };

/**
 * Matches each submitted item to an active product and one of its variants, and totals the
 * catalog prices. Quantities must be whole numbers from 1 to 10.
 */
export function verifyOrderItems(
  rawItems: readonly unknown[],
  catalogProducts: readonly Product[]
): VerifiedOrderItems {
  const activeProducts = new Map(
    catalogProducts.filter((p) => p.is_active !== false).map((p) => [p.id, p])
  );

  const items: CartItem[] = [];
  let subtotalBdt = 0;

  for (const rawItem of rawItems) {
    if (!isPlainObject(rawItem)) {
      return { ok: false, error: 'Invalid cart item.' };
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
      return {
        ok: false,
        error:
          'Each order item requires valid productId, variantId, and quantity (1–10).',
      };
    }

    const matchedProduct = activeProducts.get(prodId);
    const matchedVariant = matchedProduct?.variants.find((v) => v.id === varId);
    if (!matchedProduct || !matchedVariant) {
      return {
        ok: false,
        error: 'One or more requested subscription variants do not exist.',
      };
    }

    subtotalBdt += matchedVariant.price_bdt * qty;
    items.push({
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

  return { ok: true, items, subtotalBdt };
}

/** "Netflix Premium 4K · 1 Month (x1), …", capped at 240 characters. */
export function buildPlanSummary(items: readonly CartItem[]): string {
  return items
    .map((i) => `${i.product_name} · ${i.variant_label} (x${i.quantity})`)
    .join(', ')
    .slice(0, 240);
}

/** At least ৳1, so a coupon can never make an order free. */
export function applyVerifiedDiscount(subtotalBdt: number, discountBdt: number): number {
  return Math.max(1, subtotalBdt - discountBdt);
}
