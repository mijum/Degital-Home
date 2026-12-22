import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { getAdminSession } from '@backend/lib/admin-session';
import type { AdminSessionPayload } from '@backend/lib/auth';
import { CMS_CACHE_TAGS } from '@backend/lib/cms-cache-tags';
import {
  getCmsDataSource,
  readAdminCmsSnapshot,
  readPublicCmsSnapshot,
} from '@backend/lib/cms-store';
import { findProductBySlug } from '@/data/products';
import type { CmsSnapshot, FaqItem, Product, Review, SiteSettings } from '@/types/store';

// Defined in backend/; re-exported so existing `@/lib/cms` imports keep working.
export { CMS_CACHE_TAGS };
export {
  getAdminSession,
  requireAdminSession,
  type RequireAdminSessionResult,
} from '@backend/lib/admin-session';

export interface StorefrontData {
  source: 'supabase' | 'local';
  siteSettings: SiteSettings;
  products: Product[];
  reviews: Review[];
  faqs: FaqItem[];
}

export async function getStorefrontData(): Promise<StorefrontData> {
  'use cache';
  cacheLife('minutes');
  cacheTag(
    CMS_CACHE_TAGS.all,
    CMS_CACHE_TAGS.products,
    CMS_CACHE_TAGS.reviews,
    CMS_CACHE_TAGS.faqs,
    CMS_CACHE_TAGS.settings
  );

  const { data, source } = await readPublicCmsSnapshot();
  return {
    source,
    siteSettings: data.site_settings,
    products: data.products.filter((p) => p.is_active !== false),
    reviews: data.reviews,
    faqs: data.faqs.filter((f) => f.is_active !== false),
  };
}

export async function getProductBySlugFromCms(
  slug: string
): Promise<Product | undefined> {
  const { products } = await getStorefrontData();
  return findProductBySlug(slug, products);
}

export async function getAdminCmsData(): Promise<{
  data: CmsSnapshot;
  source: 'supabase' | 'local';
  session: AdminSessionPayload;
}> {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    redirect('/admin/login');
  }
  const { data, source } = await readAdminCmsSnapshot(
    session.supabaseAccessToken
  );
  return { data, source, session };
}

export { getCmsDataSource };
