import type { Metadata } from 'next';
import { Suspense } from 'react';
import { CheckoutPageClient } from '@/components/checkout/CheckoutPageClient';
import { getStorefrontData } from '@/lib/cms';

export const metadata: Metadata = {
  title: 'Checkout & Invoice | Digital Home Bangladesh',
  description:
    'Complete your bKash or Nagad payment, generate your official Digital Home order invoice, and send instant confirmation on WhatsApp.',
};

async function CheckoutLoader() {
  const { siteSettings } = await getStorefrontData();
  return <CheckoutPageClient siteSettings={siteSettings} />;
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<CheckoutPageClient />}>
      <CheckoutLoader />
    </Suspense>
  );
}
