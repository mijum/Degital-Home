import 'server-only';
import { revalidatePath, revalidateTag } from 'next/cache';
import { CMS_CACHE_TAGS } from '@backend/lib/cms-cache-tags';

/**
 * Cache invalidation after CMS writes. Each function is the exact set of tags and paths the
 * matching API route revalidated before the logic moved into `backend/`, in the same order.
 */

const expireNow = { expire: 0 } as const;

/** POST /api/admin/cache: every CMS tag and every storefront page. */
export function purgeStorefrontCache() {
  revalidateTag(CMS_CACHE_TAGS.all, expireNow);
  revalidateTag(CMS_CACHE_TAGS.products, expireNow);
  revalidateTag(CMS_CACHE_TAGS.reviews, expireNow);
  revalidateTag(CMS_CACHE_TAGS.faqs, expireNow);
  revalidateTag(CMS_CACHE_TAGS.settings, expireNow);

  revalidatePath('/');
  revalidatePath('/', 'layout');
  revalidatePath('/products');
  revalidatePath('/why-us');
  revalidatePath('/reviews');
}

/** Reset to demo data or restore a backup: the whole snapshot changed. */
export function revalidateAfterSnapshotReplace() {
  revalidateTag(CMS_CACHE_TAGS.all, expireNow);
  revalidateTag(CMS_CACHE_TAGS.products, expireNow);
  revalidateTag(CMS_CACHE_TAGS.reviews, expireNow);
  revalidateTag(CMS_CACHE_TAGS.faqs, expireNow);
  revalidateTag(CMS_CACHE_TAGS.settings, expireNow);
  revalidatePath('/', 'layout');
  revalidatePath('/products');
  revalidatePath('/why-us');
  revalidatePath('/reviews');
}

/** A product was created, edited or deleted. Pass its slug to refresh its own page too. */
export function revalidateProduct(slug?: string) {
  revalidateTag(CMS_CACHE_TAGS.products, expireNow);
  revalidateTag(CMS_CACHE_TAGS.all, expireNow);
  revalidatePath('/');
  revalidatePath('/', 'layout');
  revalidatePath('/products');
  if (slug !== undefined) {
    revalidatePath(`/products/${slug}`);
  }
}

/** Products were reordered or bulk-updated. */
export function revalidateProductList() {
  revalidateTag(CMS_CACHE_TAGS.products, expireNow);
  revalidateTag(CMS_CACHE_TAGS.all, expireNow);
  revalidatePath('/', 'layout');
  revalidatePath('/products');
}

export function revalidateReviews() {
  revalidateTag(CMS_CACHE_TAGS.reviews, expireNow);
  revalidateTag(CMS_CACHE_TAGS.all, expireNow);
  revalidatePath('/');
  revalidatePath('/', 'layout');
  revalidatePath('/reviews');
}

export function revalidateFaqs() {
  revalidateTag(CMS_CACHE_TAGS.faqs, expireNow);
  revalidateTag(CMS_CACHE_TAGS.all, expireNow);
  revalidatePath('/');
  revalidatePath('/', 'layout');
  revalidatePath('/why-us');
}

export function revalidateSiteSettings() {
  revalidateTag(CMS_CACHE_TAGS.settings, expireNow);
  revalidateTag(CMS_CACHE_TAGS.all, expireNow);
  revalidatePath('/');
  revalidatePath('/', 'layout');
  revalidatePath('/why-us');
}

export function revalidateCoupons() {
  revalidateTag(CMS_CACHE_TAGS.all, expireNow);
  revalidatePath('/admin/coupons');
  revalidatePath('/admin');
}

export function revalidateAdminOrders() {
  revalidatePath('/admin');
  revalidatePath('/admin/orders');
}
