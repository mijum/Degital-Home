import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ReviewsPageClient } from '@/components/reviews/ReviewsPageClient';
import { getStorefrontData } from '@/lib/cms';

export const metadata: Metadata = {
  title: 'Customer Reviews | Digital Home Bangladesh',
  description:
    'Customer reviews of Netflix 4K, ChatGPT Plus, Claude Pro, Gemini Advanced, and Spotify plans bought from Digital Home Bangladesh with bKash & Nagad.',
  alternates: {
    canonical: '/reviews',
  },
  openGraph: {
    type: 'website',
    siteName: 'Digital Home Bangladesh',
    title: 'Customer Reviews | Digital Home Bangladesh',
    description:
      'Customer reviews of Netflix 4K, ChatGPT Plus, Claude Pro, Gemini Advanced, and Spotify plans bought from Digital Home Bangladesh with bKash & Nagad.',
    url: '/reviews',
    locale: 'en_BD',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Customer Reviews | Digital Home Bangladesh',
    description:
      'Customer reviews of Netflix 4K, ChatGPT Plus, Claude Pro, Gemini Advanced, and Spotify plans bought from Digital Home Bangladesh with bKash & Nagad.',
  },
};

async function ReviewsLoader() {
  const { reviews } = await getStorefrontData();
  return <ReviewsPageClient reviews={reviews} />;
}

export default function ReviewsPage() {
  return (
    <Suspense fallback={<ReviewsPageClient isLoading />}>
      <ReviewsLoader />
    </Suspense>
  );
}
