-- Bundle Runway (home page) edited in Admin > Pages & Sections.
-- NULL means "never edited": the app then uses DEFAULT_BUNDLE_RUNWAY from src/data/bundle-runway.ts.
alter table public.site_settings
  add column if not exists bundle_runway jsonb
  check (bundle_runway is null or jsonb_typeof(bundle_runway) = 'object');
