/**
 * Next.js cache tags for CMS data. The storefront's cached reads tag themselves with these
 * (`src/lib/cms.ts`), and admin writes expire them (`backend/services/cms-revalidation.ts`).
 * This file is the only definition; `src/lib/cms.ts` re-exports it.
 */
export const CMS_CACHE_TAGS = {
  all: 'cms-storefront',
  products: 'cms-products',
  reviews: 'cms-reviews',
  faqs: 'cms-faqs',
  settings: 'cms-settings',
} as const;

export type CmsCacheTag = (typeof CMS_CACHE_TAGS)[keyof typeof CMS_CACHE_TAGS];
