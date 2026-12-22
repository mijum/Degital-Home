import Link from 'next/link';
import { MessageCircle, Send, ShieldCheck } from 'lucide-react';
import { BrandMark } from '@/components/ui/BrandMark';
import { LEGAL_PAGES } from '@/components/legal/LegalPage';
import { DEFAULT_SITE_SETTINGS, PRODUCTS, formatBDT } from '@/data/products';
import { safeExternalHref } from '@/lib/url';
import type { Product, SiteSettings } from '@/types/store';

interface FooterProps {
  siteSettings?: SiteSettings;
  products?: Product[];
}

export function Footer({ siteSettings, products }: FooterProps) {
  const settings = siteSettings ?? DEFAULT_SITE_SETTINGS;
  const catalog = products && products.length > 0 ? products : PRODUCTS;
  const popularLinks = catalog.slice(0, 5);

  return (
    <footer className="mx-auto w-full max-w-7xl px-4 pb-24 pt-6 sm:px-6">
      <div className="glass-card glass-float rounded-[28px] p-6 sm:p-9">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-4">
          {/* Column 1: Brand */}
          <div className="space-y-3">
            <Link
              href="/"
              prefetch={true}
              className="group inline-flex items-center gap-2.5 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
            >
              <span className="glossy-medallion float-gentle flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-indigo-500 via-violet-600 to-cyan-500 text-white shadow-md shadow-indigo-500/25 transition-transform duration-250 group-hover:scale-105">
                {settings.logo_url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={settings.logo_url}
                    alt={settings.site_name || 'Digital Home'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <BrandMark className="h-5 w-5" />
                )}
              </span>
              <span className="theme-text-primary text-base font-extrabold tracking-tight">
                {settings.site_name || (
                  <>
                    Digital <span className="theme-text-accent">Home</span>
                  </>
                )}
              </span>
            </Link>
            <p className="theme-text-secondary text-xs font-medium leading-relaxed">
              {settings.footer_about ||
                "Bangladesh's trusted liquid-glass digital subscription hub. Genuine streaming & AI plans delivered in minutes with full-term replacement protection."}
            </p>
            <div className="float-gentle glass-float-delay-1 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-500 ring-1 ring-emerald-500/30 hover:[animation-play-state:paused]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Full-Term Replacement Warranty</span>
            </div>
          </div>

          {/* Column 2: Quick Navigation */}
          <div>
            <h2 className="theme-text-primary text-xs font-extrabold uppercase tracking-wider">
              Explore
            </h2>
            <ul className="theme-text-secondary mt-3 space-y-2 text-xs font-semibold">
              <li>
                <Link
                  href="/"
                  prefetch={true}
                  className="inline-block transition hover:text-indigo-500 active:scale-[0.97]"
                >
                  Home
                </Link>
              </li>
              <li>
                <Link
                  href="/products"
                  prefetch={true}
                  className="inline-block transition hover:text-indigo-500 active:scale-[0.97]"
                >
                  All Subscriptions
                </Link>
              </li>
              <li>
                <Link
                  href="/why-us"
                  prefetch={true}
                  className="inline-block transition hover:text-indigo-500 active:scale-[0.97]"
                >
                  Why Choose Us
                </Link>
              </li>
              <li>
                <Link
                  href="/reviews"
                  prefetch={true}
                  className="inline-block transition hover:text-indigo-500 active:scale-[0.97]"
                >
                  Customer Reviews
                </Link>
              </li>
              <li>
                <Link
                  href="/#how-it-works"
                  prefetch={true}
                  className="inline-block transition hover:text-indigo-500 active:scale-[0.97]"
                >
                  How It Works
                </Link>
              </li>
              <li>
                <Link
                  href="/#faq"
                  prefetch={true}
                  className="inline-block transition hover:text-indigo-500 active:scale-[0.97]"
                >
                  FAQ &amp; Warranty
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Popular Plans */}
          <div>
            <h2 className="theme-text-primary text-xs font-extrabold uppercase tracking-wider">
              Popular Plans
            </h2>
            <ul className="theme-text-secondary mt-3 space-y-2 text-xs font-semibold">
              {popularLinks.map((plan) => (
                <li key={plan.id}>
                  <Link
                    href={`/products/${plan.slug}`}
                    prefetch={true}
                    className="inline-block transition hover:text-indigo-500 active:scale-[0.97]"
                  >
                    {plan.name} · {formatBDT(plan.starting_price_bdt)}/mo
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Payments & Direct Support */}
          <div className="space-y-4">
            <div>
              <h2 className="theme-text-primary text-xs font-extrabold uppercase tracking-wider">
                Local Payments (BDT ৳)
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-pink-600">
                  <span className="h-1.5 w-1.5 rounded-full bg-pink-500" />
                  bKash
                </span>
                <span className="glass-pill inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-extrabold text-orange-500">
                  <span className="h-1.5 w-1.5 rounded-full bg-orange-500" />
                  Nagad
                </span>
                <span className="glass-pill theme-text-secondary inline-flex items-center rounded-full px-3 py-1 text-[11px] font-bold">
                  Rocket
                </span>
              </div>
            </div>

            <div>
              <h2 className="theme-text-primary text-xs font-extrabold uppercase tracking-wider">
                24/7 Dhaka Support
              </h2>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <a
                  href={safeExternalHref(
                    settings.whatsapp_url,
                    DEFAULT_SITE_SETTINGS.whatsapp_url
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-inset theme-text-primary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  <MessageCircle
                    className="h-3.5 w-3.5 text-emerald-500"
                    aria-hidden="true"
                  />
                  WhatsApp
                </a>
                <a
                  href={safeExternalHref(
                    settings.telegram_url,
                    DEFAULT_SITE_SETTINGS.telegram_url
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-inset theme-text-primary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  <Send
                    className="h-3.5 w-3.5 text-sky-500"
                    aria-hidden="true"
                  />
                  Telegram
                </a>
                <a
                  href={safeExternalHref(
                    settings.facebook_url,
                    DEFAULT_SITE_SETTINGS.facebook_url
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="glass-inset theme-text-primary inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[11px] font-bold transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.97]"
                >
                  <MessageCircle
                    className="h-3.5 w-3.5 text-blue-500"
                    aria-hidden="true"
                  />
                  Facebook
                </a>
              </div>
              <p className="theme-text-muted mt-2 text-[10px] font-medium">
                bKash: {settings.bkash_number} · Nagad: {settings.nagad_number}
              </p>
            </div>
          </div>
        </div>

        <div className="theme-divider mt-7 flex flex-col items-center justify-between gap-2 border-t pt-5 text-center sm:flex-row sm:text-left">
          <p className="theme-text-muted text-xs font-medium">
            {settings.footer_copyright ||
              '© 2026 Digital Home Bangladesh. All rights reserved.'}
          </p>
          <nav aria-label="Legal" className="flex flex-wrap justify-center gap-x-4 gap-y-1">
            {LEGAL_PAGES.map((page) => (
              <Link
                key={page.href}
                href={page.href}
                className="theme-text-secondary text-xs font-semibold transition hover:text-indigo-500"
              >
                {page.label}
              </Link>
            ))}
          </nav>
          <p className="theme-text-muted text-xs font-medium">
            Instant WhatsApp &amp; Email delivery across all 64 districts
          </p>
        </div>
      </div>
    </footer>
  );
}
