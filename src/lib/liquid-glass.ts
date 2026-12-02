import { formatBDT } from '../data/products';
import type { DeliveryType, PlanVariant, Product } from '../types/store';

export type GlassTier = 'sm' | 'md' | 'lg';

export interface RelativeMousePosition {
  x: number;
  y: number;
  xPercent: number;
  yPercent: number;
}

export function computeRelativeMouseCoords(
  clientX: number,
  clientY: number,
  rect: { left: number; top: number; width: number; height: number }
): RelativeMousePosition {
  const width = Math.max(1, rect.width);
  const height = Math.max(1, rect.height);
  const x = Math.round(Math.max(0, Math.min(width, clientX - rect.left)));
  const y = Math.round(Math.max(0, Math.min(height, clientY - rect.top)));
  return {
    x,
    y,
    xPercent: Math.round((x / width) * 100),
    yPercent: Math.round((y / height) * 100),
  };
}

export interface VariantSavingsSummary {
  amountSavedBdt: number;
  percentSaved: number;
  isMultiMonth: boolean;
  saveBadgeText: string | null;
}

export function computeVariantSavings(
  variant: Pick<
    PlanVariant,
    'price_bdt' | 'original_price_bdt' | 'duration_months' | 'badge'
  >
): VariantSavingsSummary {
  const isMultiMonth = variant.duration_months > 1;
  const original = variant.original_price_bdt ?? 0;
  const price = variant.price_bdt;

  if (original > price && price > 0) {
    const amountSavedBdt = original - price;
    const percentSaved = Math.round((amountSavedBdt / original) * 100);
    return {
      amountSavedBdt,
      percentSaved,
      isMultiMonth,
      saveBadgeText: percentSaved > 0 ? `Save ${percentSaved}%` : null,
    };
  }

  return {
    amountSavedBdt: 0,
    percentSaved: 0,
    isMultiMonth,
    saveBadgeText: variant.badge ?? null,
  };
}

export function formatDurationShortTag(durationMonths: number): string {
  if (durationMonths === 12) return '1Y';
  if (durationMonths > 12 && durationMonths % 12 === 0) {
    return `${durationMonths / 12}Y`;
  }
  return `${Math.max(1, durationMonths)}M`;
}

export interface PriceRollToken {
  id: string;
  char: string;
  isDigit: boolean;
}

export function splitBdtPriceTokens(amountBdt: number): PriceRollToken[] {
  const formatted = formatBDT(Math.max(0, Math.round(amountBdt)));
  const chars = Array.from(formatted);
  const totalLen = chars.length;

  return chars.map((char, index) => {
    // Anchor digit slot keys from the right (ones, tens, hundreds...) so digits roll smoothly in place
    const fromRight = totalLen - index;
    const isDigit = char >= '0' && char <= '9';
    return {
      id: char === '৳' ? 'currency-bdt' : `slot-${fromRight}`,
      char,
      isDigit,
    };
  });
}

export interface AccessComparisonSpec {
  deliveryType: DeliveryType;
  shortLabel: string;
  headline: string;
  devices: string;
  pinSecurity: string;
  accountMode: string;
  warranty: string;
  highlightTag: string;
}

const ACCESS_SPECS: Record<DeliveryType, AccessComparisonSpec> = {
  'Shared Profile': {
    deliveryType: 'Shared Profile',
    shortLabel: 'Shared Profile',
    headline: 'Dedicated 1-Screen PIN-Locked Slot',
    devices: '1 Active Device / Screen at a time',
    pinSecurity: 'Private 4-Digit Profile PIN Lock',
    accountMode: 'Managed Digital Home Family / Team Pool',
    warranty: 'Full-Term 15-Min Replacement Warranty',
    highlightTag: 'Best Budget Value',
  },
  'Private Account': {
    deliveryType: 'Private Account',
    shortLabel: 'Personal / Private',
    headline: 'Full Exclusive Account Ownership',
    devices: 'Up to 4–5 Devices Simultaneously',
    pinSecurity: 'Full Admin Control & Custom Password',
    accountMode: 'Dedicated Private Credentials or Personal Email',
    warranty: 'Priority Full-Term Replacement Guarantee',
    highlightTag: 'Maximum Privacy',
  },
  'Personal Invite': {
    deliveryType: 'Personal Invite',
    shortLabel: 'Personal Email',
    headline: 'Official Upgrade on Your Own Email',
    devices: 'All Your Personal Devices (Web, Mobile, TV)',
    pinSecurity: '100% Private to Your Google / Personal Login',
    accountMode: 'Direct Official Family / Workspace Invitation',
    warranty: 'Full-Term Zero-Downtime Protection',
    highlightTag: 'Your Own Email',
  },
  'Family Slot': {
    deliveryType: 'Family Slot',
    shortLabel: 'Personal Slot',
    headline: 'Official Family Plan Upgrade on Your Account',
    devices: 'Your Personal Phone, Desktop & Smart Speaker',
    pinSecurity: 'Private Playlists & Personal Login Kept Intact',
    accountMode: 'Official Family Invite Link to Your Email',
    warranty: 'Full-Term Replacement & Renewal Support',
    highlightTag: 'Keep Your Playlists',
  },
};

export function getAccessTypeComparison(
  deliveryType: DeliveryType
): AccessComparisonSpec {
  return ACCESS_SPECS[deliveryType] ?? ACCESS_SPECS['Shared Profile'];
}

export function getContrastingComparisonPair(
  availableTypes: DeliveryType[]
): [AccessComparisonSpec, AccessComparisonSpec] {
  const hasShared = availableTypes.includes('Shared Profile');
  const personalType =
    availableTypes.find((t) => t !== 'Shared Profile') ?? 'Private Account';

  if (hasShared) {
    return [ACCESS_SPECS['Shared Profile'], ACCESS_SPECS[personalType]];
  }
  const primary = ACCESS_SPECS[availableTypes[0] ?? 'Personal Invite'];
  return [ACCESS_SPECS['Shared Profile'], primary];
}

export function filterSpotlightProducts(
  products: Product[],
  rawQuery: string
): Product[] {
  const query = rawQuery.trim().toLowerCase();
  if (!query) {
    return products;
  }

  const scored = products
    .map((product) => {
      let score = 0;
      const name = product.name.toLowerCase();
      const shortName = product.short_name.toLowerCase();
      const category = product.category.toLowerCase();
      const tagline = product.tagline.toLowerCase();
      const badge = (product.badge ?? '').toLowerCase();

      if (shortName.startsWith(query) || name.startsWith(query)) score += 100;
      if (shortName.includes(query) || name.includes(query)) score += 60;
      if (category.includes(query)) score += 40;
      if (badge.includes(query)) score += 30;
      if (tagline.includes(query)) score += 25;
      if (
        product.features.some((f) => f.toLowerCase().includes(query)) ||
        product.variants.some(
          (v) =>
            v.label.toLowerCase().includes(query) ||
            v.delivery_type.toLowerCase().includes(query) ||
            String(v.price_bdt).includes(query)
        )
      ) {
        score += 15;
      }

      return { product, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.map((entry) => entry.product);
}
