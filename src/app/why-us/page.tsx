import type { Metadata } from 'next';
import Image from 'next/image';
import Link from 'next/link';
import { Suspense } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Clock,
  CreditCard,
  Headphones,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Zap,
} from 'lucide-react';
import { FaqSection } from '@/components/home/FaqSection';
import { HowItWorks } from '@/components/home/HowItWorks';
import { WhyChooseUs } from '@/components/home/WhyChooseUs';
import { getBrandLogoSrc } from '@/components/ui/BrandIcon';
import { GlassCard } from '@/components/ui/GlassCard';
import { DEFAULT_FAQS, DEFAULT_SITE_SETTINGS, PRODUCTS } from '@/data/products';
import { getStorefrontData } from '@/lib/cms';
import { safeExternalHref } from '@/lib/url';
import type { FaqItem, Product, SiteSettings } from '@/types/store';

export const metadata: Metadata = {
  title: 'Why Choose Digital Home | Instant BD Subscriptions & Warranty',
  description:
    'Netflix, ChatGPT Plus, Claude Pro, Gemini Advanced, and Spotify in Bangladesh: pay with bKash & Nagad, delivered in 2–10 minutes, with full-term replacement warranty.',
  alternates: {
    canonical: '/why-us',
  },
  openGraph: {
    type: 'website',
    siteName: 'Digital Home Bangladesh',
    title: 'Why Choose Digital Home | Instant BD Subscriptions & Warranty',
    description:
      'Netflix, ChatGPT Plus, Claude Pro, Gemini Advanced, and Spotify in Bangladesh: pay with bKash & Nagad, delivered in 2–10 minutes, with full-term replacement warranty.',
    url: '/why-us',
    locale: 'en_BD',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Why Choose Digital Home | Instant BD Subscriptions & Warranty',
    description:
      'Netflix, ChatGPT Plus, Claude Pro, Gemini Advanced, and Spotify in Bangladesh: pay with bKash & Nagad, delivered in 2–10 minutes, with full-term replacement warranty.',
  },
};

const COMPARISON_ROWS = [
  {
    feature: 'Payment Methods',
    digitalHome: 'Local bKash, Nagad & Rocket in BDT ৳ (0% extra fee)',
    internationalCard: 'Dual-currency passport endorsement & USD card required',
    randomSellers: 'Unverified personal numbers with zero receipt tracking',
  },
  {
    feature: 'Delivery Speed',
    digitalHome: '2–10 minutes automated WhatsApp & Email dispatch',
    internationalCard: 'Immediate after bank USD endorsement approval',
    randomSellers: 'Hours or days of waiting after payment',
  },
  {
    feature: 'Replacement Warranty',
    digitalHome: 'Full-term replacement protection (1M to 1Y)',
    internationalCard: 'Standard platform billing',
    randomSellers: 'Frequently blocked or disappears after 1 week',
  },
  {
    feature: 'Local Support Desk',
    digitalHome: '24/7 Dhaka support team in Bangla & English',
    internationalCard: 'Email-only international ticket queue',
    randomSellers: 'No dedicated support desk',
  },
];

function WhyUsPageView({
  products = PRODUCTS,
  faqs = DEFAULT_FAQS,
  siteSettings = DEFAULT_SITE_SETTINGS,
  hasReviews = false,
}: {
  products?: Product[];
  faqs?: FaqItem[];
  siteSettings?: SiteSettings;
  hasReviews?: boolean;
}) {
  return (
    <div className="pb-20">
      {/* Top Hero Banner */}
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:pt-8">
        <GlassCard
          tier="md"
          floatClassName="glass-float"
          className="overflow-hidden rounded-3xl p-7 sm:p-10"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none -top-20 left-1/4 absolute h-72 w-72 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(99, 102, 241, 0.22) 0%, transparent 70%)',
            }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none -bottom-20 right-1/4 absolute h-72 w-72 rounded-full"
            style={{
              background:
                'radial-gradient(circle, rgba(16, 185, 129, 0.18) 0%, transparent 70%)',
            }}
          />

          <div className="relative z-10 flex flex-col justify-between gap-8 lg:flex-row lg:items-center">
            <div className="max-w-2xl space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="glass-sm theme-text-accent inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  Why Customers Choose Us
                </span>
                <span className="glass-sm theme-text-emerald inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold">
                  <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  100% Full-Term Warranty
                </span>
              </div>

              <h1 className="theme-text-primary text-3xl font-extrabold tracking-tight sm:text-5xl">
                Built for Bangladesh.{' '}
                <span className="bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400 bg-clip-text text-transparent">
                  Zero USD Card Hassle.
                </span>
              </h1>

              <p className="theme-text-secondary text-sm font-medium leading-relaxed sm:text-base">
                We built Digital Home so students, freelancers, developers, and
                families across all 64 districts of Bangladesh can access
                official Netflix 4K, ChatGPT Plus, Claude Pro, Gemini Advanced,
                and Spotify plans in BDT ৳ within minutes.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link
                  href="/products"
                  prefetch={true}
                  className="group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 via-violet-600 to-indigo-600 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  <span>Browse All Subscriptions</span>
                  <ArrowRight
                    className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
                    aria-hidden="true"
                  />
                </Link>
                {hasReviews && (
                  <Link
                    href="/reviews"
                    prefetch={true}
                    className="glass-sm theme-text-primary inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                  >
                    Read Customer Reviews
                  </Link>
                )}
              </div>
            </div>

            {/* Right Key Trust Pillars */}
            <div className="grid grid-cols-2 gap-3 sm:min-w-[320px]">
              <div className="glass-inset rounded-2xl p-4">
                <Clock
                  className="theme-text-accent mb-2 h-5 w-5"
                  aria-hidden="true"
                />
                <p className="theme-text-primary text-xl font-extrabold tabular-nums">
                  2–10 Min
                </p>
                <p className="theme-text-muted text-xs font-semibold">
                  Instant WhatsApp &amp; Email delivery
                </p>
              </div>

              <div className="glass-inset rounded-2xl p-4">
                <ShieldCheck
                  className="mb-2 h-5 w-5 text-emerald-500"
                  aria-hidden="true"
                />
                <p className="theme-text-primary text-xl font-extrabold tabular-nums">
                  100%
                </p>
                <p className="theme-text-muted text-xs font-semibold">
                  Full-period replacement guarantee
                </p>
              </div>

              <div className="glass-inset rounded-2xl p-4">
                <CreditCard
                  className="mb-2 h-5 w-5 text-pink-500"
                  aria-hidden="true"
                />
                <p className="theme-text-primary text-xl font-extrabold tabular-nums">
                  BDT ৳
                </p>
                <p className="theme-text-muted text-xs font-semibold">
                  bKash, Nagad &amp; Rocket accepted
                </p>
              </div>

              <div className="glass-inset rounded-2xl p-4">
                <Headphones
                  className="mb-2 h-5 w-5 text-sky-500"
                  aria-hidden="true"
                />
                <p className="theme-text-primary text-xl font-extrabold tabular-nums">
                  24/7
                </p>
                <p className="theme-text-muted text-xs font-semibold">
                  Local Dhaka support team
                </p>
              </div>
            </div>
          </div>
        </GlassCard>
      </section>

      {/* Core 3-Pillar Why Choose Us Cards */}
      <WhyChooseUs />

      {/* Comparison Matrix */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:pt-20">
        <div className="mb-8 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <span className="glass-sm theme-text-accent inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider">
              Side-by-Side Comparison
            </span>
            <h2 className="theme-text-primary mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
              Digital Home vs. Traditional Options
            </h2>
          </div>
          <p className="theme-text-secondary max-w-md text-sm font-medium">
            See how our verified BDT storefront compares against dual-currency
            cards and unverified social media sellers.
          </p>
        </div>

        <GlassCard
          tier="md"
          floatClassName="glass-float"
          className="overflow-hidden rounded-3xl p-5 sm:p-8"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <thead>
                <tr className="theme-divider border-b text-xs font-extrabold uppercase tracking-wider">
                  <th className="theme-text-muted pb-4 pr-4">Feature</th>
                  <th className="theme-text-accent pb-4 px-4">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-extrabold">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                      Digital Home BD
                    </span>
                  </th>
                  <th className="theme-text-secondary pb-4 px-4">
                    International USD Card
                  </th>
                  <th className="theme-text-muted pb-4 pl-4">
                    Unverified Page Sellers
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-400/15 text-xs sm:text-sm">
                {COMPARISON_ROWS.map((row) => (
                  <tr key={row.feature}>
                    <td className="theme-text-primary py-4 pr-4 font-extrabold">
                      {row.feature}
                    </td>
                    <td className="py-4 px-4 font-bold">
                      <span className="theme-text-primary inline-flex items-start gap-2">
                        <CheckCircle2
                          className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
                          aria-hidden="true"
                        />
                        <span>{row.digitalHome}</span>
                      </span>
                    </td>
                    <td className="theme-text-secondary py-4 px-4 font-medium">
                      {row.internationalCard}
                    </td>
                    <td className="theme-text-muted py-4 pl-4 font-medium">
                      {row.randomSellers}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </GlassCard>
      </section>

      {/* Supported Official Brands Strip */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:pt-20">
        <GlassCard
          tier="md"
          floatClassName="glass-float"
          className="rounded-3xl p-6 sm:p-8"
        >
          <div className="flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
            <div>
              <span className="glass-sm theme-text-emerald inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider">
                Verified Catalog
              </span>
              <h2 className="theme-text-primary mt-2 text-xl font-extrabold sm:text-2xl">
                Official Plans Available for Instant Activation
              </h2>
              <p className="theme-text-secondary mt-1 text-xs font-medium sm:text-sm">
                Click any brand below to configure your Shared or Personal plan.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {products.map((item) => (
                <Link
                  key={item.id}
                  href={`/products/${item.slug}`}
                  prefetch={true}
                  className="glass-sm group inline-flex items-center gap-2 rounded-full py-1.5 pl-2 pr-3.5 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  <span
                    className={`flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br ${item.brand_gradient} transition-transform duration-300 ease-out group-hover:scale-105`}
                  >
                    <Image
                      src={getBrandLogoSrc(item.icon_key)}
                      alt={`${item.name} logo`}
                      width={16}
                      height={16}
                      className="h-4 w-4 object-contain"
                    />
                  </span>
                  <span className="theme-text-primary">{item.short_name}</span>
                </Link>
              ))}
            </div>
          </div>

          <div className="theme-divider mt-6 flex flex-wrap items-center justify-between gap-4 border-t pt-5">
            <p className="theme-text-muted text-xs font-semibold">
              Need help choosing a plan? Chat directly with our Dhaka desk:
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <a
                href={safeExternalHref(
                  siteSettings.whatsapp_url,
                  DEFAULT_SITE_SETTINGS.whatsapp_url
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-inset theme-text-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
              >
                <MessageCircle
                  className="h-3.5 w-3.5 text-emerald-500"
                  aria-hidden="true"
                />
                WhatsApp Support
              </a>
              <a
                href={safeExternalHref(
                  siteSettings.telegram_url,
                  DEFAULT_SITE_SETTINGS.telegram_url
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="glass-inset theme-text-primary inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-transform duration-150 active:scale-[0.97]"
              >
                <Send
                  className="h-3.5 w-3.5 text-sky-500"
                  aria-hidden="true"
                />
                Telegram Desk
              </a>
            </div>
          </div>
        </GlassCard>
      </section>

      {/* How It Works & FAQ */}
      <HowItWorks />
      <FaqSection faqs={faqs} />
    </div>
  );
}

async function WhyUsLoader() {
  const { products, faqs, reviews, siteSettings } = await getStorefrontData();
  return (
    <WhyUsPageView
      products={products}
      faqs={faqs}
      siteSettings={siteSettings}
      hasReviews={reviews.length > 0}
    />
  );
}

export default function WhyUsPage() {
  return (
    <Suspense fallback={<WhyUsPageView />}>
      <WhyUsLoader />
    </Suspense>
  );
}
