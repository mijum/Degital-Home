'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CreditCard, Layers, Sparkles } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';

const STEPS = [
  {
    step: '01',
    title: '01. Choose Plan',
    description:
      'Pick Netflix, ChatGPT Plus, Claude Pro, Gemini AI, Spotify, Crunchyroll, or Prime Video and select your preferred duration.',
    badge: 'Shared & Private Tiers',
    icon: Layers,
    gradient: 'from-indigo-500 to-violet-600',
    glow: 'shadow-indigo-500/25',
    delay: '',
  },
  {
    step: '02',
    title: '02. Pay via bKash or Nagad',
    description:
      'Complete checkout in BDT ৳ using bKash or Nagad Send Money—no international dual-currency card or extra fee needed.',
    badge: '0% Extra Gateway Fee',
    icon: CreditCard,
    gradient: 'from-pink-500 to-rose-600',
    glow: 'shadow-rose-500/25',
    delay: 'glass-float-delay-1',
  },
  {
    step: '03',
    title: '03. Instant Delivery & Warranty',
    description:
      'Get verified login credentials or official email invites on WhatsApp & Email in 2–10 minutes with full-period warranty.',
    badge: '24/7 Replacement Desk',
    icon: Sparkles,
    gradient: 'from-emerald-400 to-teal-600',
    glow: 'shadow-emerald-500/25',
    delay: 'glass-float-delay-2',
  },
];

export function HowItWorks() {
  const shouldReduceMotion = useReducedMotion();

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
        {STEPS.map((item, idx) => {
          const Icon = item.icon;
          return (
            <motion.div
              key={item.step}
              initial={shouldReduceMotion ? false : { opacity: 0.92, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.15 }}
              transition={{
                type: 'spring',
                stiffness: 260,
                damping: 24,
                delay: idx * 0.08,
              }}
              className="h-full"
            >
              <GlassCard
                as="article"
                tier="md"
                floatClassName={`glass-float ${item.delay}`}
                className="group flex h-full flex-col justify-between overflow-hidden rounded-3xl p-6 hover:-translate-y-1.5 sm:p-7"
              >
                <div className="relative z-10">
                  <div className="mb-5 flex items-center justify-between gap-3">
                    <div
                      className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br ${item.gradient} text-white shadow-lg ${item.glow} transition-transform duration-300 group-hover:scale-105`}
                    >
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </div>
                    <span className="glass-sm theme-text-secondary rounded-full px-3 py-1 text-[11px] font-bold">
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
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}
