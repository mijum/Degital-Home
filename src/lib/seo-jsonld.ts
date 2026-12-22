import { DEFAULT_FAQS } from '@/data/products';
import { getProductReviews, getReviewStats } from '@/lib/review-stats';
import type { FaqItem, Product, Review, SiteSettings } from '@/types/store';

const BRAND_LOGO_MAP: Record<Product['icon_key'], string> = {
  netflix: '/brands/netflix.svg',
  crunchyroll: '/brands/crunchyroll.svg',
  prime: '/brands/prime.svg',
  chatgpt: '/brands/chatgpt.svg',
  claude: '/brands/claude.svg',
  gemini: '/brands/gemini.svg',
  spotify: '/brands/spotify.svg',
};

/**
 * Serializes a JSON-LD object into an XSS-safe string by escaping `<` as `\u003c`,
 * preventing any `</script>` breakout injection inside `<script type="application/ld+json">`.
 */
export function serializeSafeJsonLd(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function getCanonicalBaseUrl(): string {
  const raw =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://digitalhome.bd';
  return raw.trim().replace(/\/+$/, '');
}

/**
 * 2026 Schema.org Home Page Structured Data:
 * - WebSite (without retired Sitelinks Searchbox SearchAction)
 * - OnlineStore / Organization (with BDT currency, bKash & Nagad payment methods, BD areaServed)
 * - FAQPage (matching visible FAQ accordion items)
 */
export function buildHomeJsonLdGraph(params: {
  faqs: FaqItem[];
  siteSettings?: SiteSettings;
}) {
  const baseUrl = getCanonicalBaseUrl();
  const activeFaqs = params.faqs.length > 0 ? params.faqs : DEFAULT_FAQS;
  const siteName = params.siteSettings?.site_name || 'Digital Home Bangladesh';

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'WebSite',
        '@id': `${baseUrl}/#website`,
        url: `${baseUrl}/`,
        name: siteName,
        inLanguage: 'en-BD',
        publisher: {
          '@id': `${baseUrl}/#organization`,
        },
      },
      {
        '@type': 'OnlineStore',
        '@id': `${baseUrl}/#organization`,
        name: siteName,
        url: `${baseUrl}/`,
        logo: `${baseUrl}/brands/netflix.svg`,
        description:
          'Instant digital subscription storefront in Bangladesh for Netflix, ChatGPT Plus, Claude Pro, Gemini Advanced, Crunchyroll, Prime Video, and Spotify in BDT with bKash & Nagad.',
        currenciesAccepted: 'BDT',
        paymentAccepted: 'bKash, Nagad',
        priceRange: '৳190 - ৳4500',
        areaServed: {
          '@type': 'Country',
          name: 'BD',
        },
      },
      {
        '@type': 'FAQPage',
        '@id': `${baseUrl}/#faq`,
        mainEntity: activeFaqs.map((faq) => ({
          '@type': 'Question',
          name: faq.question,
          acceptedAnswer: {
            '@type': 'Answer',
            text: faq.answer,
          },
        })),
      },
    ],
  };
}

/**
 * 2026 Schema.org Product Detail Page Structured Data:
 * - BreadcrumbList (Home -> Subscriptions -> Product)
 * - Product with AggregateOffer/Offer (BDT), MerchantReturnPolicy (BD),
 *   and AggregateRating + Review items computed from this product's reviews.
 *   With no reviews there is no AggregateRating at all.
 */
export function buildProductDetailJsonLdGraph(params: {
  product: Product;
  reviews?: Review[];
}) {
  const baseUrl = getCanonicalBaseUrl();
  const { product } = params;
  const matchingReviews = getProductReviews(product.slug, params.reviews ?? []);
  const reviewList = matchingReviews.slice(0, 5);
  const reviewStats = getReviewStats(matchingReviews);

  const prices = product.variants.map((v) => v.price_bdt);
  const lowPrice =
    prices.length > 0 ? Math.min(...prices) : product.starting_price_bdt;
  const highPrice =
    prices.length > 0 ? Math.max(...prices) : product.starting_price_bdt;
  const productUrl = `${baseUrl}/products/${product.slug}`;
  const logoPath = BRAND_LOGO_MAP[product.icon_key] ?? '/brands/netflix.svg';
  const imageUrl = `${baseUrl}${logoPath}`;

  const returnPolicy = {
    '@type': 'MerchantReturnPolicy',
    applicableCountry: 'BD',
    returnPolicyCategory:
      'https://schema.org/MerchantReturnFiniteReturnWindow',
    merchantReturnDays: 30,
    returnMethod: 'https://schema.org/ReturnByMail',
    returnFees: 'https://schema.org/FreeReturn',
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'BreadcrumbList',
        '@id': `${productUrl}#breadcrumb`,
        itemListElement: [
          {
            '@type': 'ListItem',
            position: 1,
            name: 'Home',
            item: `${baseUrl}/`,
          },
          {
            '@type': 'ListItem',
            position: 2,
            name: 'Subscriptions',
            item: `${baseUrl}/products`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: product.name,
            item: productUrl,
          },
        ],
      },
      {
        '@type': 'Product',
        '@id': `${productUrl}#product`,
        name: product.name,
        description: product.description,
        sku: product.id,
        category: product.category,
        url: productUrl,
        image: [imageUrl],
        brand: {
          '@type': 'Brand',
          name: product.short_name,
        },
        ...(reviewStats.average !== null
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: reviewStats.average,
                reviewCount: String(reviewStats.count),
                bestRating: '5',
                worstRating: '1',
              },
            }
          : {}),
        ...(reviewList.length > 0
          ? {
              review: reviewList.map((rev) => ({
                '@type': 'Review',
                author: {
                  '@type': 'Person',
                  name: rev.customer_name,
                },
                reviewRating: {
                  '@type': 'Rating',
                  ratingValue: String(rev.rating),
                  bestRating: '5',
                  worstRating: '1',
                },
                reviewBody: rev.comment,
              })),
            }
          : {}),
        offers: {
          '@type': 'AggregateOffer',
          url: productUrl,
          priceCurrency: 'BDT',
          lowPrice: String(lowPrice),
          highPrice: String(highPrice),
          offerCount: String(Math.max(1, product.variants.length)),
          availability:
            product.stock_status === 'low_stock'
              ? 'https://schema.org/LimitedAvailability'
              : 'https://schema.org/InStock',
          hasMerchantReturnPolicy: returnPolicy,
          offers: product.variants.map((variant) => ({
            '@type': 'Offer',
            sku: `${product.id}_${variant.id}`,
            name: `${product.name} — ${variant.label}`,
            price: String(variant.price_bdt),
            priceCurrency: 'BDT',
            availability: 'https://schema.org/InStock',
            url: productUrl,
            hasMerchantReturnPolicy: returnPolicy,
          })),
        },
      },
    ],
  };
}
