import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ProductsCatalogClient } from '@/components/products/ProductsCatalogClient';
import { getStorefrontData } from '@/lib/cms';

export const metadata: Metadata = {
  title: 'All Subscriptions Catalog | Digital Home Bangladesh',
  description:
    'Browse Netflix 4K, ChatGPT Plus, Claude Pro, Gemini Advanced + 2TB, Spotify, Crunchyroll, and Amazon Prime Video in BDT with bKash & Nagad support.',
  alternates: {
    canonical: '/products',
  },
  openGraph: {
    type: 'website',
    siteName: 'Digital Home Bangladesh',
    title: 'All Subscriptions Catalog | Digital Home Bangladesh',
    description:
      'Browse Netflix 4K, ChatGPT Plus, Claude Pro, Gemini Advanced + 2TB, Spotify, Crunchyroll, and Amazon Prime Video in BDT with bKash & Nagad support.',
    url: '/products',
    locale: 'en_BD',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'All Subscriptions Catalog | Digital Home Bangladesh',
    description:
      'Browse Netflix 4K, ChatGPT Plus, Claude Pro, Gemini Advanced + 2TB, Spotify, Crunchyroll, and Amazon Prime Video in BDT with bKash & Nagad support.',
  },
};

async function ProductsCatalogLoader() {
  const { products } = await getStorefrontData();
  return <ProductsCatalogClient products={products} />;
}

export default function ProductsPage() {
  return (
    <Suspense fallback={<ProductsCatalogClient />}>
      <ProductsCatalogLoader />
    </Suspense>
  );
}
