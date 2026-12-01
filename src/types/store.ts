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
  badge?: string;
  features: string[];
  variants: PlanVariant[];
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
}

export interface CmsSnapshot {
  site_settings: SiteSettings;
  products: Product[];
  orders: Order[];
  reviews: Review[];
  faqs: FaqItem[];
}

export interface CelebrationPayload {
  id: number;
  productName: string;
  variantLabel: string;
  priceBDT: number;
  totalItems: number;
}
