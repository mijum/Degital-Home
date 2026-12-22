import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_BUNDLE_RUNWAY } from '@/data/bundle-runway';
import { DEFAULT_SITE_SETTINGS, PRODUCTS } from '@/data/products';
import type { BundleRunwaySettings } from '@/types/store';
import { sanitizeBundleRunway, validateBundleRunwayInput } from './runway';
import { sanitizeSiteSettings, validateSiteSettingsInput } from './settings';

const clone = (): BundleRunwaySettings => structuredClone(DEFAULT_BUNDLE_RUNWAY);
const errorFor = (change: (runway: BundleRunwaySettings) => void) => {
  const runway = clone();
  change(runway);
  const result = validateBundleRunwayInput(runway);
  return result.ok ? 'accepted' : result.error;
};

describe('Bundle Runway settings', () => {
  it('ships defaults that are valid and only use real products', () => {
    assert.deepEqual(validateBundleRunwayInput(clone()), { ok: true, data: DEFAULT_BUNDLE_RUNWAY });
    const ids = new Set(PRODUCTS.map((p) => p.id));
    for (const setup of DEFAULT_BUNDLE_RUNWAY.setups) {
      assert.ok(setup.items.every((item) => ids.has(item.product_id)), setup.id);
    }
  });

  it('rejects bad input and says which setup is wrong', () => {
    assert.equal(errorFor((r) => (r.setups[1].title = '  ')), 'Bundle Runway, setup 2: Title is required.');
    assert.equal(
      errorFor((r) => (r.setups[0].items[1].product_id = r.setups[0].items[0].product_id)),
      'Bundle Runway, setup 1: Use each plan only once per setup.'
    );
    assert.match(errorFor((r) => r.setups[2].items.pop()), /setup 3: Each setup needs exactly 3 plans/);
    assert.match(errorFor((r) => (r.setups[0].items[0].x_pct = 140)), /Pin position must be a number from 0 to 100/);
    assert.match(errorFor((r) => (r.setups[0].subtitle = '<script>alert(1)</script>')), /disallowed script/);
    assert.match(errorFor((r) => (r.zoom_scale = 1)), /Zoom must be a number from 1.1 to 2/);
    assert.match(errorFor((r) => (r.autoplay_ms = Number.NaN)), /Time per setup must be a number/);
    assert.match(errorFor((r) => (r.setups = [])), /Keep at least one setup/);
    assert.match(errorFor((r) => r.setups.push(structuredClone(r.setups[0]))), /same ID/);
    assert.equal(validateBundleRunwayInput([]).ok, false);
  });

  it('keeps the valid parts of damaged stored data', () => {
    const stored: Record<string, unknown> = { ...clone(), heading: 'My Setups', zoom_scale: 'big' };
    stored.setups = [{ ...clone().setups[0], title: 'Mine' }, { id: 'broken' }, 7];
    const clean = sanitizeBundleRunway(stored, DEFAULT_BUNDLE_RUNWAY);
    assert.equal(clean?.heading, 'My Setups');
    assert.equal(clean?.zoom_scale, DEFAULT_BUNDLE_RUNWAY.zoom_scale);
    assert.deepEqual(clean?.setups.map((s) => s.title), ['Mine']);
  });

  it('is part of the site settings: saved when valid, refused when not, default when never edited', () => {
    const runway = { ...clone(), heading: 'Pick Your Setup' };
    const saved = validateSiteSettingsInput({ ...DEFAULT_SITE_SETTINGS, bundle_runway: runway }, DEFAULT_SITE_SETTINGS);
    assert.equal(saved.ok && saved.data.bundle_runway?.heading, 'Pick Your Setup');
    const refused = validateSiteSettingsInput(
      { ...DEFAULT_SITE_SETTINGS, bundle_runway: { ...runway, setups: [] } },
      DEFAULT_SITE_SETTINGS
    );
    assert.equal(refused.ok, false);
    for (const never of [undefined, null]) {
      const settings = sanitizeSiteSettings({ ...DEFAULT_SITE_SETTINGS, bundle_runway: never }, DEFAULT_SITE_SETTINGS);
      assert.deepEqual(settings.bundle_runway, DEFAULT_BUNDLE_RUNWAY);
    }
  });
});
