import { Suspense } from 'react';
import { CustomerReviews } from '@/components/home/CustomerReviews';
import { FaqSection } from '@/components/home/FaqSection';
import { HeroSection } from '@/components/home/HeroSection';
import { HowItWorks } from '@/components/home/HowItWorks';
import { PopularStrip } from '@/components/home/PopularStrip';
import { WhyChooseUs } from '@/components/home/WhyChooseUs';
import { DEFAULT_FAQS } from '@/data/products';
import { getStorefrontData } from '@/lib/cms';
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
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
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
  const faqSchema = buildFaqJsonLd(DEFAULT_FAQS);
  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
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
