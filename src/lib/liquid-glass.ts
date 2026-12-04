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
  control: string;
  pinSecurity: string;
  deliveryFormat: string;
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
    control: 'Managed by Digital Home (Do not change email/password)',
    pinSecurity: 'Private 4-Digit Profile PIN Lock',
    deliveryFormat: 'Shared Account Credentials + Assigned Profile Slot',
    accountMode: 'Managed Digital Home Family / Team Pool',
    warranty: 'Full-Term 15-Min Replacement Warranty',
    highlightTag: 'Best Budget Value',
  },
  'Private Account': {
    deliveryType: 'Private Account',
    shortLabel: 'Personal / Private',
    headline: 'Full Exclusive Account Ownership',
    devices: 'Up to 4–5 Devices Simultaneously',
    control: 'Full Email, Password & All Profiles Control',
    pinSecurity: '100% Private Ownership & Custom PINs',
    deliveryFormat: 'Exclusive Private Account or Personal Email Upgrade',
    accountMode: 'Dedicated Private Credentials or Personal Email',
    warranty: 'Priority Full-Term Replacement Guarantee',
    highlightTag: 'Maximum Privacy',
  },
  'Personal Invite': {
    deliveryType: 'Personal Invite',
    shortLabel: 'Personal Email',
    headline: 'Official Upgrade on Your Own Email',
    devices: 'All Your Personal Devices (Web, Mobile, TV)',
    control: '100% Own Google / Personal Account Control',
    pinSecurity: 'Private Chat History, Drive & Workspace Data',
    deliveryFormat: 'Official Workspace / Family Email Invite',
    accountMode: 'Direct Official Family / Workspace Invitation',
    warranty: 'Full-Term Zero-Downtime Protection',
    highlightTag: 'Your Own Email',
  },
  'Family Slot': {
    deliveryType: 'Family Slot',
    shortLabel: 'Personal Slot',
    headline: 'Official Family Plan Upgrade on Your Account',
    devices: 'Your Personal Phone, Desktop & Smart Speaker',
    control: '100% Own Personal Login Kept Intact',
    pinSecurity: 'Private Playlists, History & Recommendations',
    deliveryFormat: 'Official Family Invite Link to Your Email',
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

export interface ResolvedAccessTierDetails {
  deliveryType: DeliveryType;
  description: string;
  features: string[];
  devices: string;
  deliveryNote: string;
  spec: AccessComparisonSpec;
}

export function getAccessTierDetails(
  product: Product,
  deliveryType: DeliveryType
): ResolvedAccessTierDetails {
  const baseSpec = getAccessTypeComparison(deliveryType);
  const isShared = deliveryType === 'Shared Profile';
  const customCopy = isShared ? product.shared_copy : product.private_copy;
  const isAiOrPersonalEmail =
    product.category === 'AI & Productivity' ||
    deliveryType === 'Personal Invite' ||
    deliveryType === 'Family Slot';

  const fallbackDescription = isShared
    ? `Get a single dedicated, PIN-locked profile slot on our managed ${product.name} subscription. Built for 1 active device at a time—please do not change the account email or password. Protected by our full-period replacement warranty.`
    : isAiOrPersonalEmail
      ? `Enjoy a 100% private ${product.name} experience with direct activation or invitation to your own personal email (or exclusive private credentials). Keep all your chats, projects, and playlists completely private across multiple devices.`
      : `Own a 100% exclusive ${product.name} account with full private login credentials. Customize up to 4–5 profiles/screens where supported, change your password anytime, and enjoy multi-device access with full warranty coverage.`;

  const fallbackFeatures = isShared
    ? [
        '1 dedicated PIN-locked profile slot',
        '1 active device at a time (TV, Mobile, or Web)',
        'Do not change account email or password',
        'Full-period 15-min replacement warranty',
      ]
    : isAiOrPersonalEmail
      ? [
          'Activated on your own personal email or exclusive login',
          '100% private workspace, history & saved preferences',
          'Multi-device access across desktop, web & mobile apps',
          'Priority full-term replacement & support',
        ]
      : [
          '100% exclusive credentials & full password control',
          'Multi-device streaming (up to 4–5 screens where supported)',
          'Full control over all profiles & watch history',
          'Priority full-period replacement warranty',
        ];

  const fallbackDeliveryNote = isShared
    ? 'Credentials + your assigned profile slot & 4-digit PIN are sent to your WhatsApp & Email within 2–10 minutes.'
    : isAiOrPersonalEmail
      ? 'Official activation invite or private upgrade link is sent to your personal email & WhatsApp within 2–10 minutes.'
      : 'Full private account email & password credentials are delivered to your WhatsApp & Email within 2–10 minutes.';

  const devices = customCopy?.devices?.trim() || baseSpec.devices;
  return {
    deliveryType,
    description: customCopy?.description?.trim() || fallbackDescription,
    features:
      customCopy?.features && customCopy.features.length > 0
        ? customCopy.features
        : fallbackFeatures,
    devices,
    deliveryNote: customCopy?.delivery_note?.trim() || fallbackDeliveryNote,
    spec: {
      ...baseSpec,
      devices,
    },
  };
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
