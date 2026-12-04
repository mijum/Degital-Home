'use client';

import React, { useRef, useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { DEFAULT_FAQS } from '@/data/products';
import type { FaqItem } from '@/types/store';

interface FaqSectionProps {
  faqs?: FaqItem[];
}

const FLOAT_DELAYS = [
  '',
  'glass-float-delay-1',
  'glass-float-delay-2',
  'glass-float-delay-3',
];

export function FaqSection({ faqs = DEFAULT_FAQS }: FaqSectionProps) {
  const items = faqs.length > 0 ? faqs : DEFAULT_FAQS;
  const containerRef = useRef<HTMLDivElement>(null);
  const [allExpanded, setAllExpanded] = useState(false);

  const syncExpandedState = () => {
    const root = containerRef.current;
    if (!root) return;
    const items = Array.from(root.querySelectorAll('details'));
    setAllExpanded(items.length > 0 && items.every((el) => el.open));
  };

  const handleToggleAll = () => {
    const root = containerRef.current;
    if (!root) return;
    const nextOpen = !allExpanded;
    for (const el of root.querySelectorAll('details')) {
      el.open = nextOpen;
    }
    setAllExpanded(nextOpen);
  };

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="mx-auto max-w-5xl scroll-mt-28 px-4 pb-16 pt-4 sm:px-6 lg:pt-8"
    >
      <div className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <span className="glass-sm theme-text-accent float-gentle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wider">
            <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Got Questions?
          </span>
          <h2
            id="faq-heading"
            className="theme-text-primary mt-3 text-2xl font-extrabold tracking-tight sm:text-3xl"
          >
            Frequently Asked Questions
          </h2>
        </div>

        <button
          type="button"
          onClick={handleToggleAll}
          aria-expanded={allExpanded}
          className="glass-sm theme-text-secondary inline-flex h-9 items-center rounded-full px-4 text-xs font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
        >
          {allExpanded ? 'Collapse all' : 'Expand all'}
        </button>
      </div>

      <div ref={containerRef} className="space-y-3.5">
        {items.map((faq, idx) => (
          <details
            key={faq.id}
            open={idx === 0}
            onToggle={syncExpandedState}
            className={`faq-item glass-md glass-card glass-grain float-gentle ${FLOAT_DELAYS[idx % FLOAT_DELAYS.length]} overflow-hidden transition-transform duration-300 ease-out hover:-translate-y-1 hover:[animation-play-state:paused]`}
          >
            <summary className="faq-summary flex cursor-pointer items-center gap-3 px-5 py-4 sm:px-6 sm:py-5">
              <ChevronDown
                className="faq-chevron theme-text-accent h-4 w-4 shrink-0"
                aria-hidden="true"
              />
              <span className="theme-text-primary text-sm font-extrabold sm:text-base">
                {faq.question}
              </span>
            </summary>
            <div className="theme-divider border-t px-5 pb-5 pt-3.5 sm:px-6">
              <p className="theme-text-secondary pl-7 text-xs font-medium leading-relaxed sm:text-sm">
                {faq.answer}
              </p>
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
