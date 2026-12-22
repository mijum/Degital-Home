import { Suspense } from 'react';
import { CustomerReviews } from '@/components/home/CustomerReviews';
import { FaqSection } from '@/components/home/FaqSection';
import { HeroSection } from '@/components/home/HeroSection';
import { HowItWorks } from '@/components/home/HowItWorks';
import { PopularStrip } from '@/components/home/PopularStrip';
import { WhyChooseUs } from '@/components/home/WhyChooseUs';
import { BundleRunway } from '@/components/showcase/BundleRunway';
import { DEFAULT_FAQS } from '@/data/products';
import { getStorefrontData } from '@/lib/cms';
import { getReviewStats } from '@/lib/review-stats';
import type { FaqItem } from '@/types/store';

function buildFaqJsonLd(faqs: FaqItem[]) {
  const activeFaqs = faqs.length > 0 ? faqs : DEFAULT_FAQS;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: activeFaqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

async function HomeContent() {
  const { products, reviews, faqs, siteSettings } = await getStorefrontData();
  const faqSchema = buildFaqJsonLd(faqs);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqSchema).replace(/</g, '\\u003c'),
        }}
      />
      <HeroSection
        products={products}
        siteSettings={siteSettings}
        reviewStats={getReviewStats(reviews)}
      />
      {siteSettings.bundle_runway?.enabled !== false && (
        <BundleRunway products={products} config={siteSettings.bundle_runway} />
      )}
      {siteSettings.show_why_choose_us !== false && (
        <WhyChooseUs siteSettings={siteSettings} />
      )}
      {siteSettings.show_how_it_works !== false && (
        <HowItWorks siteSettings={siteSettings} />
      )}
      {siteSettings.show_reviews !== false && (
        <CustomerReviews reviews={reviews} />
      )}
      {siteSettings.show_popular_strip !== false && (
        <PopularStrip products={products} />
      )}
      {siteSettings.show_faq !== false && <FaqSection faqs={faqs} />}
    </>
  );
}

function HomeFallback() {
  const faqSchema = buildFaqJsonLd(DEFAULT_FAQS);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(faqSchema).replace(/</g, '\\u003c'),
        }}
      />
      <HeroSection />
      {/* Bundle Runway: only its space, so edited or hidden setups never flash the default ones */}
      <div aria-hidden="true" className="h-[860px]" />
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
