import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { ArrowLeft } from 'lucide-react';
import { ProductDetailClient } from '@/components/products/ProductDetailClient';
import { getBrandLogoSrc } from '@/components/ui/BrandIcon';
import { PRODUCTS, findProductBySlug, formatBDT } from '@/data/products';
import { getStorefrontData } from '@/lib/cms';
import { getProductReviews, getReviewStats } from '@/lib/review-stats';
import type { Product, Review } from '@/types/store';

export function generateStaticParams() {
  return PRODUCTS.map((product) => ({
    slug: product.slug,
  }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const { products } = await getStorefrontData();
  const product = findProductBySlug(slug, products);

  if (!product) {
    return {
      title: 'Plan Not Found | Digital Home',
      description:
        'Browse official Netflix, ChatGPT Plus, Claude Pro, Gemini Advanced, and Spotify plans in BDT with bKash & Nagad support.',
    };
  }

  const priceFormatted = formatBDT(product.starting_price_bdt);
  const title = `${product.name} — From ${priceFormatted}${product.billing_cycle_label} | Digital Home BD`;
  const description = `${product.name} in Bangladesh starting from ${priceFormatted}${product.billing_cycle_label}. ${product.description} Instant 2–10 min WhatsApp & Email delivery via bKash & Nagad.`;
  const logoImage = getBrandLogoSrc(product.icon_key);

  return {
    title,
    description,
    openGraph: {
      type: 'website',
      siteName: 'Digital Home Bangladesh',
      title,
      description,
      url: `/products/${product.slug}`,
      images: [
        {
          url: logoImage,
          width: 512,
          height: 512,
          alt: `${product.name} (${priceFormatted}${product.billing_cycle_label})`,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [logoImage],
    },
  };
}

function buildProductJsonLd(product: Product, productReviews: Review[]) {
  const reviewStats = getReviewStats(productReviews);
  const prices = product.variants.map((v) => v.price_bdt);
  const lowPrice =
    prices.length > 0 ? Math.min(...prices) : product.starting_price_bdt;
  const highPrice =
    prices.length > 0 ? Math.max(...prices) : product.starting_price_bdt;

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.description,
    sku: product.id,
    category: product.category,
    image: getBrandLogoSrc(product.icon_key),
    brand: {
      '@type': 'Brand',
      name: product.short_name,
    },
    // Computed from this product's reviews; with none, search engines get no rating at all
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
    offers: {
      '@type': 'AggregateOffer',
      priceCurrency: 'BDT',
      lowPrice: String(lowPrice),
      highPrice: String(highPrice),
      offerCount: String(Math.max(1, product.variants.length)),
      availability: 'https://schema.org/InStock',
    },
  };
}

async function ProductDetailLoader({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const { products, reviews, siteSettings } = await getStorefrontData();
  const product = findProductBySlug(slug, products);

  if (!product) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6">
        <div className="glass-card glass-float rounded-3xl p-8 text-center sm:p-12">
          <h1 className="theme-text-primary text-2xl font-extrabold sm:text-3xl">
            Subscription Not Found
          </h1>
          <p className="theme-text-secondary mt-2 text-sm font-medium">
            We couldn&apos;t find a plan matching &ldquo;{slug}&rdquo;.
          </p>
          <Link
            href="/products"
            prefetch={true}
            className="mt-6 inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-6 py-3 text-sm font-bold text-white shadow-md transition-transform duration-150 active:scale-[0.97]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Browse All Subscriptions
          </Link>
        </div>
      </section>
    );
  }

  const productReviews = getProductReviews(product.slug, reviews);
  const productSchema = buildProductJsonLd(product, productReviews);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productSchema).replace(/</g, '\\u003c'),
        }}
      />
      <ProductDetailClient
        key={product.id}
        product={product}
        siteSettings={siteSettings}
        reviewStats={getReviewStats(productReviews)}
      />
    </>
  );
}

export default function ProductDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="glass-card rounded-3xl p-10">
            <div className="h-6 w-48 animate-pulse rounded-full bg-slate-400/20" />
            <div className="mt-4 h-10 w-80 animate-pulse rounded-2xl bg-slate-400/20" />
          </div>
        </div>
      }
    >
      <ProductDetailLoader params={params} />
    </Suspense>
  );
}
