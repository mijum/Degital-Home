import 'server-only';
import { cacheLife, cacheTag } from 'next/cache';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { connection, NextResponse } from 'next/server';
import {
  ADMIN_COOKIE_NAME,
  HOST_ADMIN_COOKIE_NAME,
  type AdminSessionPayload,
  verifyAdminSession,
} from '../../backend/lib/auth';
import {
  getCmsDataSource,
  readAdminCmsSnapshot,
  readPublicCmsSnapshot,
} from '../../backend/lib/cms-store';
import { findProductBySlug } from '@/data/products';
import type { CmsSnapshot, FaqItem, Product, Review, SiteSettings } from '@/types/store';

export const CMS_CACHE_TAGS = {
  all: 'cms-storefront',
  products: 'cms-products',
  reviews: 'cms-reviews',
  faqs: 'cms-faqs',
  settings: 'cms-settings',
} as const;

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

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token =
    cookieStore.get(HOST_ADMIN_COOKIE_NAME)?.value ??
    cookieStore.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminSession(token);
}

export type RequireAdminSessionResult =
  | { session: AdminSessionPayload; errorResponse?: never }
  | { session?: never; errorResponse: NextResponse };

export async function requireAdminSession(): Promise<RequireAdminSessionResult> {
  const session = await getAdminSession();
  if (!session) {
    return {
      errorResponse: NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      ),
    };
  }
  return { session };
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
