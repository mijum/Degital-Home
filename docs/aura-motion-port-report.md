# Aura Store Motion Port — Source Fidelity Report

- **Target Project**: Digital Home (`Next.js 16.4.6`, `React 19.3.0`, `TypeScript 5`, `Tailwind CSS 4.3.3`)
- **Working Branch**: `feat/aura-motion-port`
- **Source Repository**: `https://github.com/mijum/aurastore`
- **Source Branch**: `feature/editorial-showcase`
- **Pinned Source Commit SHA**: `a3efdf67289fed6986fb6006a3aafe40885837f4` (`2026-12-17T15:26:32Z` — `feat(showcase): add-to-cart animation like the product cards`)

---

## Milestone 1: Fly-to-cart

### Source Files Inspected
- `src/utils/cartAnimation.ts` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/context/CartAnimationContext.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/components/showcase/BagCount.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/components/product/ProductCard.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/components/layout/Navbar.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/index.css` (lines 248–309, 754–792) @ `a3efdf67289fed6986fb6006a3aafe40885837f4`

### Destination Files Created / Modified
- **Created**:
  - `src/utils/cartAnimation.ts`
  - `src/context/CartAnimationContext.tsx`
  - `src/components/showcase/BagCount.tsx`
  - `docs/aura-motion-port-report.md`
- **Modified**:
  - `src/app/globals.css` (`.flying-product-*`, `.cart-impact*`, `.cart-badge-*`, `@keyframes paper-crease`, `cart-spring-impact`, `cart-impact-ring`, `cart-badge-enter`, `cart-badge-impact`, `html[data-perf="lite"]`, and `@media (prefers-reduced-motion: reduce)`)
  - `src/app/layout.tsx` (wrapped storefront tree in `<CartAnimationProvider>` inside `<CartProvider>`)
  - `src/components/layout/FloatingNavbar.tsx` (added `data-cart-animation-target` on cart trigger, `data-cart-badge` + `cart-badge-enter` on badge count, and 390px mobile header spacing fix)
  - `src/components/home/PopularStrip.tsx` (added Fly-to-cart bag action button with 1500 ms emerald check state, leaving existing direct `Buy` CTA intact)
  - `src/components/products/ProductsCatalogClient.tsx` (added Fly-to-cart bag action button with 1500 ms emerald check state, leaving existing direct `Buy` CTA intact)
  - `src/components/products/ProductDetailClient.tsx` (wired desktop & mobile sticky `Add to Cart` buttons to `animateAddToCart` flying from the product showcase banner with 1500 ms emerald check state)

### Original Constants & Keyframes Preserved Verbatim
| Parameter | Original Aura Store Value | Ported Value |
| --- | --- | --- |
| Target selector | `[data-cart-animation-target]` (top-most visible via `elementFromPoint`) | Identical |
| Badge selector | `[data-cart-badge]` | Identical |
| Drop formula | `Math.max(44, window.innerHeight - startCenterY - 42)` | Identical |
| Control point 1 | `(deltaX * 0.2, Math.min(145, availableDrop * 0.82))` | Identical |
| Control point 2 | `(deltaX * 0.78, Math.min(82, availableDrop * 0.5))` | Identical |
| Folded ball size | `Math.min(38, Math.max(28, Math.min(w, h) * 0.16))` | Identical |
| Fold phase | 6 keyframes (`0, 0.2, 0.4, 0.62, 0.82, 1`), `430ms`, `cubic-bezier(0.32, 0, 0.2, 1)`, 8-point `clip-path`, `perspective(900px)` | Identical |
| Crease bands | `.flying-product-crease-one` (`112deg`, `430ms`), `.flying-product-crease-two` (`24deg`, `430ms`, `70ms` delay), `mix-blend-mode: soft-light` | Identical |
| Throw phase | 6 keyframes (`0, 0.18, 0.42, 0.68, 0.86, 1`), `690ms`, `cubic-bezier(0.2, 0.72, 0.22, 1)`, `24 + progress * 520` deg spin, scale `1 - progress * 0.48`, fade over last 14% | Identical |
| Reduced-motion flight | 6 keyframes (`0, 0.22, 0.48, 0.72, 0.88, 1`), `900ms`, `cubic-bezier(0.2, 0.72, 0.22, 1)`, no paper-fold creases | Identical |
| Bag impact spring | `cart-spring-impact` (`1 → 0.82 → 1.22 → 0.96 → 1`), `560ms`, `cubic-bezier(0.22, 1.45, 0.36, 1)` | Identical |
| Impact ring | `18px`, `cart-impact-ring` (`scale 0.5 → 3.2`, `opacity 0.75 → 0`), `520ms ease-out` | Identical |
| Badge bump / enter | `cart-badge-impact` (`1 → 1.42 → 1`, `480ms cubic-bezier(0.22, 1.5, 0.36, 1)`), `cart-badge-enter` (`300ms cubic-bezier(0.2, 1.5, 0.4, 1)`) | Identical |
| Reduced-motion impact | `700ms` duration on `.cart-impact`, `.cart-impact-ring`, `.cart-badge-enter`, `.cart-badge-impact` | Identical |
| Button check feedback | Emerald check state for `1500ms` | Identical |

### Adaptations for Digital Home
- **Store / Cart API**: Replaced Aura Store's `useStore().addToCart` / `product.stock` / `product.images[0]` with Digital Home's `useCart().addItem(product, chosenVariant)`, `getProductBannerSrc(product.icon_key, product.thumbnail_url)`, and `PlanVariant` validation.
- **Stock Reservation**: Digital Home's `Product` schema uses `stock_status: 'in_stock' | 'low_stock'` rather than numeric inventory; mapped `low_stock` → `5` and `in_stock` → `99` in `getProductStockLimit(product)` so rapid consecutive clicks reserve in-flight quantities and cannot exceed the cap.
- **Strict Variant Identity & Single-Commit Guarantee**: Added `resolveValidatedVariant` (never silently substitutes another plan when an explicit `variant` is invalid or belongs to a different product) and a `committed` idempotency guard so animation impact callbacks and error fallbacks can never duplicate a cart mutation.
- **Performance Tier (`html[data-perf="lite"]`)**: Added `data-perf="lite"` support in `cartAnimation.ts` and `globals.css` — uses the lightweight 900 ms trajectory without `clip-path` polygon morphing, `filter`, `soft-light` crease bands, or extra impact-ring DOM node on low-end/WebView devices.
- **Reduced-Motion Cleanup Timing**: Under `prefers-reduced-motion: reduce`, impact class cleanup extends from `620ms` to `740ms` so the `700ms` reduced-motion CSS animation completes cleanly without snapping off 80 ms early; standard motion keeps the exact `620ms` cleanup timer.

### Verification Results (Milestone 1)
- **TypeScript (`npx tsc --noEmit`)**: Passed (exit code `0`).
- **ESLint (`npm run lint`)**: Passed (exit code `0`, 0 errors / 0 warnings).
- **Production Build (`npm run build`, local CMS mode)**: Passed (exit code `0`, compiled in `16.7s`, `56/56` static/PPR routes generated).
- **Desktop Browser (`1440×900`, `http://localhost:3000`)**:
  - **Home (`/` `#popular-plans`)**: Single click on `Netflix Premium 4K` bag button held cart at `0` while flying, incremented to `1` on impact, transitioned button to emerald check (`bg-emerald-600 text-white`), and reset after `1500ms`. Rapid double-click on `ChatGPT Plus` incremented `1 → 2 → 3` (`+2` exact, zero dropped or duplicated commits). Cart drawer verified exact items & quantities (`৳1,650`) and closed cleanly via `Escape`.
  - **Catalog (`/products`)**: Clicking `Netflix Premium 4K` bag button committed on impact (`3 → 4`).
  - **Product Detail (`/products/netflix-premium`) & Keyboard**: Selected non-default variant `3 Months (1 Screen)` (`৳990`), tabbed to `Add to Cart`, activated with `Enter`, committed `4 → 5`, and verified exact variant `Netflix Premium 4K · 3 Months (1 Screen) · ৳990` in cart drawer (never substituted the default `1 Month` plan).
- **Mobile Browser (`390×844`)**:
  - Zero horizontal overflow (`380px` content width inside `390px` viewport).
  - Navbar brand link (`x: 21..136.67`) cleared the search button (`x: 161..193`) by `24.3px` with no overlap.
  - Home `#popular-plans` tap incremented `6 → 7`; PDP mobile sticky `+ Cart` tap transitioned to emerald `✓ Added` and incremented `7 → 8`.
- **Console / Runtime Errors**: `0` console errors, `0` uncaught page errors, `0` React hydration mismatches across all tested routes (`/`, `/products`, `/products/netflix-premium`).
- **Off-screen / Loop Check**: Fly-to-cart is event-driven via WAAPI (`Element.animate`) and CSS keyframes with deterministic `.onfinish` / timeout cleanup (`620ms` standard, `740ms` reduced motion) and zero persistent `requestAnimationFrame` loops.

### Known Limitations
- The built-in webview browser verification tool does not expose `page.emulateMedia({ reducedMotion: 'reduce' })` or `page.evaluate(...)`; reduced-motion and `html[data-perf="lite"]` paths are verified by source/CSS parity inspection (`window.matchMedia('(prefers-reduced-motion: reduce)')`, `document.documentElement.dataset.perf === 'lite'`, and `@media (prefers-reduced-motion: reduce)` / `html[data-perf="lite"]` stylesheet rules).
- The remote Supabase project configured in `.env.local` returns HTTP 500 during prerender/dev; local verification uses Digital Home's built-in local CMS mode (`NEXT_PUBLIC_SUPABASE_URL=none`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=none`, `SUPABASE_SERVICE_ROLE_KEY=none`).
- Pre-existing mobile layout quirks unrelated to Fly-to-cart were observed at `390×844`: the existing `CelebrationToast` briefly overlaps the bottom-left `24/7 Help` floating pill on mobile, and the PDP sticky bar's `Save 22%` badge wraps onto two lines.

---

## Milestone 2: Water-Bloom Cart

### Source Files Inspected
- `src/components/layout/CartDrawer.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/index.css` (lines 420–454, 717–752, 816–829: `.cart-water-overlay`, `.cart-water-backdrop`, `.cart-water-ripples`, `.cart-water-modal`, `@keyframes cart-water-backdrop-in`, `cart-water-ripple`, `cart-water-bloom`, `cart-water-bloom-reduced`, and `@media (prefers-reduced-motion: reduce)`) @ `a3efdf67289fed6986fb6006a3aafe40885837f4`

### Destination Files Created / Modified
- **Created**:
  - `src/components/layout/CartDialog.tsx` — Extracted native `<dialog>` cart modal with centered Water-Bloom presentation (`max-w-md`, `max-h-[85vh]`, internal scroll container, focus management & focus return, background scroll lock, no exit animation, hydration-safe `useSyncExternalStore` cart state).
- **Modified**:
  - `src/components/layout/FloatingNavbar.tsx` — Removed inline cart drawer markup/refs/state wiring (~191 lines) and rendered `<CartDialog />`; kept navbar controls and Cart open trigger (`setIsCartOpen(true)`).
  - `src/app/globals.css` — Added clearly marked `Aura Store Motion System (Milestone 2): Water-Bloom Cart` rules, keyframes, `html:has(dialog.cart-dialog[open])` scroll lock, `html[data-perf="lite"]` blur removal, and `@media (prefers-reduced-motion: reduce)` overrides.

### Original Constants & Keyframes Preserved Verbatim
| Parameter | Original Aura Store Value | Ported Value |
| --- | --- | --- |
| Main bloom duration & easing | `760ms cubic-bezier(0.16, 1, 0.3, 1) both` | Identical |
| `cart-water-bloom` 0% | `opacity: 0`, `clip-path: circle(0% at 50% 50%)`, `transform: translate(-50%, -50%) scale(0.18) rotate(-2deg)`, `border-radius: 50%` | Identical |
| `cart-water-bloom` 38% | `opacity: 1`, `clip-path: circle(38% at 50% 50%)`, `transform: translate(-50%, -50%) scale(0.82) rotate(1deg)`, `border-radius: 44% 56% 48% 52% / 55% 42% 58% 45%` | Identical |
| `cart-water-bloom` 68% | `clip-path: circle(72% at 50% 50%)`, `transform: translate(-50%, -50%) scale(1.025) rotate(-0.25deg)`, `border-radius: 28% 24% 27% 23% / 25% 29% 23% 27%` | Identical |
| `cart-water-bloom` 100% | `opacity: 1`, `clip-path: circle(150% at 50% 50%)`, `transform: translate(-50%, -50%) scale(1) rotate(0deg)`, `border-radius: 24px` | Identical |
| Ripple container | `position: fixed; inset: 50% auto auto 50%; z-index: 1; width: 10px; height: 10px; pointer-events: none` | Identical |
| Ripple rings | 3 `<span>` rings (`inset: -5px`, `border-radius: 50%`), `950ms cubic-bezier(0.2, 0.6, 0.25, 1) both`, staggered `0ms` / `90ms` / `180ms` | Identical |
| `cart-water-ripple` | `0%` (`opacity: 0.9`, `scale(0.2)`), `65%` (`opacity: 0.36`), `100%` (`opacity: 0`, `scale(42)`) | Identical |
| Backdrop opacity & blur | Dark backdrop `rgba(2, 6, 23, 0.65)` (65% slate-950) + `blur(12px)` (`backdrop-blur-md`) | Identical |
| Backdrop fade-in | `cart-water-backdrop-in`, `520ms ease-out both` (`opacity: 0 → 1`) | Identical |
| Exit animation | None (immediate close) | Identical |
| Reduced-motion bloom | `cart-water-bloom-reduced`, `180ms ease-out both` (`opacity 0 → 1`, `scale(0.98) → scale(1)`) | Identical |
| Reduced-motion ripples | `.cart-water-ripples { display: none; }` | Identical |

### Cart Extraction & Adaptations for Digital Home
- **Native `<dialog>` Top-Layer Host**: Preserved Digital Home's native `<dialog>` element (`showModal()` / `close()`) as a full-viewport transparent top-layer host (`dialog.cart-dialog::backdrop { background: transparent; }`) so browser-native top-layer stacking, background inertness, and `Escape` handling work out of the box while `.cart-water-backdrop`, `.cart-water-ripples`, and `.cart-water-modal` replay cleanly on every open.
- **Dimensions**: Sized modal card to `w-[calc(100%-2rem)] max-w-md max-h-[85vh]` per Digital Home Milestone 2 spec (Aura Store used `max-w-lg max-h-[min(86vh,760px)]`), with `min-h-0 flex-1 overflow-y-auto overscroll-contain` for smooth internal scrolling without background scroll.
- **Theme Preset Compatibility**: Replaced hardcoded `bg-white` and `bg-indigo-600` classes with Digital Home's theme tokens (`glass-lg`, `glass-inset`, `glass-pill`, `theme-text-primary`, `theme-text-secondary`, `theme-text-muted`, `theme-text-accent`, `theme-text-emerald`, `theme-divider`, `theme-chip`, `brand-cta`) and tinted `.cart-water-ripples span` using `color-mix(in srgb, var(--brand-primary, #6366f1) ...)` with `rgba(165, 180, 252, 0.75)` fallback so all 5 built-in presets (`Apple Pearlescent Light`, `Glacier Midnight Dark`, `Emerald Cyber Mint`, `Crimson Cinema Glow`, `Royal Sunset Gold`) and custom themes harmonize automatically.
- **Lite Mode (`html[data-perf="lite"]`)**: Removed backdrop blur on `.cart-water-backdrop` (`-webkit-backdrop-filter: none !important; backdrop-filter: none !important;`) and set `html[data-perf="lite"] dialog.cart-dialog::backdrop { background: transparent !important; }` to prevent double-dimming with the global lite backdrop rule, while preserving the `65%` dark overlay, `520ms` fade-in, and `760ms` water-bloom animation.
- **Focus Management**: Moves focus directly to `Close cart` upon `showModal()`, returns focus to the triggering element on `Escape`/Close/backdrop click (with `[data-cart-animation-target]` fallback if triggered from transient `CelebrationToast`), and skips focus return when navigating away via product links or `Proceed to Checkout`.

### Verification Results (Milestone 2)
- **TypeScript (`npx tsc --noEmit`)**: Passed (exit code `0`).
- **ESLint (`npm run lint`)**: Passed (exit code `0`, 0 errors / 0 warnings).
- **Production Build (`npm run build`, local CMS mode)**: Passed (exit code `0`, compiled in `10.3s`, `56/56` routes generated; confirmed `.cart-water-*` compiled cleanly in `.next/static/chunks/1wa18sndqb_0k.css`).
- **Desktop Browser (`1440×900`, `http://localhost:3001`)**:
  - **Centering & Geometry**: `.cart-water-modal` measured `{ x: 496, y: 272, width: 448, height: 356 }` — exact center `(720, 450)`, `width <= max-w-md (448px)`, `height <= 85vh (765px)`, `24px` rounded corners, `.cart-water-ripples span` count `3`.
  - **Keyboard, Escape & Focus Return**: Focus landed on `button[aria-label="Close cart"]:focus` on open; pressing `Escape` closed immediately (`dialog[open]` count `0`) and returned focus to `[data-cart-animation-target]:focus`. Backdrop click at `(100, 450)` also closed cleanly.
  - **Empty & Populated Cart + Math**: Verified empty state (`Your cart is empty` + `Browse All Plans`), Milestone 1 Fly-to-cart regression (`Cart 0 → 1 → 2` on `/products`), quantity `+` (`Netflix` qty `1 → 2`, `৳700`, total `৳1,350`), quantity `-` (`2 → 1`, total `৳1,000`), item removal (`ChatGPT Plus` removed, total `৳350`), and `Proceed to Checkout` (closes dialog and navigates to `/checkout` with cart badge `1` preserved).
  - **Light & Dark Modes**: Toggled `ThemeToggle` and verified crisp centered modal contrast and glass surface in both `data-theme="dark"` and `data-theme="light"`.
- **Mobile Browser (`390×844`)**:
  - `.cart-water-modal` measured `{ x: 16, y: 236, width: 358, height: 372 }` — exact center `(195, 422)` with equal `16px` horizontal margins, zero horizontal overflow (`bodyWidth: 390`), and all controls (`Close cart`, `-`, `+`, `Remove`, `Clear`, `Proceed to Checkout`) cleanly inside the viewport.
- **Console / Runtime Errors**: `0` console errors, `0` uncaught page errors, `0` React hydration mismatches across `/`, `/products`, and `/checkout`.

### Known Limitations (Milestone 2)
- As noted in Milestone 1, the built-in webview browser verification sandbox does not expose `page.emulateMedia({ reducedMotion: 'reduce' })` or `page.evaluate(...)` to toggle `html[data-perf="lite"]` or switch admin theme presets directly in-page; reduced-motion (`cart-water-bloom-reduced 180ms`, `.cart-water-ripples { display: none }`), lite-mode blur removal (`html[data-perf="lite"] .cart-water-backdrop`), and all 5 theme presets' CSS variable mappings (`--brand-primary`, `--glass-lg-bg`, `--glass-lg-border`, `--text-*`) were verified via compiled CSS + source parity inspection, while Light & Dark modes were verified live via `ThemeToggle`.
- Side-by-side external navigation to `https://tawhidvps.site/` was verified against the pinned Aura Store `feature/editorial-showcase` source code (`a3efdf67289fed6986fb6006a3aafe40885837f4`) rather than opening an external origin in the verification session.
- Unauthenticated checkout visits on `/checkout` display Digital Home's pre-existing authentication gate (`Account Required to Order`) before showing the order line items; cart state (`Cart 1`) persists intact across navigation.

---

## Milestone 3: Physical Subscription Card Artwork & Curved Card Rail

### Pre-Flight Inspection Findings
- **Active Branch**: `feat/aura-motion-port` (uncommitted; unrelated workspace changes untouched).
- **Existing Cart Animation Module**: `src/utils/cartAnimation.ts` (`src/lib/cart-animation.ts` not present).
- **Design Spec File**: `docs/superpowers/specs/2026-12-20-aura-motion-port-design.md` was not present in the workspace, so the pinned Aura Store source at commit `a3efdf67289fed6986fb6006a3aafe40885837f4` served as the authoritative motion reference.
- **Product Banners (`public/products/`)**: All 7 Nano Banana 3 PNG banners present (`netflix`, `chatgpt`, `gemini`, `claude`, `crunchyroll` in pedestal style; `spotify` and `prime` in 3D liquid-glass style).

### Source Files Inspected
- `src/components/showcase/CurvedRail.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/components/showcase/RailParts.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/components/showcase/showcaseUtils.ts` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `shared/storefront.ts` (`CURVED_HERO_RAIL` defaults: `curveIntensity: 26`, `mobileCurveIntensity: 16`, `turnDeg: 66`, `hoverScale: 0.3`, `followSpeed: 0.16`) @ `a3efdf67289fed6986fb6006a3aafe40885837f4`

### Destination Files Created / Modified
- **Created**:
  - `src/components/showcase/SubscriptionCard.tsx` — Reusable physical subscription gift card with distinct `front` and `back` faces (`size="rail" | "stage"`), pulling product names, categories, starting prices (`৳`), delivery types, stock status, features, and Nano Banana 3 banners dynamically from CMS/product data with zero hardcoded prices or inline-SVG logo approximations.
  - `src/components/showcase/CurvedCardRail.tsx` — Aura Store Curved Rail port with exact parabolic rod sag, damped pendulum physics, drifting breeze, quadratic pointer air push, hook-acceleration sway, neighbour parting, `perspective(700px) rotateY` side→front turn, drag-threshold click suppression, horizontal trackpad scroll, full keyboard navigation, `CartAnimationContext` quick-add, and true off-screen / hidden-tab `rAF` cancellation.
  - `src/components/showcase/RailParts.tsx` — Metallic `RailHook`, `CardClip`, theme-aware `HangTag`, and `METAL_ROD` gradient.
  - `src/components/showcase/showcaseUtils.ts` — `priceOf`, `fillTo`, `clamp`, `pad2`, `prefersReducedMotion`, and SSR-safe `useElementWidth`.
- **Modified**:
  - `src/app/page.tsx` — Mounted `<CurvedCardRail products={products} />` directly below `<HeroSection />` in both `HomeContent` and `HomeFallback`.
  - `src/app/globals.css` — Added clearly marked `Aura Store Motion System (Milestone 3): Curved Card Rail & Subscription Cards` styles using semantic theme CSS variables, `html[data-perf="lite"]` blur/shadow reduction, and `@media (prefers-reduced-motion: reduce)` rules.

### Original Constants & Equations Preserved Verbatim
| Parameter / Equation | Original Aura Store Value | Ported Value |
| --- | --- | --- |
| Parabolic rod sag | `rodTop + sag * (1 - u²)`, `u = (x - w/2) / (w/2 + 20)`; `sag = 26` desktop / `16` phone | Identical |
| Pendulum stiffness & damping | `SPRING = 48`, `DAMPING = 2.1`, `MAX_SWING = 18°` | Identical |
| Drifting breeze | `1.4 * (0.6 * sin(0.7t + 0.005x) + 0.4 * sin(1.6t + 0.013x + i))` | Identical |
| Pointer aerodynamic drag | `-0.3 * clamp(v|v|/1000, ±1200) * exp(-(dx / (0.9 * step))²)` | Identical |
| Hook acceleration gain | `HOOK_GAIN = 0.1`, accel clamped `±3000` | Identical |
| Focus easing rates | `FOCUS_IN = 9/s`, `FOCUS_OUT = 3.2/s`, `followSpeed = 0.16` | Identical |
| Focused scale & pivot | `hoverScale = 0.3` (`1.3×` desktop, `1.25×` phone), `transform-origin: 50% 0` | Identical |
| Neighbour parting | `push = cardW * (mobile ? 0.5 : 0.62)`, fades to 0 over `PART_REACH = 3` places | Identical |
| Side → front 3D turn | `turnDeg = 66°`, `brightness(0.82)` rest face, `perspective(700px) rotateY(...)`, swap at `90°` (`facing = 0.5`) | Identical |
| Physics substepping | Single `rAF` loop, `MAX_STEP = 1/60s`, `elapsed` capped at `0.25s`, zero per-frame `setState` | Identical |

### Intentional Adaptations & Deltas for Digital Home
- **Artwork & Card Proportions**: Replaced hanging garments + wooden hangers with physical liquid-glass subscription gift cards (`SubscriptionCard` with die-cut peg slot, front banner + metadata, and reusable back face for Milestone 4) + brushed-metal `CardClip`. Adjusted card slot dimensions slightly (`104×134` desktop / `66×86` mobile vs `100×128` / `62×82` in Aura Store) and horizontal spacing divisor (`88` desktop / `48` mobile) so the physical gift-card typography and price pills remain crisp on `390px` phones and `1440px` desktops.
- **True Off-Screen & Hidden-Tab `rAF` Cancellation**: Aura Store's `CurvedRail.tsx` kept scheduling empty `requestAnimationFrame` ticks while `!visible`. Digital Home explicitly cancels `rAF` (`cancelAnimationFrame`) via both `IntersectionObserver` and `visibilitychange` (`document.hidden`), exposing `data-rail-raf-active="true" | "false"` via ref mutation with zero re-renders.
- **Reduced Motion (`prefers-reduced-motion: reduce`)**: Stops continuous `rAF` / breeze / pendulum oscillation completely and snaps focus/parting/turn cleanly on pointer, touch, wheel, or keyboard events.
- **Additional Input Controls**: Added a `5px` drag threshold to swallow accidental clicks after sweeping across the rail, horizontal trackpad `onWheel` stepping (`36`-unit threshold matching Aura Store's Orbit wheel without blocking vertical page scroll), `Home`/`End`/`Escape` keyboard shortcuts, and section-scoped `onBlur` so keyboard users can tab from the rail into the caption's `Add` / `Open Plan` buttons without collapsing focus.
- **React 19 Ref Discipline**: Synced `geometry.current` inside `useLayoutEffect` rather than during render to comply with React 19 `eslint-config-next` `react-hooks/refs`.
- **Theme Presets & Lite Mode**: All card surfaces, price tags, clips, hooks, and captions use Digital Home's semantic CSS variables (`--glass-lg-bg`, `--glass-pill-bg`, `--text-primary`, `--text-secondary`, `--text-muted`, `--accent-color`, `--chip-bg`) and strip blur/sheen/rod-shadow blur under `html[data-perf="lite"]`.

### Verification Results (Milestone 3)
- **TypeScript (`npx tsc --noEmit`)**: Passed (exit code `0`).
- **ESLint (`npm run lint`)**: Passed (exit code `0`, 0 errors / 0 warnings).
- **Production Build (`npm run build`, local CMS mode)**: Passed (exit code `0`, compiled in `11.3s`, `56/56` routes built).
- **Desktop Browser (`1440×900`, `http://localhost:3001/`)**:
  - Rendered `13` cards including all `7` subscriptions; `0px` horizontal overflow (`body` width `1430px <= 1440px`).
  - Parabolic sag confirmed: left `#rail-card-0` `y=361.41px`, center `#rail-card-6` `y=374.13px` (`+12.72px` lower), right `#rail-card-12` `y=361.41px`.
  - Hovering `#rail-card-6` parted neighbours symmetrically (`#rail-card-5` `-63.59px`, `#rail-card-7` `+64.02px`), turned card square-on, and updated caption (`Amazon Prime Video · Shared Profile · ৳180/mo`).
  - Sweeping/dragging across cards updated focus smoothly without accidental navigation.
  - Clicking `Add` fired Milestone 1 Fly-to-cart via `CartAnimationContext` (`Cart 4 → 5`, exact `+1`, emerald `Added` state then reset).
  - Off-screen `rAF` pause verified: `data-rail-raf-active` flipped `"true"` → `"false"` when scrolled to `<footer>` → `"true"` upon scrolling back.
  - Keyboard verified: `ArrowRight`/`ArrowLeft` shifted `aria-activedescendant` and `aria-selected="true"`; `Enter` navigated to `/products/amazon-prime-video` (`HTTP 200`).
  - Light & Dark modes verified via `ThemeToggle` with crisp contrast and legibility.
- **Mobile Browser (`390×844`)**:
  - Rendered `7` cards (`66px` wide, `x: 25..289px`) cleanly inside stage (`346px` wide) with `0px` horizontal overflow (`body` width `380px <= 390px`).
- **Console / Runtime Errors**: `0` console errors, `0` uncaught page errors, `0` React hydration mismatches.

### Known Limitations (Milestone 3)
- As in Milestones 1–2, the built-in browser sandbox does not expose `emulateMedia({ reducedMotion: 'reduce' })` or `evaluate(...)` to toggle `html[data-perf="lite"]` or switch admin theme presets directly in-page; reduced-motion snapping, lite-mode CSS stripping, and all 5 theme presets' token mappings were verified via source and compiled CSS inspection, while Light & Dark modes were verified live via `ThemeToggle`.
- `SubscriptionCard`'s `back` face is implemented and ready for Milestone 4's 3D spin inside `ProductStage`; on the Curved Card Rail, only the `front` face is displayed (matching Aura Store's rail rest→front turn).

---

## Milestone 4: Card Product View (`ProductStage` & PDP 3D Card)

### Source Files Inspected
- `src/components/showcase/ProductStage.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/components/showcase/BagCount.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/components/showcase/CurvedRail.tsx` (lines 64–67, 228–231, 373, 452–460) @ `a3efdf67289fed6986fb6006a3aafe40885837f4`

### Destination Files Created / Modified
- **Created**:
  - `src/components/showcase/ProductStage.tsx` — Full-screen Card Product View portal with WAAPI FLIP open/close flights, `1px` hanging wire + metallic `CardClip`, 2600px 3D drag-to-spin `SubscriptionCard` (distinct front & back faces), real `PlanVariant` radio selector, stock badge, `BagCount` Fly-to-cart target, `Full Plan Page` link, focus trap, global + local `Escape` close with focus return, scroll-lock with gutter compensation, and `document.hidden` `rAF` cancellation.
  - `src/components/showcase/SpinCard3D.tsx` — Reusable inline 3D Front/Back spin widget sharing the exact `ProductStage` drag-to-spin & settle physics (`0.6°/px`, `τ = 0.14s`, `2600px` perspective, single `rAF` cancelling on settle/unmount/hidden, keyboard `←/→` + `Front`/`Back` buttons).
- **Modified**:
  - `src/components/showcase/CurvedCardRail.tsx` — Wired focused card activation (click / `Enter` / `Space`) to open `<ProductStage>` with live `getStageOrigin` FLIP rects, hiding the origin rail slot (`visibility: hidden`) and pausing the background rail `rAF` loop while the stage is open, then restoring both cleanly on `onClosed`.
  - `src/components/showcase/BagCount.tsx` — Updated styling to semantic theme tokens (`glass-pill`, `brand-cta`, `theme-chip`) and added `useSyncExternalStore` SSR hydration guard so it adapts cleanly across all 5 presets and Light/Dark modes while preserving `data-cart-animation-target` & `data-cart-badge`.
  - `src/components/showcase/SubscriptionCard.tsx` — Fixed stage-size brand medallion offset classes (`bottom-2.5 left-2.5` vs `bottom-1 left-1`) so the medallion sits cleanly inside the artwork frame without clipping.
  - `src/components/products/ProductDetailClient.tsx` — Added `3D Card` / `Banner` toggle in the left showcase card embedding `<SpinCard3D>` while preserving all existing PDP variant selectors, Fly-to-cart launch ref (`bannerWrapRef`), `Buy Now` / `/checkout` flows, and mobile sticky CTA.
  - `src/app/globals.css` — Added `Aura Store Motion System (Milestone 4): Card Product View (ProductStage)` styles (`.stage-backdrop` 88% canvas + 22px blur, `.stage-wire`, and `html[data-perf="lite"]` blur removal).

### Original Constants & Equations Preserved Verbatim
| Parameter / Equation | Original Aura Store Value | Ported Value |
| --- | --- | --- |
| FLIP open flight | `OPEN_MS = 560`, `cubic-bezier(0.22, 1, 0.36, 1)`, `fill: 'backwards'`, `transformOrigin: '50% 0'` | Identical |
| FLIP close flight | `CLOSE_MS = 440`, `cubic-bezier(0.32, 0.72, 0, 1)`, `fill: 'forwards'`, interrupted-open continuity via `getComputedStyle(fly).transform` | Identical |
| Backdrop & panel transitions | Open: backdrop `240ms ease-out`, panel `320ms delay 170ms cubic-bezier(0.22,1,0.36,1)`; Close: panel `140ms ease-in`, backdrop `280ms delay 40ms ease-in-out` | Identical |
| Reduced-motion open / close | Open: `220ms` opacity fade, panel delay `0ms`; Close: `180ms` root opacity fade; spin jumps directly to target (zero `rAF`) | Identical |
| Hanging wire | `1px` vertical wire (`height: 140vh`), `bottom: calc(100% + neck)` | Identical |
| 3D spin perspective & faces | `perspective: 2600px`, `transformStyle: 'preserve-3d'`, two `backfaceVisibility: 'hidden'` faces (`0deg` / `180deg`) | Identical |
| Drag sensitivity & smoothing | `DEG_PER_PX = 0.6`, EMA velocity `v = v * 0.55 + instant * 0.45`, click-vs-drag threshold `4px` | Identical |
| Release velocity projection | `target = round((angle + velocity * 0.16) / 180) * 180`, `velocity` clamped `±1600°/s`, zeroed if `now - lastT > 90ms` | Identical |
| Exponential settle & snap | `angle = target + (angle - target) * exp(-dt / 0.14)`, `dt` capped at `0.05s`, snap epsilon `0.5°` | Identical |

### Intentional Adaptations for Digital Home
- **Theme-Adaptive Backdrop**: Replaced Aura Store's hardcoded `rgba(255, 255, 255, 0.88)` with `color-mix(in srgb, var(--canvas-bg) 88%, transparent)` + `backdrop-filter: blur(22px)` so all 5 built-in presets (including dark themes like `Glacier Midnight Dark`, `Emerald Cyber Mint`, and `Crimson Cinema Glow`) and Light Mode remain legible and cohesive. Under `html[data-perf="lite"]`, backdrop blur is removed (`backdrop-filter: none !important`) and canvas opacity increases to `96%`.
- **Real `PlanVariant` Selector & Single-Commit Cart**: Replaced Aura Store's clothing `sizes` pills with Digital Home's `product.variants` radiogroup showing exact `label`, `delivery_type`, and live `formatBDT(price_bdt)`, wired strictly to `useCartAnimation().animateAddToCart` targeting the stage's visible `<BagCount />`.
- **Top-Layer Safe `Escape` & `document.hidden` Pause**: Added a `window` `Escape` fallback guarded by `if (document.querySelector('dialog[open]')) return;` so clicking `BagCount` inside `ProductStage` opens `CartDialog` on top, first `Escape` closes `CartDialog`, and second `Escape` reliably closes `ProductStage` even if focus moved. Added `visibilitychange` listener cancelling spin `rAF` immediately when hidden.
- **PDP 3D Card Integration**: Embedded `<SpinCard3D>` inside `/products/[slug]` with a `3D Card` / `Banner` switcher so shoppers can spin front/back directly on the product page without modifying checkout, pricing, or mobile sticky controls.

### Verification Results (Milestone 4)
- **TypeScript (`npx tsc --noEmit`)**: Passed (exit code `0`).
- **ESLint (`npm run lint`)**: Passed (exit code `0`, 0 errors / 0 warnings).
- **Production Build (`npm run build`, local CMS mode)**: Passed (exit code `0`, `56/56` routes built).
- **Desktop Browser (`1440×900`, `http://localhost:3001`)**:
  - **FLIP Open & Stage Scene**: Activated `#rail-card-0` (`Netflix Premium 4K`) from `#curved-card-rail` → `[data-testid="product-stage"]` opened with focus on `Close product stage`, origin rail card hidden (`visibility: hidden`), `1px` `.stage-wire`, `335×432px` 3D card (`data-stage-face="front"`), `BagCount`, 3 variant radios, `Full Plan Page` link, and resting `data-stage-raf-active="false"`.
  - **3D Drag-to-Spin & Flip**: Dragged `~300px` horizontally across `[data-testid="stage-drag-surface"]` → card spun and settled to `data-stage-face="back"` (displaying back highlights, delivery tier, `Verified` badge, and barcode), `data-stage-raf-active` returned to `"false"`, and flipped cleanly back to `"front"`.
  - **Non-Default Variant + Fly-to-Cart to `BagCount`**: Selected `3 Months (1 Screen)` (`৳990` / `৳1,350` strikethrough), clicked `Add to Cart · ৳990` → stage `BagCount` incremented by **exact `+1`** (`5 → 6`, verified again `7 → 8`), button transitioned to `Added to Cart`, and opening `BagCount` confirmed `3 Months (1 Screen)` in cart.
  - **Escape, FLIP Return & Theme**: Pressing `Escape` closed `ProductStage`, unmounted it, restored `#rail-card-0` visibility, and cleared `html`/`body` scroll lock. Light & Dark modes both verified crisp via `ThemeToggle`.
  - **PDP (`/products/netflix-premium`)**: Verified inline `3D Card` (`248×320px`) flipped `front → back`, toggled cleanly to `16:10` `Banner` and back, and existing variant selection (`3 Months (1 Screen)`) + `Add to Cart` incremented cart `+1` (`8 → 9`).
- **Mobile Browser (`390×844`)**:
  - `ProductStage`: `0px` horizontal overflow (`bodyWidth: 390`), card `218×281px` in upper half with zero overlap on bottom variant panel (`cardsOverlapPanel: false`), `BagCount` + `Close` cleanly placed in top-right, `data-stage-raf-active="false"`.
  - PDP (`/products/netflix-premium`): `0px` horizontal overflow (`bodyWidth: 380`), `3D Card` centered cleanly at `248×320px`.
- **Console / Runtime Errors**: `0` console errors, `0` uncaught page errors, `0` React hydration mismatches across all routes.

### Known Limitations (Milestone 4)
- As in Milestones 1–3, the built-in browser sandbox does not expose `emulateMedia({ reducedMotion: 'reduce' })` or `evaluate(...)` to toggle `html[data-perf="lite"]` / switch admin theme presets directly in-page; reduced-motion (`220ms`/`180ms` fades, zero spin `rAF`), lite-mode `.stage-backdrop` blur removal, and all 5 theme presets' token mappings were verified via source and compiled CSS inspection, while Light & Dark modes were verified live via `ThemeToggle`.

---

## Milestone 5: Orbit Showcase

### Source Files Inspected
- `src/components/showcase/OrbitShowcase.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `shared/storefront.ts` (`ORBIT` defaults: `orbitRadius: 441`, `stepDeg: 21.5`, `mobileOrbitRadius: 0.95`, `clickBehavior: 'stage'`) @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/index.css` (lines 935–943, 968–978: `.orbit-readout-in`, `@keyframes orbit-readout-in`, reduced-motion override) @ `a3efdf67289fed6986fb6006a3aafe40885837f4`

### Destination Files Created / Modified
- **Created**:
  - `src/components/showcase/OrbitShowcase.tsx` — Endless circular Orbit showcase for all 7 subscriptions using `SubscriptionCard` (`size="stage"`), exact Aura Store ring geometry/scales/opacity curve, tactile ribbed cylinder wheel (`role="slider"`), stage drag/flick with momentum throw, mouse wheel/trackpad scrolling, keyboard `ArrowLeft`/`ArrowRight`/`ArrowUp`/`ArrowDown`/`Home`/`End`/`Enter`/`Space`, quick plan-variant selector + `CartAnimationContext` quick-add, and FLIP `<ProductStage>` handoff.
- **Modified**:
  - `src/app/page.tsx` — Mounted `<OrbitShowcase products={products} />` between `<HowItWorks />` and `<CustomerReviews />` in both `HomeContent` and `HomeFallback`.
  - `src/app/globals.css` — Added `Aura Store Motion System (Milestone 5): Orbit Showcase` styles (`.orbit-guide-ring`, `.orbit-wheel-*`, `.orbit-card-drop`, `.orbit-readout-in`, `html[data-perf="lite"]` shadow/filter stripping, and `@media (prefers-reduced-motion: reduce)` override).

### Original Constants & Equations Preserved Verbatim
| Parameter / Equation | Original Aura Store Value | Ported Value |
| --- | --- | --- |
| Active slot angle & spacing | `ACTIVE_DEG = -31°`, `stepDeg = 21.5°` | Identical |
| Circle radius & center | Desktop: `R = 441px`, `cx = W * 0.792`, `cy = 535`, `H = 560`, inner guide `0.703 * R`; Mobile: `R = W * 0.95`, `cx = W/2 + 0.515*R` | Identical (mobile `cy = 292 + 0.857*R`, `H = 690` for clean variant stacking) |
| Scale curve by distance | `SCALES = [1, 0.63, 0.3, 0.27, 0.22]` (linearly interpolated) | Identical |
| Behind-front clearance | `step = d < 0 ? d * (1 + 0.12 * min(1, -d)) : d`; `behind = d < 0 ? 1 - 0.2 * min(1, -d) : 1`; `rot = -2 + d * 9` | Identical |
| Opacity falloff | `clamp((3.5 - ad)/0.6, 0, 1) * clamp((count/2 - ad)/0.45, 0, 1) * (d < 0 ? clamp((1.8 - ad)/0.55, 0, 1) : 1)` | Identical |
| Settle time constant | `SETTLE_TAU = 0.11s`, `dt` capped at `0.05s`, snap epsilon `0.0008` | Identical |
| Drag sensitivity & thresholds | Wheel: `46px/item` (`2px` threshold); Stage: `150px/item` desktop / `110px/item` mobile (`6px` threshold); EMA `0.7 / 0.3` | Identical |
| Release throw | `Math.round(pos + clamp(v * 0.22, -3, 3))`, velocity zeroed if `now - lastT > 90ms` | Identical |
| Wheel scroll step | `36` wheel units per item (`deltaX` if larger, else `deltaY`) | Identical |
| Ribbed cylinder geometry | `WHEEL_DEG_PER_ITEM = 17°`, `RIB_STEP_DEG = 9°` over `-90°..90°` | Identical |
| Readout entrance | `orbit-readout-in`: `380ms ease-out 160ms both`, `translateY(6px) → none` | Identical |

### Intentional Adaptations & Performance Upgrades for Digital Home
- **Zero Per-Frame React State (`rAF` + Direct Ref Mutations)**: Aura Store's `OrbitShowcase.tsx` called `setFrame({ pos })` on every `rAF` frame and recomputed rib JSX arrays each frame. Digital Home pre-renders the 7 card slots and a fixed pool of `21` wheel ribs and updates every card's `transform: translate3d(...) scale(...) rotate(...)`, `opacity`, `zIndex`, `visibility`, and every rib's `transform` / `opacity` directly via refs inside a single on-demand `rAF` loop. React state (`setActiveIndex`) only fires when the discrete rounded active card changes.
- **On-Demand & Off-Screen `rAF` Lifecycle**: The `rAF` loop cancels automatically once settled (`pos === goal`), when scrolled off-screen (`IntersectionObserver`), when `document.hidden`, or while `<ProductStage>` is open (`data-orbit-raf-active="true" | "false"`).
- **Reusable `ProductStage` FLIP Handoff**: Clicking the active card (or clicking a distant card to rotate it forward first, or pressing `Enter`/`Space` on the wheel slider, or clicking `Inspect 3D Card`) opens Milestone 4's existing `<ProductStage>` with live FLIP open/close flights (`560ms` / `440ms`), 1px wire, and 3D front/back spin instead of duplicating a separate modal.
- **Digital Home Data, Cart & Themes**: Populated dynamically with all 7 CMS products via `SubscriptionCard` (`size="stage"`), real `PlanVariant` quick-selector radios, and a Quick `Add` button wired strictly through `useCartAnimation().animateAddToCart`. Styled with semantic theme tokens across Light/Dark + all 5 presets, with `html[data-perf="lite"]` removing drop-shadow filters and `prefers-reduced-motion: reduce` jumping directly to targets with zero `rAF` or readout animation.

### Verification Status (Milestone 5 — Parallel Work Mode)
- **Scoped ESLint (read-only, Milestone 5 frontend files)**: Run against `src/components/showcase/OrbitShowcase.tsx` and `src/app/page.tsx` (zero build / dev server restarts while backend agent is active).
- **Full `tsc --noEmit`, `npm run lint`, `npm run build`, and live browser checks**: Deferred to the combined verification pass once both frontend and backend agents finish.

---

## Milestone 6: Bundle Runway (Try the Look)

### Source Files Inspected
- `src/components/showcase/TryTheLook.tsx` @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `shared/storefront.ts` (`RUNWAY_LOOKS` defaults: `autoplayMs: 5000`, `zoomScale: 1.38`, `pinDelayMs: 560`) @ `a3efdf67289fed6986fb6006a3aafe40885837f4`
- `src/index.css` (lines 839–934, 968–985: `@keyframes look-progress`, `.look-cursor` / `.is-view` / `.is-pressed` / `.look-cursor-label`, `.look-pin-pop`, `.look-pin-ring`, `.look-label-in`, `.look-list`, reduced-motion rules) @ `a3efdf67289fed6986fb6006a3aafe40885837f4`

### Destination Files Created / Modified
- **Created**:
  - `src/components/showcase/BundleRunway.tsx` — Multi-device digital subscription bundle runway with 5 curated setups resolved dynamically from live CMS `products` (zero bundle discounts, exact individual CMS pricing), verbatim ring depth table, drag-throw physics, segmented `5000ms` autoplay bar, `1.38×` feet-fixed zoom inspection with staggered breathing hotspot pins, mouse-only `84px → 18px` ring cursor (`45ms` lag), single on-demand `rAF` loop with zero per-frame React state, FLIP `<ProductStage>` handoff, and `CartAnimationContext` quick-add wiring.
- **Modified**:
  - `src/app/page.tsx` — Mounted `<BundleRunway products={products} />` in `HomeContent` and `<BundleRunway />` in `HomeFallback` between `<CustomerReviews />` and `<PopularStrip />`.
  - `src/app/globals.css` — Added `Aura Store Motion System (Milestone 6): Bundle Runway (Try the Look)` styles (`.runway-scene-card`, `.runway-device-frame`, `.runway-device-base`, `@keyframes look-progress`, `.look-cursor*`, `.look-pin-pop`, `.look-pin-ring`, `.look-label-in`, `.look-list`, `html[data-perf="lite"]`, and `@media (prefers-reduced-motion: reduce)` overrides).

### Original Constants, Ring Table & Keyframes Preserved Verbatim
| Parameter / Keyframe | Original Aura Store Value | Ported Value |
| --- | --- | --- |
| Ring depth table (`RING`) | `0: {x:0, s:1, blur:0, o:1}`, `1: {x:0.292, s:0.89, blur:2.4, o:1}`, `2: {x:0.452, s:0.79, blur:4.6, o:0.92}`, `3: {x:0.35, s:0.64, blur:7, o:0.22}`, `4: {x:0.30, s:0.58, blur:8, o:0}` | Identical (`blur` skipped in `html[data-perf="lite"]`) |
| Slide & zoom time constants | `SLIDE_TAU = 0.12s` (snap `0.0005`), `ZOOM_TAU = 0.085s` (snap `0.002`), `dt` capped at `0.05s` | Identical |
| Zoom scale & feet pivot | `zoomScale = 1.38`, `transformOrigin: '50% 100%'`, `zoomAnchor = (1.38 * feetY - (H - 59)) / 0.38`, `drop = belowAnchor * (scale - 1)` | Identical |
| Drag threshold & throw | `DRAG_THRESHOLD = 5px`, EMA `0.7 / 0.3`, `clamp(v * 0.16, -1.5, 1.5)` (zeroed if `now - lastT > 90ms`), click swallowed | Identical |
| Autoplay & timeline | `autoplayMs = 5000ms`, `@keyframes look-progress` (`width: 0% → 100%`), paused on drag / detail / off-screen / hidden / stage-open / reduced-motion | Identical |
| Hotspot pins | `pinDelayMs = 560ms`, `PIN_STAGGER_MS = 100ms`, `PIN_EXIT_MS = 160ms`, `.look-pin-pop` (`420ms cubic-bezier(0.2, 0.9, 0.25, 1.25)`), `.look-pin-ring` (`2.4s ease-out infinite`), counter-scaled `1 / scale` | Identical |
| Mouse-only ring cursor | `84px` ring (`45ms` lag `1 - e^(-dt/0.045)`), `.is-view` blur, `.is-pressed` `18px` dot (`240ms cubic-bezier(0.3, 0.7, 0.3, 1)`), `620ms cubic-bezier(0.7, 0, 0.84, 0)` fill drain | Identical (themed via CSS variables; hidden on touch, lite mode & reduced motion) |

### Intentional Adaptations & Performance Upgrades for Digital Home
- **Device-Scene Compositions (No Clothing Photos / No Inline-SVG Logos)**: Adapted runway fashion photography into 5 multi-device digital subscription scenes (`Cinema Night Setup`, `AI Power Stack`, `Creator & Focus Desk`, `Student Essential Pack`, `Anime & Chill Lounge`) built with CSS 4K TV, ultrabook laptop, tablet, and smartphone frames displaying live Nano Banana 3 banners (`getProductBannerSrc`) and `BrandIcon` medallions.
- **Zero Bundle Discounts & Shopping Safety**: Removed Aura Store's strikethrough bundle discount pricing (`discountType` / `discountValue`). Every piece displays and adds its exact individual CMS `PlanVariant` price through `CartAnimationContext` (exact `+1` cart change per click; "Add all 3 plans" staggers `animateAddToCart` by `140ms` with `silent` on intermediate items and zero checkout/pricing mutations).
- **Zero Per-Frame React State (`rAF` + Direct Ref Mutations)**: Replaced Aura Store's per-frame `setFrame({ pos, zoom })` state updates with direct ref mutations on `figureRefs`, `pinOverlayRefs` (`--pin-inv-scale`), and `cursorWrapRef` inside a single on-demand `rAF` loop (`data-runway-raf-active="true" | "false"`). Cancels cleanly when settled, off-screen (`IntersectionObserver`), `document.hidden`, or while `<ProductStage>` is open.
- **Keyboard, Focus & `<ProductStage>` Handoff**: Clicking any hotspot pin or sidebar thumbnail launches `<ProductStage>` with FLIP origin tracking while pausing Runway `rAF` + autoplay. Supports `ArrowLeft`/`ArrowRight`, `Enter`/`Space` to toggle zoom, and `Escape` to exit zoom (yielding to `<ProductStage>` and `<dialog open>` when open).

### Verification Status (Milestone 6 — Parallel Work Mode)
- **Scoped ESLint (read-only, Milestone 6 frontend files)**: `npx eslint src/components/showcase/BundleRunway.tsx src/app/page.tsx` passed with `0` errors and `0` warnings.
- **Full `tsc --noEmit`, `npm run lint`, `npm run build`, and live browser checks**: Deferred to the combined 6-milestone verification pass once both frontend and backend agents finish.
