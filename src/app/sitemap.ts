import type { MetadataRoute } from 'next';
import { cacheLife } from 'next/cache';
import { getStorefrontData } from '@/lib/cms';

function resolveCanonicalBaseUrl(): string {
  const raw =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://digitalhome.bd';
  return raw.trim().replace(/\/+$/, '');
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  'use cache';
  cacheLife('hours');

  const baseUrl = resolveCanonicalBaseUrl();
  const { products } = await getStorefrontData();
  const lastModified = new Date('2026-12-08T00:00:00.000Z');

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: `${baseUrl}/`,
      lastModified,
      changeFrequency: 'daily',
      priority: 1.0,
    },
    {
      url: `${baseUrl}/products`,
      lastModified,
      changeFrequency: 'daily',
      priority: 0.9,
    },
    {
      url: `${baseUrl}/why-us`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${baseUrl}/reviews`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    ...['/privacy', '/terms', '/refunds'].map((path) => ({
      url: `${baseUrl}${path}`,
      lastModified: new Date('2026-12-22T00:00:00.000Z'),
      changeFrequency: 'yearly' as const,
      priority: 0.3,
    })),
  ];

  const productRoutes: MetadataRoute.Sitemap = products
    .filter((p) => p.is_active !== false)
    .map((product) => ({
      url: `${baseUrl}/products/${encodeURIComponent(product.slug)}`,
      lastModified,
      changeFrequency: 'weekly' as const,
      priority: 0.85,
    }));

  return [...staticRoutes, ...productRoutes];
}
