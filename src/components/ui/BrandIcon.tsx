import React from 'react';
import type { BrandIconKey } from '@/types/store';

export const BRAND_LOGO_SRC: Record<BrandIconKey, string> = {
  netflix: '/brands/netflix.svg',
  chatgpt: '/brands/chatgpt.svg',
  gemini: '/brands/gemini.svg',
  claude: '/brands/claude.svg',
  spotify: '/brands/spotify.svg',
  crunchyroll: '/brands/crunchyroll.svg',
  prime: '/brands/prime.svg',
};

export function getBrandLogoSrc(iconKey: BrandIconKey): string {
  return BRAND_LOGO_SRC[iconKey] ?? '/brands/netflix.svg';
}

interface BrandIconProps {
  iconKey: BrandIconKey;
  className?: string;
}

export function BrandIcon({ iconKey, className = 'w-7 h-7' }: BrandIconProps) {
  switch (iconKey) {
    case 'netflix':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={className}
          fill="none"
        >
          <path
            d="M6.5 3.5h3.2l4.8 13.5V3.5h3v17h-3.1L9.5 6.8v13.7h-3v-17Z"
            fill="currentColor"
          />
        </svg>
      );

    case 'chatgpt':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12 3.5a4.2 4.2 0 0 1 3.7 2.2l2.9 1.7a4.2 4.2 0 0 1 1.5 5.7l-.4.7a4.2 4.2 0 0 1-1.5 5.7l-2.9 1.7a4.2 4.2 0 0 1-5.8-1.5l-.4-.7a4.2 4.2 0 0 1-5.8-1.5l-1.7-2.9a4.2 4.2 0 0 1 1.5-5.7l.4-.7A4.2 4.2 0 0 1 5.4 5.7L8.3 4A4.2 4.2 0 0 1 12 3.5Z" />
          <path d="M9.5 10.5 12 9l2.5 1.5v3L12 15l-2.5-1.5v-3Z" />
        </svg>
      );

    case 'gemini':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={className}
          fill="currentColor"
        >
          <path d="M12 2.5c.6 5.1 4.4 8.9 9.5 9.5-5.1.6-8.9 4.4-9.5 9.5-.6-5.1-4.4-8.9-9.5-9.5 5.1-.6 8.9-4.4 9.5-9.5Z" />
        </svg>
      );

    case 'claude':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M7 4.2l10 15.6M17 4.2L7 19.8" />
        </svg>
      );

    case 'spotify':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
        >
          <path d="M5.5 9.2c4.4-1.3 9.7-1 13.5 1" />
          <path d="M6.8 13c3.5-1 7.8-.7 10.8.9" />
          <path d="M8.2 16.6c2.6-.7 5.7-.5 7.9.7" />
        </svg>
      );

    case 'crunchyroll':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={className}
          fill="currentColor"
        >
          <path d="M12 3.5a8.5 8.5 0 1 0 7.96 11.45 5.5 5.5 0 1 1-4.91-7.95 5.45 5.45 0 0 1 3.74 1.48A8.5 8.5 0 0 0 12 3.5Z" />
        </svg>
      );

    case 'prime':
      return (
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className={className}
          fill="none"
          stroke="currentColor"
          strokeWidth="2.1"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M4.5 13.5c4.2 3.2 10.2 3.3 14.5.3" />
          <path d="m16.5 12.2 3 1.4-1.2 3" />
          <path d="M8 8.5h3.2a2 2 0 0 1 0 4H8v-4Z" />
        </svg>
      );
  }
}
