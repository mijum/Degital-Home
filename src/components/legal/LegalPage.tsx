import React from 'react';
import Link from 'next/link';
import { GlassCard } from '@/components/ui/GlassCard';

export const LEGAL_PAGES = [
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/terms', label: 'Terms of Service' },
  { href: '/refunds', label: 'Refunds & Warranty' },
] as const;

interface LegalPageProps {
  title: string;
  updated: string;
  intro: string;
  sections: { heading: string; points: string[] }[];
}

export function LegalPage({ title, updated, intro, sections }: LegalPageProps) {
  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
      <GlassCard tier="lg" className="rounded-3xl p-5 sm:p-8">
        <article className="relative z-10 space-y-6">
          <header className="theme-divider border-b pb-5">
            <h1 className="theme-text-primary text-2xl font-extrabold tracking-tight">{title}</h1>
            <p className="theme-text-muted mt-1 text-xs font-medium">Last updated: {updated}</p>
            <p className="theme-text-secondary mt-3 text-sm font-medium leading-relaxed">{intro}</p>
          </header>
          {sections.map((section) => (
            <section key={section.heading}>
              <h2 className="theme-text-primary text-base font-extrabold">{section.heading}</h2>
              <ul className="theme-text-secondary mt-2 list-disc space-y-1.5 pl-5 text-sm font-medium leading-relaxed">
                {section.points.map((point) => (
                  <li key={point}>{point}</li>
                ))}
              </ul>
            </section>
          ))}
          <nav aria-label="Legal pages" className="theme-divider flex flex-wrap gap-4 border-t pt-5">
            {LEGAL_PAGES.map((page) => (
              <Link
                key={page.href}
                href={page.href}
                className="theme-text-accent text-xs font-bold hover:underline"
              >
                {page.label}
              </Link>
            ))}
          </nav>
        </article>
      </GlassCard>
    </div>
  );
}
