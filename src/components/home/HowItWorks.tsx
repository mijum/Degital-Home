import React from 'react';
import { CreditCard, Layers, Sparkles } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import type { SiteSettings } from '@/types/store';

const STEP_STYLES = [
  {
    icon: Layers,
    gradient: 'from-indigo-500 to-violet-600',
    glow: 'shadow-indigo-500/25',
    delay: '',
  },
  {
    icon: CreditCard,
    gradient: 'from-pink-500 to-rose-600',
    glow: 'shadow-rose-500/25',
    delay: 'glass-float-delay-1',
  },
  {
    icon: Sparkles,
    gradient: 'from-emerald-400 to-teal-600',
    glow: 'shadow-emerald-500/25',
    delay: 'glass-float-delay-2',
  },
];

const DEFAULT_STEPS = [
  {
    step: '01',
    title: '01. Choose Plan',
    description:
      'Pick Netflix, ChatGPT Plus, Claude Pro, Gemini AI, Spotify, Crunchyroll, or Prime Video and select your preferred duration.',
    badge: 'Shared & Private Tiers',
  },
  {
    step: '02',
    title: '02. Pay via bKash or Nagad',
    description:
      'Complete checkout in BDT ৳ using bKash or Nagad Send Money—no international dual-currency card or extra fee needed.',
    badge: '0% Extra Gateway Fee',
  },
  {
    step: '03',
    title: '03. Instant Delivery & Warranty',
    description:
      'Get verified login credentials or official email invites on WhatsApp & Email in 2–10 minutes with full-period warranty.',
    badge: '24/7 Replacement Desk',
  },
];

export function HowItWorks({ siteSettings }: { siteSettings?: SiteSettings }) {
  const steps =
    siteSettings?.how_it_works_steps &&
    siteSettings.how_it_works_steps.length > 0
      ? siteSettings.how_it_works_steps
      : DEFAULT_STEPS;

  return (
    <section
      id="how-it-works"
      aria-labelledby="how-it-works-heading"
      className="mx-auto max-w-7xl scroll-mt-28 px-4 pt-16 sm:px-6 lg:pt-20"
    >
      <div className="mb-8 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <span className="glass-sm theme-text-accent inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider">
            3 Simple Steps
          </span>
          <h2
            id="how-it-works-heading"
            className="theme-text-primary mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl"
          >
            How It Works
          </h2>
        </div>
        <p className="theme-text-secondary max-w-md text-sm font-medium">
          From picking your subscription to streaming or prompting—ready in
          minutes anywhere in Bangladesh.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {steps.map((item, idx) => {
          const style = STEP_STYLES[idx % STEP_STYLES.length];
          const Icon = style.icon;
          return (
            <div key={item.step} className="h-full">
              <GlassCard
                as="article"
                tier="md"
                floatClassName={`float-slow ${style.delay}`}
                className="group flex h-full flex-col justify-between overflow-hidden rounded-[26px] p-6 transition-transform duration-200 ease-out hover:-translate-y-1.5 hover:[animation-play-state:paused] sm:p-7"
              >
                <div className="relative z-10">
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <div
                      className={`glossy-medallion flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${style.gradient} text-white shadow-lg ${style.glow} transition-transform duration-250 group-hover:scale-105`}
                    >
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <span className="glass-sm theme-text-secondary rounded-full px-3 py-1 text-[11px] font-bold transition-transform duration-300 group-hover:scale-105">
                      {item.badge}
                    </span>
                  </div>

                  <h3 className="theme-text-primary text-lg font-extrabold">
                    {item.title}
                  </h3>
                  <p className="theme-text-secondary mt-2 text-sm font-medium leading-relaxed">
                    {item.description}
                  </p>
                </div>
              </GlassCard>
            </div>
          );
        })}
      </div>
    </section>
  );
}
