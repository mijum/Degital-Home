import type { Product, Review } from '@/types/store';

/** Numbers shown next to reviews. Always computed from the CMS reviews, never typed in. */
export interface ReviewStats {
  count: number;
  verifiedCount: number;
  /** One decimal, e.g. "4.8"; null when there are no reviews, so callers show no rating at all. */
  average: string | null;
}

export function getReviewStats(reviews: readonly Review[]): ReviewStats {
  const count = reviews.length;
  const total = reviews.reduce((sum, review) => sum + review.rating, 0);
  return {
    count,
    verifiedCount: reviews.filter((review) => review.verified).length,
    average: count > 0 ? (total / count).toFixed(1) : null,
  };
}

/** Only reviews of this product: a rating on a product page must not borrow other products' reviews. */
export function getProductReviews(
  productSlug: string,
  reviews: readonly Review[]
): Review[] {
  return reviews.filter((review) => review.product_slug === productSlug);
}

/** "1 review", "9 reviews" */
export function formatReviewCount(count: number): string {
  return `${count} ${count === 1 ? 'review' : 'reviews'}`;
}

/** Plans a customer can buy right now, across all products. */
export function countPlans(products: readonly Product[]): number {
  return products.reduce((sum, product) => sum + product.variants.length, 0);
}
