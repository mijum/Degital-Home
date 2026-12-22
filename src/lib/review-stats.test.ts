import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildSeedSnapshot } from '@backend/lib/store/repository';
import { PRODUCTS } from '@/data/products';
import {
  countPlans,
  formatReviewCount,
  getProductReviews,
  getReviewStats,
} from '@/lib/review-stats';
import { buildProductDetailJsonLdGraph } from '@/lib/seo-jsonld';
import type { Review } from '@/types/store';

const netflix = PRODUCTS[0];
const realReview = (over: Partial<Review> = {}): Review => ({
  id: 'rev_test_1',
  customer_name: 'Test Buyer',
  initials: 'TB',
  city: 'Dhaka',
  rating: 4,
  plan_tag: 'Netflix',
  product_slug: netflix.slug,
  comment: 'Bought it, works.',
  verified: true,
  avatar_gradient: 'from-indigo-500 to-violet-600',
  created_at: '2026-12-01T00:00:00Z',
  ...over,
});
const productNode = (reviews: Review[]) =>
  buildProductDetailJsonLdGraph({ product: netflix, reviews })['@graph'][1] as {
    aggregateRating?: { ratingValue: string; reviewCount: string };
    review?: unknown[];
  };

describe('Review stats are computed from real reviews', () => {
  it('averages the ratings and counts reviews, and gives no average without reviews', () => {
    const stats = getReviewStats([realReview(), realReview({ rating: 5, verified: false }), realReview({ rating: 5 })]);
    assert.deepEqual(stats, { count: 3, verifiedCount: 2, average: '4.7' });
    assert.deepEqual(getReviewStats([]), { count: 0, verifiedCount: 0, average: null });
    assert.equal(formatReviewCount(1), '1 review');
    assert.equal(formatReviewCount(9), '9 reviews');
    assert.equal(countPlans(PRODUCTS), PRODUCTS.flatMap((p) => p.variants).length);
  });

  it('counts only the reviews of the product being shown', () => {
    const reviews = [realReview(), realReview({ product_slug: 'spotify-premium' }), realReview({ product_slug: '' })];
    assert.equal(getProductReviews(netflix.slug, reviews).length, 1);
    assert.equal(productNode(reviews).aggregateRating?.reviewCount, '1');
    assert.equal(productNode(reviews).aggregateRating?.ratingValue, '4.0');
  });

  it('omits AggregateRating and Review markup when a product has no reviews', () => {
    const node = productNode([]);
    assert.equal('aggregateRating' in node, false);
    assert.equal('review' in node, false);
  });

  it('starts a new or reset shop without any reviews or orders', () => {
    assert.deepEqual(buildSeedSnapshot().reviews, []);
    assert.deepEqual(buildSeedSnapshot().orders, []);
  });
});
