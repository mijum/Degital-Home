import React from 'react';
import { Headphones, ShieldCheck, Zap } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import type { SiteSettings } from '@/types/store';

const BENEFIT_STYLES = [
  {
    icon: Zap,
    gradient: 'from-indigo-500 to-violet-600',
    glow: 'shadow-indigo-500/25',
    floatDelay: '',
  },
  {
    icon: ShieldCheck,
    gradient: 'from-emerald-400 to-teal-600',
    glow: 'shadow-emerald-500/25',
    floatDelay: 'glass-float-delay-1',
  },
  {
    icon: Headphones,
    gradient: 'from-sky-500 to-blue-600',
    glow: 'shadow-sky-500/25',
    floatDelay: 'glass-float-delay-2',
  },
];

const DEFAULT_BENEFITS = [
  {
    id: 'fast-delivery',
    title: 'Fast Delivery',
    description:
      'Instant delivery to your WhatsApp & Email within 10 minutes.',
    badge: 'Avg. 4 min activation',
  },
  {
    id: 'safe-secure',
    title: 'Safe & Secure',
    description:
      'Verified accounts with full-period replacement warranty.',
    badge: '100% Genuine Billing',
  },
  {
    id: 'active-support',
    title: '24/7 Active Support',
    description:
      'Direct local support on WhatsApp, Telegram & Facebook.',
    badge: 'Bangla & English Team',
  },
];

export function WhyChooseUs({ siteSettings }: { siteSettings?: SiteSettings }) {
  const cards =
    siteSettings?.why_choose_cards && siteSettings.why_choose_cards.length > 0
      ? siteSettings.why_choose_cards
      : DEFAULT_BENEFITS;

  return (
    <section
      id="why-us"
      className="mx-auto max-w-7xl scroll-mt-28 px-4 pt-16 sm:px-6 lg:pt-20"
    >
      <div className="mb-8 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <span className="glass-sm theme-text-accent inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider">
            Built for Bangladesh
          </span>
          <h2 className="theme-text-primary mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Why Choose {siteSettings?.site_name || 'Digital Home'}
          </h2>
        </div>
        <p className="theme-text-secondary max-w-md text-sm font-medium">
          Skip USD dual-currency card headaches—enjoy reliable subscriptions
          with instant bKash &amp; Nagad checkout.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {cards.map((benefit, idx) => {
          const style = BENEFIT_STYLES[idx % BENEFIT_STYLES.length];
          const Icon = style.icon;
          return (
            <div key={benefit.id} className="h-full">
              <GlassCard
                as="article"
                tier="md"
                floatClassName={`float-slow ${style.floatDelay}`}
                className="group flex h-full flex-col justify-between overflow-hidden rounded-[26px] p-6 transition-transform duration-200 ease-out hover:-translate-y-1.5 hover:[animation-play-state:paused] sm:p-7"
              >
                <div className="relative z-10">
                  <div className="mb-5 flex items-center justify-between">
                    <div
                      className={`glossy-medallion flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${style.gradient} text-white shadow-lg ${style.glow} transition-transform duration-250 group-hover:scale-105`}
                    >
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <span className="glass-sm theme-text-secondary rounded-full px-3 py-1 text-[11px] font-bold transition-transform duration-300 group-hover:scale-105">
                      {benefit.badge}
                    </span>
                  </div>

                  <h3 className="theme-text-primary text-lg font-extrabold">
                    {benefit.title}
                  </h3>
                  <p className="theme-text-secondary mt-2 text-sm font-medium leading-relaxed">
                    {benefit.description}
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
