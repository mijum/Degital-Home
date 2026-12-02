import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRelativeMouseCoords,
  computeVariantSavings,
  filterSpotlightProducts,
  formatDurationShortTag,
  getAccessTypeComparison,
  getContrastingComparisonPair,
  splitBdtPriceTokens,
} from './liquid-glass';
import { PRODUCTS } from '../data/products';

test('computeRelativeMouseCoords clamps coordinates within bounding box', () => {
  const coords = computeRelativeMouseCoords(250, 140, {
    left: 100,
    top: 100,
    width: 300,
    height: 200,
  });
  assert.equal(coords.x, 150);
  assert.equal(coords.y, 40);
  assert.equal(coords.xPercent, 50);
  assert.equal(coords.yPercent, 20);

  const clamped = computeRelativeMouseCoords(10, 500, {
    left: 100,
    top: 100,
    width: 300,
    height: 200,
  });
  assert.equal(clamped.x, 0);
  assert.equal(clamped.y, 200);
});

test('computeVariantSavings calculates percentage savings and multi-month flags', () => {
  const threeMonthNetflix = computeVariantSavings({
    price_bdt: 990,
    original_price_bdt: 1350,
    duration_months: 3,
    badge: 'Save ৳60',
  });
  assert.equal(threeMonthNetflix.amountSavedBdt, 360);
  assert.equal(threeMonthNetflix.percentSaved, 27);
  assert.equal(threeMonthNetflix.isMultiMonth, true);
  assert.equal(threeMonthNetflix.saveBadgeText, 'Save 27%');

  const noOriginal = computeVariantSavings({
    price_bdt: 500,
    duration_months: 1,
    badge: 'Starter',
  });
  assert.equal(noOriginal.percentSaved, 0);
  assert.equal(noOriginal.isMultiMonth, false);
  assert.equal(noOriginal.saveBadgeText, 'Starter');
});

test('formatDurationShortTag returns compact 1M, 3M, 6M, 1Y labels', () => {
  assert.equal(formatDurationShortTag(1), '1M');
  assert.equal(formatDurationShortTag(3), '3M');
  assert.equal(formatDurationShortTag(6), '6M');
  assert.equal(formatDurationShortTag(12), '1Y');
});

test('splitBdtPriceTokens splits BDT formatted string into stable right-anchored digit tokens', () => {
  const tokens = splitBdtPriceTokens(1290);
  assert.equal(tokens[0].char, '৳');
  assert.equal(tokens[0].id, 'currency-bdt');
  assert.equal(tokens[0].isDigit, false);
  assert.equal(tokens.map((t) => t.char).join(''), '৳1,290');
  assert.ok(tokens.some((t) => t.isDigit));
});

test('getAccessTypeComparison and getContrastingComparisonPair return Shared vs Personal specs', () => {
  const shared = getAccessTypeComparison('Shared Profile');
  assert.match(shared.pinSecurity, /PIN/i);

  const pair = getContrastingComparisonPair([
    'Shared Profile',
    'Private Account',
  ]);
  assert.equal(pair[0].deliveryType, 'Shared Profile');
  assert.equal(pair[1].deliveryType, 'Private Account');
});

test('filterSpotlightProducts ranks matching subscriptions by name, category, and features', () => {
  const all = filterSpotlightProducts(PRODUCTS, '');
  assert.equal(all.length, PRODUCTS.length);

  const aiResults = filterSpotlightProducts(PRODUCTS, 'claude');
  assert.equal(aiResults[0]?.slug, 'claude-pro');

  const storageResults = filterSpotlightProducts(PRODUCTS, '2TB');
  assert.equal(storageResults[0]?.slug, 'google-one-gemini-advanced');
});
