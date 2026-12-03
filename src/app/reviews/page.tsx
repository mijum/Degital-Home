import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ReviewsPageClient } from '@/components/reviews/ReviewsPageClient';
import { getStorefrontData } from '@/lib/cms';

export const metadata: Metadata = {
  title: 'Customer Reviews | Digital Home Bangladesh (50k+ Subscribers)',
  description:
    'Read verified customer reviews from Bangladeshi subscribers using Netflix 4K, ChatGPT Plus, Claude Pro, Gemini Advanced, and Spotify via bKash & Nagad.',
};

async function ReviewsLoader() {
  const { reviews } = await getStorefrontData();
  return <ReviewsPageClient reviews={reviews} />;
}

export default function ReviewsPage() {
  return (
    <Suspense fallback={<ReviewsPageClient />}>
      <ReviewsLoader />
    </Suspense>
  );
}
