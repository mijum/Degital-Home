import { Suspense } from 'react';
import { CustomerReviews } from '@/components/home/CustomerReviews';
import { FaqSection } from '@/components/home/FaqSection';
import { HeroSection } from '@/components/home/HeroSection';
import { HowItWorks } from '@/components/home/HowItWorks';
import { PopularStrip } from '@/components/home/PopularStrip';
import { WhyChooseUs } from '@/components/home/WhyChooseUs';
import { getStorefrontData } from '@/lib/cms';

async function HomeContent() {
  const { products, reviews, faqs, siteSettings } = await getStorefrontData();

  return (
    <>
      <HeroSection products={products} siteSettings={siteSettings} />
      <WhyChooseUs />
      <HowItWorks />
      <CustomerReviews reviews={reviews} />
      <PopularStrip products={products} />
      <FaqSection faqs={faqs} />
    </>
  );
}

function HomeFallback() {
  return (
    <>
      <HeroSection />
      <WhyChooseUs />
      <HowItWorks />
      <CustomerReviews />
      <PopularStrip />
      <FaqSection />
    </>
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<HomeFallback />}>
      <HomeContent />
    </Suspense>
  );
}
