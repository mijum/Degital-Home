'use client';

import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Headphones, ShieldCheck, Zap } from 'lucide-react';

const BENEFITS = [
  {
    id: 'fast-delivery',
    title: 'Fast Delivery',
    description:
      'Instant delivery to your WhatsApp & Email within 10 minutes.',
    badge: 'Avg. 4 min activation',
    icon: Zap,
    gradient: 'from-indigo-500 to-violet-600',
    glow: 'shadow-indigo-500/25',
    floatDelay: '',
  },
  {
    id: 'safe-secure',
    title: 'Safe & Secure',
    description:
      'Verified accounts with full-period replacement warranty.',
    badge: '100% Genuine Billing',
    icon: ShieldCheck,
    gradient: 'from-emerald-400 to-teal-600',
    glow: 'shadow-emerald-500/25',
    floatDelay: 'glass-float-delay-1',
  },
  {
    id: 'active-support',
    title: '24/7 Active Support',
    description:
      'Direct local support on WhatsApp, Telegram & Facebook.',
    badge: 'Bangla & English Team',
    icon: Headphones,
    gradient: 'from-sky-500 to-blue-600',
    glow: 'shadow-sky-500/25',
    floatDelay: 'glass-float-delay-2',
  },
];

export function WhyChooseUs() {
  const shouldReduceMotion = useReducedMotion();

  return (
    <section
      id="why-us"
      className="mx-auto max-w-7xl scroll-mt-28 px-4 pt-16 sm:px-6 lg:pt-20"
    >
      <div className="mb-8 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <span className="glass-pill theme-text-accent inline-flex items-center rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider">
            Built for Bangladesh
          </span>
          <h2 className="theme-text-primary mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Why Choose Digital Home
          </h2>
        </div>
        <p className="theme-text-secondary max-w-md text-sm font-medium">
          Skip USD dual-currency card headaches—enjoy reliable subscriptions
          with instant bKash &amp; Nagad checkout.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        {BENEFITS.map((benefit, index) => {
          const Icon = benefit.icon;
          return (
            <motion.article
              key={benefit.id}
              initial={shouldReduceMotion ? false : { opacity: 0.9, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.1 }}
              transition={{ duration: 0.4, delay: index * 0.07 }}
              className={`glass-card glass-float ${benefit.floatDelay} group flex flex-col justify-between rounded-3xl p-6 hover:-translate-y-1.5 sm:p-7`}
            >
              <div>
                <div className="mb-5 flex items-center justify-between">
                  <div
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br ${benefit.gradient} text-white shadow-lg ${benefit.glow} transition-transform duration-300 group-hover:scale-105`}
                  >
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <span className="glass-pill theme-text-secondary rounded-full px-3 py-1 text-[11px] font-bold">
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
            </motion.article>
          );
        })}
      </div>
    </section>
  );
}
