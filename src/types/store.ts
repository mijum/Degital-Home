export type {
  BrandIconKey,
  ProductCategory,
  DeliveryType,
  AccessTierCopy,
  PlanVariant,
  Product,
} from '@backend/lib/schemas/product';

export type {
  CartItem,
  PaymentMethod,
  OrderStatus,
  Order,
} from '@backend/lib/schemas/order';

export type {
  Review,
  FaqItem,
  CmsSnapshot,
} from '@backend/lib/schemas/cms';

export type { Coupon } from '@backend/lib/schemas/coupon';

export type {
  StorefrontThemeBaseMode,
  StorefrontThemeGlassIntensity,
  StorefrontThemePreset,
} from '@backend/lib/schemas/theme';

export type {
  WhyChooseCardCopy,
  HowItWorksStepCopy,
  SiteSettings,
} from '@backend/lib/schemas/settings';

export type {
  BundleRunwaySettings,
  BundleSetup,
} from '@backend/lib/schemas/runway';

export interface CelebrationPayload {
  id: number;
  productName: string;
  variantLabel: string;
  priceBDT: number;
  totalItems: number;
}
