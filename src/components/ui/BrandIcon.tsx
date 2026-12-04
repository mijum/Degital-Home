import React from 'react';
import Image from 'next/image';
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

export const DEFAULT_PRODUCT_BANNER_SRC: Record<BrandIconKey, string> = {
  netflix: '/products/netflix-banner.png',
  chatgpt: '/products/chatgpt-banner.png',
  gemini: '/products/gemini-banner.png',
  claude: '/products/claude-banner.png',
  spotify: '/products/spotify-banner.png',
  crunchyroll: '/products/crunchyroll-banner.png',
  prime: '/products/prime-banner.png',
};

export function getBrandLogoSrc(
  iconKey: BrandIconKey,
  customIconUrl?: string
): string {
  const trimmed = customIconUrl?.trim();
  if (trimmed) return trimmed;
  return BRAND_LOGO_SRC[iconKey] ?? '/brands/netflix.svg';
}

export function getProductBannerSrc(
  iconKey: BrandIconKey,
  customThumbnailUrl?: string
): string {
  const trimmed = customThumbnailUrl?.trim();
  if (trimmed) return trimmed;
  return DEFAULT_PRODUCT_BANNER_SRC[iconKey] ?? '/products/netflix-banner.png';
}

interface ProductIconImageProps {
  iconKey: BrandIconKey;
  iconUrl?: string;
  alt: string;
  width?: number;
  height?: number;
  className?: string;
  priority?: boolean;
}

export function ProductIconImage({
  iconKey,
  iconUrl,
  alt,
  width = 28,
  height = 28,
  className = 'h-7 w-7',
  priority = false,
}: ProductIconImageProps) {
  const trimmed = iconUrl?.trim();
  if (trimmed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={trimmed}
        alt={alt}
        className={`${className} rounded-lg object-contain`}
      />
    );
  }

  return (
    <Image
      src={getBrandLogoSrc(iconKey)}
      alt={alt}
      width={width}
      height={height}
      priority={priority}
      className={`${className} object-contain`}
    />
  );
}

interface ProductBannerImageProps {
  iconKey: BrandIconKey;
  thumbnailUrl?: string;
  alt: string;
  sizes?: string;
  priority?: boolean;
  className?: string;
}

export function ProductBannerImage({
  iconKey,
  thumbnailUrl,
  alt,
  sizes = '(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 420px',
  priority = false,
  className = '',
}: ProductBannerImageProps) {
  const src = getProductBannerSrc(iconKey, thumbnailUrl);
  const isLocalPublicAsset = src.startsWith('/products/') || src.startsWith('/brands/');

  if (isLocalPublicAsset) {
    return (
      <Image
        src={src}
        alt={alt}
        fill
        sizes={sizes}
        priority={priority}
        className={`object-cover ${className}`}
      />
    );
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

interface BrandIconProps {
  iconKey: BrandIconKey;
  iconUrl?: string;
  alt?: string;
  className?: string;
}

export function BrandIcon({
  iconKey,
  iconUrl,
  alt = '',
  className = 'w-7 h-7',
}: BrandIconProps) {
  const src = getBrandLogoSrc(iconKey, iconUrl);
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt={alt}
      aria-hidden={alt === ''}
      className={`${className} rounded-lg object-contain`}
    />
  );
}
