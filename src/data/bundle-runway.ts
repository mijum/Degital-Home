import type { BundleRunwaySettings, BundleSetup } from '@/types/store';

/** Limits shared by the admin editor and the backend validation. */
export const RUNWAY_LIMITS = {
  maxSetups: 12,
  /** The scene has exactly three devices: main screen, tablet, phone. */
  itemsPerSetup: 3,
  autoplayMs: { min: 2000, max: 15000, step: 500 },
  zoomScale: { min: 1.1, max: 2, step: 0.02 },
  pinDelayMs: { min: 0, max: 2000, step: 20 },
} as const;

/** Where the pins sit until someone moves them, in % of the scene: main screen, tablet, phone. */
export const DEFAULT_PIN_POSITIONS = [
  { x_pct: 50, y_pct: 34 },
  { x_pct: 26, y_pct: 73 },
  { x_pct: 77, y_pct: 71 },
] as const;

function setup(
  base: Pick<BundleSetup, 'id' | 'title' | 'subtitle' | 'tag' | 'screen'>,
  plans: Array<[productId: string, label: string]>
): BundleSetup {
  return {
    ...base,
    is_active: true,
    items: plans.map(([product_id, label], i) => ({
      product_id,
      label,
      ...DEFAULT_PIN_POSITIONS[i],
    })),
  };
}

/** The Bundle Runway as it looks until it is edited in Admin > Pages & Sections. */
export const DEFAULT_BUNDLE_RUNWAY: BundleRunwaySettings = {
  enabled: true,
  hide_on_mobile: false,
  eyebrow: 'Bundle Runway',
  heading: 'Try the Setup',
  description:
    'Drag across curated multi-device setups, tap the center scene to zoom in and inspect hotspot pins, or add any individual plan directly to your bag at exact CMS pricing.',
  autoplay_ms: 5000,
  zoom_scale: 1.38,
  pin_delay_ms: 560,
  setups: [
    setup(
      {
        id: 'cinema-night',
        title: 'Cinema Night Setup',
        subtitle: '4K Smart TV, tablet & pocket anime lounge',
        tag: 'Entertainment Stack',
        screen: 'tv',
      },
      [
        ['prod_netflix', '4K Living Room TV'],
        ['prod_prime', 'Lounge Tablet'],
        ['prod_crunchyroll', 'Mobile Stream'],
      ]
    ),
    setup(
      {
        id: 'ai-power-stack',
        title: 'AI Power Stack',
        subtitle: 'Flagship reasoning, deep coding & 2TB cloud AI',
        tag: 'Pro Productivity',
        screen: 'laptop',
      },
      [
        ['prod_chatgpt', 'Workstation Laptop'],
        ['prod_claude', 'Research Tablet'],
        ['prod_gemini', 'Workspace Mobile'],
      ]
    ),
    setup(
      {
        id: 'creator-focus',
        title: 'Creator & Focus Desk',
        subtitle: 'Long-context writing, cloud sync & lossless audio',
        tag: 'Studio Desk',
        screen: 'laptop',
      },
      [
        ['prod_claude', 'Studio Display'],
        ['prod_gemini', 'Cloud Drive Pad'],
        ['prod_spotify', 'Hi-Fi Audio Player'],
      ]
    ),
    setup(
      {
        id: 'student-essentials',
        title: 'Student Essential Pack',
        subtitle: 'Study tutor, ad-free focus beats & weekend cinema',
        tag: 'Campus Kit',
        screen: 'laptop',
      },
      [
        ['prod_chatgpt', 'Study Laptop'],
        ['prod_netflix', 'Dorm Tablet'],
        ['prod_spotify', 'Commute Audio'],
      ]
    ),
    setup(
      {
        id: 'anime-chill',
        title: 'Anime & Chill Lounge',
        subtitle: 'Simulcast anime, Prime Originals & soundtrack playlists',
        tag: 'Weekend Lounge',
        screen: 'tv',
      },
      [
        ['prod_crunchyroll', 'OLED TV'],
        ['prod_prime', 'Bedside Tablet'],
        ['prod_spotify', 'Soundtrack Phone'],
      ]
    ),
  ],
};
