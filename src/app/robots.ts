import type { MetadataRoute } from 'next';

function resolveCanonicalBaseUrl(): string {
  const raw =
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://digitalhome.bd';
  return raw.trim().replace(/\/+$/, '');
}

export default function robots(): MetadataRoute.Robots {
  const baseUrl = resolveCanonicalBaseUrl();

  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/'],
        disallow: [
          '/admin/',
          '/dashboard/',
          '/api/',
          '/checkout/',
          '/account/',
          '/auth/',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
