'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import type { SiteSettings } from '@/types/store';

export function AnnouncementBanner({
  siteSettings,
}: {
  siteSettings?: SiteSettings;
}) {
  const [dismissed, setDismissed] = useState(false);

  if (
    dismissed ||
    !siteSettings?.announcement_enabled ||
    !siteSettings.announcement_text?.trim()
  ) {
    return null;
  }

  const href = siteSettings.announcement_link?.trim() || '/products';
  const isExternal = href.startsWith('https://');

  return (
    <div className="print:hidden mx-auto max-w-7xl px-3 pt-2 sm:px-6">
      <div className="glass-sm flex items-center justify-between gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold">
        <div className="flex min-w-0 flex-1 items-center justify-center gap-2">
          <Sparkles
            className="theme-text-accent h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          {isExternal ? (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="theme-text-primary inline-flex min-w-0 items-center gap-1.5 truncate hover:underline"
            >
              <span className="truncate">{siteSettings.announcement_text}</span>
              <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <Link
              href={href}
              prefetch={true}
              className="theme-text-primary inline-flex min-w-0 items-center gap-1.5 truncate hover:underline"
            >
              <span className="truncate">{siteSettings.announcement_text}</span>
              <ArrowRight className="h-3 w-3 shrink-0" aria-hidden="true" />
            </Link>
          )}
        </div>
        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss announcement"
          className="theme-text-muted flex h-6 w-6 shrink-0 items-center justify-center rounded-full hover:bg-slate-500/15"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
