export type BrandIconKey =
  | 'netflix'
  | 'crunchyroll'
  | 'prime'
  | 'chatgpt'
  | 'claude'
  | 'gemini'
  | 'spotify';

export type ProductCategory = 'Streaming' | 'AI & Productivity' | 'Music & Audio';

export type DeliveryType =
  | 'Shared Profile'
  | 'Private Account'
  | 'Personal Invite'
  | 'Family Slot';

export interface AccessTierCopy {
  description?: string;
  features?: string[];
  devices?: string;
  delivery_note?: string;
}

export interface PlanVariant {
  id: string;
  product_id: string;
  label: string;
  duration_months: number;
  price_bdt: number;
  original_price_bdt?: number;
  delivery_type: DeliveryType;
  badge?: string;
  is_default?: boolean;
}

export interface Product {
  id: string;
  slug: string;
  name: string;
  short_name: string;
  category: ProductCategory;
  tagline: string;
  description: string;
  starting_price_bdt: number;
  billing_cycle_label: string;
  brand_color: string;
  brand_gradient: string;
  glow_color: string;
  icon_key: BrandIconKey;
  icon_url?: string;
  thumbnail_url?: string;
  badge?: string;
  features: string[];
  variants: PlanVariant[];
  shared_copy?: AccessTierCopy;
  private_copy?: AccessTierCopy;
  sort_order?: number;
  is_featured: boolean;
  is_active?: boolean;
  stock_status: 'in_stock' | 'low_stock';
}

export interface CartItem {
  id: string;
  product_id: string;
  slug: string;
  product_name: string;
  variant_id: string;
  variant_label: string;
  price_bdt: number;
  quantity: number;
  brand_gradient: string;
  icon_key: BrandIconKey;
  icon_url?: string;
}

export type PaymentMethod = 'bkash' | 'nagad';

export type OrderStatus = 'pending' | 'delivered' | 'cancelled';

export interface Order {
  id: string;
  order_number: string;
  customer_name: string;
  customer_email: string;
  whatsapp_number: string;
  payment_method: PaymentMethod;
  transaction_id: string;
  sender_number: string;
  plan_summary: string;
  items: CartItem[];
  total_bdt: number;
  status: OrderStatus;
  admin_note?: string;
  n8n_webhook_dispatched?: boolean;
  created_at: string;
}

export interface Review {
  id: string;
  customer_name: string;
  initials: string;
  city: string;
  rating: 5 | 4;
  plan_tag: string;
  product_slug: string;
  comment: string;
  verified: boolean;
  avatar_gradient: string;
  created_at: string;
}

export interface FaqItem {
  id: string;
  question: string;
  answer: string;
  sort_order: number;
  is_active: boolean;
}

export interface Coupon {
  id: string;
  code: string;
  discount_type: 'percent' | 'fixed_bdt';
  discount_value: number;
  min_order_bdt: number;
  expires_at?: string;
  is_active: boolean;
  created_at: string;
}

export interface WhyChooseCardCopy {
  id: string;
  title: string;
  description: string;
  badge: string;
}

export interface HowItWorksStepCopy {
  step: string;
  title: string;
  description: string;
  badge: string;
}

export type StorefrontThemeBaseMode = 'light' | 'dark';

export type StorefrontThemeGlassIntensity = 'subtle' | 'balanced' | 'deep';

export interface StorefrontThemePreset {
  id: string;
  name: string;
  baseMode: StorefrontThemeBaseMode;
  primaryColor: string;
  secondaryColor: string;
  auroraColors: [string, string, string];
  glassIntensity: StorefrontThemeGlassIntensity;
  isBuiltin?: boolean;
}

export interface SiteSettings {
  id: string;
  hero_headline: string;
  hero_highlight: string;
  hero_subtitle: string;
  bkash_number: string;
  nagad_number: string;
  whatsapp_url: string;
  telegram_url: string;
  facebook_url: string;
  site_name?: string;
  site_tagline?: string;
  logo_url?: string;
  favicon_url?: string;
  default_theme?: 'system' | 'light' | 'dark';
  announcement_enabled?: boolean;
  announcement_text?: string;
  announcement_link?: string;
  show_floating_support?: boolean;
  hero_badge_delivery?: string;
  hero_badge_payments?: string;
  hero_cta_primary?: string;
  hero_cta_secondary?: string;
  why_choose_cards?: WhyChooseCardCopy[];
  how_it_works_steps?: HowItWorksStepCopy[];
  show_why_choose_us?: boolean;
  show_how_it_works?: boolean;
  show_reviews?: boolean;
  show_popular_strip?: boolean;
  show_faq?: boolean;
  footer_about?: string;
  footer_copyright?: string;
  activeThemeId?: string;
  customThemes?: StorefrontThemePreset[];
}

export interface CmsSnapshot {
  site_settings: SiteSettings;
  products: Product[];
  orders: Order[];
  reviews: Review[];
  faqs: FaqItem[];
  coupons?: Coupon[];
}

export interface CelebrationPayload {
  id: number;
  productName: string;
  variantLabel: string;
  priceBDT: number;
  totalItems: number;
}
