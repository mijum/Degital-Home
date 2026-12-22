import type {
  Coupon,
  FaqItem,
  Product,
  SiteSettings,
} from '@/types/store';
import { DEFAULT_BUNDLE_RUNWAY } from '@/data/bundle-runway';

export const PRODUCTS: Product[] = [
  {
    id: 'prod_netflix',
    slug: 'netflix-premium',
    name: 'Netflix Premium 4K',
    short_name: 'Netflix',
    category: 'Streaming',
    tagline: 'Ultra HD 4K Dolby Vision with private PIN-locked profile.',
    description:
      'Stream movies, series, and anime in crystal-clear 4K UHD + HDR with your own PIN-protected profile. Instant credentials delivered to WhatsApp & Email.',
    starting_price_bdt: 350,
    billing_cycle_label: '/mo',
    brand_color: '#E50914',
    brand_gradient: 'from-rose-500 via-red-600 to-rose-700',
    glow_color: 'rgba(229, 9, 20, 0.32)',
    icon_key: 'netflix',
    thumbnail_url: '/products/netflix-banner.png',
    badge: 'Best Seller',
    is_featured: true,
    stock_status: 'in_stock',
    features: [
      '4K Ultra HD + Spatial Audio',
      'PIN-locked personal profile',
      'Works on Smart TV, Mobile & Web',
      'Full replacement warranty',
    ],
    variants: [
      {
        id: 'var_netflix_1m',
        product_id: 'prod_netflix',
        label: '1 Month (1 Screen)',
        duration_months: 1,
        price_bdt: 350,
        original_price_bdt: 450,
        delivery_type: 'Shared Profile',
        badge: 'Most Popular',
        is_default: true,
      },
      {
        id: 'var_netflix_3m',
        product_id: 'prod_netflix',
        label: '3 Months (1 Screen)',
        duration_months: 3,
        price_bdt: 990,
        original_price_bdt: 1350,
        delivery_type: 'Shared Profile',
        badge: 'Save ৳60',
      },
      {
        id: 'var_netflix_private_1m',
        product_id: 'prod_netflix',
        label: '1 Month (Full Private)',
        duration_months: 1,
        price_bdt: 1290,
        original_price_bdt: 1550,
        delivery_type: 'Private Account',
        badge: '5 Profiles',
      },
    ],
  },
  {
    id: 'prod_chatgpt',
    slug: 'chatgpt-plus',
    name: 'ChatGPT Plus',
    short_name: 'ChatGPT',
    category: 'AI & Productivity',
    tagline: 'Priority GPT-4o, o3 reasoning, image gen & Deep Research.',
    description:
      'Unlock OpenAI flagship models, higher message limits, file analysis, voice mode, and custom GPTs—ready to use in minutes with bKash or Nagad.',
    starting_price_bdt: 650,
    billing_cycle_label: '/mo',
    brand_color: '#10A37F',
    brand_gradient: 'from-emerald-400 via-teal-500 to-emerald-600',
    glow_color: 'rgba(16, 163, 127, 0.32)',
    icon_key: 'chatgpt',
    thumbnail_url: '/products/chatgpt-banner.png',
    badge: 'Trending AI',
    is_featured: true,
    stock_status: 'in_stock',
    features: [
      'GPT-4o, o3 & Deep Research access',
      'Image generation & Canvas workspace',
      'Private chat history option available',
      'Instant WhatsApp activation',
    ],
    variants: [
      {
        id: 'var_chatgpt_1m_shared',
        product_id: 'prod_chatgpt',
        label: '1 Month (Team Slot)',
        duration_months: 1,
        price_bdt: 650,
        original_price_bdt: 850,
        delivery_type: 'Shared Profile',
        badge: 'Starter Pick',
        is_default: true,
      },
      {
        id: 'var_chatgpt_1m_private',
        product_id: 'prod_chatgpt',
        label: '1 Month (Personal Upgrade)',
        duration_months: 1,
        price_bdt: 2350,
        original_price_bdt: 2650,
        delivery_type: 'Private Account',
        badge: 'Your Own Email',
      },
      {
        id: 'var_chatgpt_3m_shared',
        product_id: 'prod_chatgpt',
        label: '3 Months (Team Slot)',
        duration_months: 3,
        price_bdt: 1850,
        original_price_bdt: 2400,
        delivery_type: 'Shared Profile',
      },
    ],
  },
  {
    id: 'prod_gemini',
    slug: 'google-one-gemini-advanced',
    name: 'Gemini Advanced + 2TB',
    short_name: 'Gemini AI',
    category: 'AI & Productivity',
    tagline: 'Google AI Pro with Gemini 2.5 Pro, Veo & 2TB Cloud Storage.',
    description:
      'Activate Google One AI Premium directly on your personal Gmail via official Family Invite. Includes Gemini in Docs/Gmail, NotebookLM Plus & 2TB Drive.',
    starting_price_bdt: 550,
    billing_cycle_label: '/mo',
    brand_color: '#4F46E5',
    brand_gradient: 'from-blue-500 via-indigo-500 to-violet-600',
    glow_color: 'rgba(79, 70, 229, 0.34)',
    icon_key: 'gemini',
    thumbnail_url: '/products/gemini-banner.png',
    badge: 'Hot Deal',
    is_featured: true,
    stock_status: 'in_stock',
    features: [
      'Official invite on your own Gmail',
      '2TB Google Drive & Photos storage',
      'Gemini 2.5 Pro + Deep Research',
      'NotebookLM Plus included',
    ],
    variants: [
      {
        id: 'var_gemini_1m',
        product_id: 'prod_gemini',
        label: '1 Month (Personal Gmail)',
        duration_months: 1,
        price_bdt: 550,
        original_price_bdt: 750,
        delivery_type: 'Personal Invite',
        badge: 'Official Invite',
        is_default: true,
      },
      {
        id: 'var_gemini_6m',
        product_id: 'prod_gemini',
        label: '6 Months (Personal Gmail)',
        duration_months: 6,
        price_bdt: 2850,
        original_price_bdt: 3600,
        delivery_type: 'Personal Invite',
      },
      {
        id: 'var_gemini_12m',
        product_id: 'prod_gemini',
        label: '1 Year (Personal Gmail)',
        duration_months: 12,
        price_bdt: 4990,
        original_price_bdt: 6800,
        delivery_type: 'Personal Invite',
        badge: 'Best Value',
      },
    ],
  },
  {
    id: 'prod_claude',
    slug: 'claude-pro',
    name: 'Claude Pro',
    short_name: 'Claude',
    category: 'AI & Productivity',
    tagline: 'Claude Sonnet & Opus for coding, writing, and long-context analysis.',
    description:
      'Built for developers, researchers, and writers in Bangladesh. Get extended limits on Claude Opus & Sonnet, Artifacts, and Projects.',
    starting_price_bdt: 750,
    billing_cycle_label: '/mo',
    brand_color: '#D97706',
    brand_gradient: 'from-amber-500 via-orange-500 to-rose-500',
    glow_color: 'rgba(217, 119, 6, 0.3)',
    icon_key: 'claude',
    thumbnail_url: '/products/claude-banner.png',
    badge: 'Dev Favorite',
    is_featured: true,
    stock_status: 'in_stock',
    features: [
      'Claude Opus & Sonnet priority access',
      '200K context window & Projects',
      'Claude Code & Artifacts support',
      'Zero downtime replacement guarantee',
    ],
    variants: [
      {
        id: 'var_claude_1m_shared',
        product_id: 'prod_claude',
        label: '1 Month (Shared Pro)',
        duration_months: 1,
        price_bdt: 750,
        original_price_bdt: 950,
        delivery_type: 'Shared Profile',
        is_default: true,
      },
      {
        id: 'var_claude_1m_private',
        product_id: 'prod_claude',
        label: '1 Month (Private Pro)',
        duration_months: 1,
        price_bdt: 2290,
        original_price_bdt: 2600,
        delivery_type: 'Private Account',
        badge: 'Dedicated',
      },
    ],
  },
  {
    id: 'prod_spotify',
    slug: 'spotify-premium',
    name: 'Spotify Premium',
    short_name: 'Spotify',
    category: 'Music & Audio',
    tagline: 'Ad-free lossless & 320kbps streaming on your own account.',
    description:
      'Keep your playlists, Liked Songs, and Wrapped history! We upgrade your existing Spotify account via official Family Plan invite.',
    starting_price_bdt: 160,
    billing_cycle_label: '/mo',
    brand_color: '#1DB954',
    brand_gradient: 'from-green-400 via-emerald-500 to-green-600',
    glow_color: 'rgba(29, 185, 84, 0.3)',
    icon_key: 'spotify',
    thumbnail_url: '/products/spotify-banner.png',
    badge: 'On Your Account',
    is_featured: true,
    stock_status: 'in_stock',
    features: [
      'Upgrade on your existing email',
      'Ad-free offline downloads',
      'Unlimited skips & Jam sessions',
      'Works worldwide with no VPN',
    ],
    variants: [
      {
        id: 'var_spotify_1m',
        product_id: 'prod_spotify',
        label: '1 Month (Your Email)',
        duration_months: 1,
        price_bdt: 160,
        original_price_bdt: 220,
        delivery_type: 'Family Slot',
        is_default: true,
      },
      {
        id: 'var_spotify_3m',
        product_id: 'prod_spotify',
        label: '3 Months (Your Email)',
        duration_months: 3,
        price_bdt: 450,
        original_price_bdt: 600,
        delivery_type: 'Family Slot',
      },
      {
        id: 'var_spotify_12m',
        product_id: 'prod_spotify',
        label: '1 Year (Your Email)',
        duration_months: 12,
        price_bdt: 1490,
        original_price_bdt: 2100,
        delivery_type: 'Family Slot',
        badge: 'Save 30%',
      },
    ],
  },
  {
    id: 'prod_crunchyroll',
    slug: 'crunchyroll-mega-fan',
    name: 'Crunchyroll Mega Fan',
    short_name: 'Crunchyroll',
    category: 'Streaming',
    tagline: 'Simulcast anime within 1 hour of Japan, ad-free in Full HD.',
    description:
      'Watch Jujutsu Kaisen, Solo Leveling, One Piece, and thousands of subbed & dubbed anime episodes offline with Mega Fan perks.',
    starting_price_bdt: 220,
    billing_cycle_label: '/mo',
    brand_color: '#F47521',
    brand_gradient: 'from-orange-400 via-orange-500 to-amber-600',
    glow_color: 'rgba(244, 117, 33, 0.32)',
    icon_key: 'crunchyroll',
    thumbnail_url: '/products/crunchyroll-banner.png',
    badge: 'Anime Fan Pick',
    is_featured: true,
    stock_status: 'in_stock',
    features: [
      'Ad-free 1080p simulcasts',
      'Offline viewing on mobile & tablet',
      'Crunchyroll Game Vault included',
      '100% warranty for full duration',
    ],
    variants: [
      {
        id: 'var_crunchy_1m',
        product_id: 'prod_crunchyroll',
        label: '1 Month (Mega Fan)',
        duration_months: 1,
        price_bdt: 220,
        original_price_bdt: 300,
        delivery_type: 'Shared Profile',
        is_default: true,
      },
      {
        id: 'var_crunchy_3m',
        product_id: 'prod_crunchyroll',
        label: '3 Months (Mega Fan)',
        duration_months: 3,
        price_bdt: 590,
        original_price_bdt: 850,
        delivery_type: 'Shared Profile',
      },
      {
        id: 'var_crunchy_12m',
        product_id: 'prod_crunchyroll',
        label: '1 Year (Private Mega Fan)',
        duration_months: 12,
        price_bdt: 1850,
        original_price_bdt: 2500,
        delivery_type: 'Private Account',
        badge: 'Full Account',
      },
    ],
  },
  {
    id: 'prod_prime',
    slug: 'amazon-prime-video',
    name: 'Amazon Prime Video',
    short_name: 'Prime Video',
    category: 'Streaming',
    tagline: 'Originals like The Boys, Fallout & Reacher in 4K UHD.',
    description:
      'Stream Amazon Originals, Hollywood blockbusters, and regional cinema in 4K HDR across Smart TV, phone, and laptop.',
    starting_price_bdt: 180,
    billing_cycle_label: '/mo',
    brand_color: '#00A8E1',
    brand_gradient: 'from-sky-400 via-cyan-500 to-blue-600',
    glow_color: 'rgba(0, 168, 225, 0.32)',
    icon_key: 'prime',
    thumbnail_url: '/products/prime-banner.png',
    badge: 'Budget Friendly',
    is_featured: true,
    stock_status: 'in_stock',
    features: [
      '4K UHD & X-Ray trivia support',
      'Dedicated profile with PIN',
      'Fast activation within 10 mins',
      'Full-term replacement protection',
    ],
    variants: [
      {
        id: 'var_prime_1m',
        product_id: 'prod_prime',
        label: '1 Month (1 Screen)',
        duration_months: 1,
        price_bdt: 180,
        original_price_bdt: 250,
        delivery_type: 'Shared Profile',
        is_default: true,
      },
      {
        id: 'var_prime_6m',
        product_id: 'prod_prime',
        label: '6 Months (Private)',
        duration_months: 6,
        price_bdt: 890,
        original_price_bdt: 1200,
        delivery_type: 'Private Account',
      },
    ],
  },
];

export const DEFAULT_SITE_SETTINGS: SiteSettings = {
  id: 'default',
  hero_headline: 'All Your Favorite Subscriptions,',
  hero_highlight: 'One Digital Home',
  hero_subtitle:
    'Premium streaming and AI plans, delivered instantly. Pay in BDT ৳ with bKash or Nagad—no international card required.',
  bkash_number: '01700-000000',
  nagad_number: '01800-000000',
  whatsapp_url: 'https://wa.me/8801700000000',
  telegram_url: 'https://t.me/digitalhome_support',
  facebook_url: 'https://facebook.com/digitalhomebd',
  site_name: 'Digital Home',
  site_tagline: 'Instant Digital Subscriptions in Bangladesh',
  default_theme: 'system',
  announcement_enabled: false,
  announcement_text: 'Flash Deal: Up to 30% OFF 6-Month & 1-Year Bundles — Instant Delivery!',
  announcement_link: '/products',
  show_floating_support: true,
  hero_badge_delivery: 'Instant 2–10 Min Delivery',
  hero_badge_payments: 'bKash & Nagad Accepted',
  hero_cta_primary: 'Explore Plans',
  hero_cta_secondary: 'How It Works',
  why_choose_cards: [
    {
      id: 'fast-delivery',
      title: 'Fast Delivery',
      description:
        'Instant delivery to your WhatsApp & Email within 10 minutes.',
      badge: 'Avg. 4 min activation',
    },
    {
      id: 'safe-secure',
      title: 'Safe & Secure',
      description:
        'Verified accounts with full-period replacement warranty.',
      badge: '100% Genuine Billing',
    },
    {
      id: 'active-support',
      title: '24/7 Active Support',
      description:
        'Direct local support on WhatsApp, Telegram & Facebook.',
      badge: 'Bangla & English Team',
    },
  ],
  how_it_works_steps: [
    {
      step: '01',
      title: '01. Choose Plan',
      description:
        'Pick Netflix, ChatGPT Plus, Claude Pro, Gemini AI, Spotify, Crunchyroll, or Prime Video and select your preferred duration.',
      badge: 'Shared & Private Tiers',
    },
    {
      step: '02',
      title: '02. Pay via bKash or Nagad',
      description:
        'Complete checkout in BDT ৳ using bKash or Nagad Send Money—no international dual-currency card or extra fee needed.',
      badge: '0% Extra Gateway Fee',
    },
    {
      step: '03',
      title: '03. Instant Delivery & Warranty',
      description:
        'Get verified login credentials or official email invites on WhatsApp & Email in 2–10 minutes with full-period warranty.',
      badge: '24/7 Replacement Desk',
    },
  ],
  show_why_choose_us: true,
  show_how_it_works: true,
  show_reviews: true,
  show_popular_strip: true,
  bundle_runway: DEFAULT_BUNDLE_RUNWAY,
  show_faq: true,
  footer_about:
    "Bangladesh's trusted liquid-glass digital subscription hub. Genuine streaming & AI plans delivered in minutes with full-term replacement protection.",
  footer_copyright: '© 2026 Digital Home Bangladesh. All rights reserved.',
  activeThemeId: 'apple-pearlescent-light',
  customThemes: [],
};

export const DEFAULT_COUPONS: Coupon[] = [
  {
    id: 'cpn_welcome10',
    code: 'WELCOME10',
    discount_type: 'percent',
    discount_value: 10,
    min_order_bdt: 300,
    expires_at: '2027-12-31',
    is_active: true,
    created_at: '2026-11-25T10:00:00Z',
  },
  {
    id: 'cpn_bKash50',
    code: 'BDT50OFF',
    discount_type: 'fixed_bdt',
    discount_value: 50,
    min_order_bdt: 500,
    expires_at: '2027-12-31',
    is_active: true,
    created_at: '2026-11-28T12:00:00Z',
  },
];

export const DEFAULT_FAQS: FaqItem[] = [
  {
    id: 'faq_1',
    question: 'How fast is delivery after paying via bKash or Nagad?',
    answer:
      'Orders are verified and delivered automatically within 2 to 10 minutes directly to your WhatsApp and Email—even late at night. Most Netflix, Prime Video, and Spotify activations finish in under 4 minutes.',
    sort_order: 1,
    is_active: true,
  },
  {
    id: 'faq_2',
    question:
      'What is the difference between Shared Profile, Personal Invite, and Private Account?',
    answer:
      'Shared Profile gives you 1 dedicated PIN-locked slot on a genuine family/team subscription. Personal Invite (used for Gemini Advanced + 2TB and Spotify) upgrades your own personal Gmail or Spotify account directly. Private Account gives you full exclusive credentials to manage all screens yourself.',
    sort_order: 2,
    is_active: true,
  },
  {
    id: 'faq_3',
    question: 'How does the full-period replacement warranty work?',
    answer:
      'Every subscription includes full-term replacement protection for the exact duration you purchase (1, 3, 6, or 12 months). If you ever face a login reset, household prompt, or slot issue, message our Dhaka support desk on WhatsApp or Telegram for a free fix or replacement within 15 minutes.',
    sort_order: 3,
    is_active: true,
  },
  {
    id: 'faq_4',
    question:
      'Which payment methods are accepted, and do I need an international card?',
    answer:
      'No international or dual-currency card is required! We accept bKash and Nagad in BDT ৳ with 0% extra conversion charges, alongside Rocket and local cards.',
    sort_order: 4,
    is_active: true,
  },
  {
    id: 'faq_5',
    question:
      'Will these subscriptions work on Smart TVs, phones, and laptops?',
    answer:
      'Yes—streaming plans like Netflix 4K, Prime Video, and Crunchyroll work smoothly on Smart TVs, Firestick, Android, iOS, macOS, and Windows. AI plans work in both web browsers and official mobile apps.',
    sort_order: 5,
    is_active: true,
  },
];

export function formatBDT(amount: number): string {
  return `৳${amount.toLocaleString('en-BD')}`;
}

export function getDefaultVariant(product: Product) {
  return product.variants.find((v) => v.is_default) ?? product.variants[0];
}

export function findProductBySlug(
  rawSlug: string,
  productsList: Product[] = PRODUCTS
): Product | undefined {
  let decoded = rawSlug;
  try {
    decoded = decodeURIComponent(rawSlug);
  } catch {
    decoded = rawSlug;
  }
  const normalized = decoded.trim().toLowerCase();
  return (
    productsList.find((p) => p.slug.toLowerCase() === normalized) ??
    productsList.find((p) => p.icon_key.toLowerCase() === normalized)
  );
}
