import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { headers } from 'next/headers';
import { Suspense } from 'react';
import { AnnouncementBanner } from '@/components/layout/AnnouncementBanner';
import { FloatingNavbar } from '@/components/layout/FloatingNavbar';
import { Footer } from '@/components/layout/Footer';
import { HideOnAdmin } from '@/components/layout/HideOnAdmin';
import { TopProgressBar } from '@/components/layout/TopProgressBar';
import { AmbientDust } from '@/components/ui/AmbientDust';
import { CelebrationToast } from '@/components/ui/CelebrationToast';
import { FloatingSupport } from '@/components/ui/FloatingSupport';
import { MotionProvider } from '@/components/ui/MotionProvider';
import { CartAnimationProvider } from '@/context/CartAnimationContext';
import { CartProvider } from '@/context/CartContext';
import { getStorefrontData } from '@/lib/cms';
import { FOUC_THEME_SCRIPT, buildThemeSyncScript } from '@/lib/csp';
import { buildValidatedThemeCss, resolveActiveTheme } from '@/lib/themes';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.APP_URL ||
      process.env.NEXT_PUBLIC_APP_URL ||
      'https://digitalhome.bd'
  ),
  title: 'Digital Home | Premium Subscriptions in Bangladesh (bKash & Nagad)',
  description:
    'Instant digital delivery for Netflix, ChatGPT Plus, Claude Pro, Gemini Advanced, Crunchyroll, Prime Video, and Spotify in BDT with bKash & Nagad support.',
  openGraph: {
    type: 'website',
    siteName: 'Digital Home Bangladesh',
    title: 'Digital Home | Premium Subscriptions in Bangladesh (bKash & Nagad)',
    description:
      'Instant digital delivery for Netflix, ChatGPT Plus, Claude Pro, Gemini Advanced, Crunchyroll, Prime Video, and Spotify in BDT with bKash & Nagad support.',
    locale: 'en_BD',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Digital Home | Premium Subscriptions in Bangladesh (bKash & Nagad)',
    description:
      'Instant digital delivery for Netflix, ChatGPT Plus, Claude Pro, Gemini Advanced, Crunchyroll, Prime Video, and Spotify in BDT with bKash & Nagad support.',
  },
};

async function StorefrontTopChrome({ nonce }: { nonce?: string }) {
  const { siteSettings } = await getStorefrontData();
  const activeTheme = resolveActiveTheme(siteSettings);
  const themeCss = buildValidatedThemeCss(activeTheme);
  const defTheme = siteSettings.default_theme;
  const themeSyncScript =
    defTheme === 'light' || defTheme === 'dark'
      ? buildThemeSyncScript(defTheme)
      : null;

  return (
    <HideOnAdmin>
      <style
        id="digital-home-theme-vars"
        data-active-theme-id={activeTheme.id}
        dangerouslySetInnerHTML={{ __html: themeCss }}
      />
      {themeSyncScript && (
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: themeSyncScript }}
        />
      )}
      <AnnouncementBanner siteSettings={siteSettings} />
      <FloatingNavbar siteSettings={siteSettings} />
    </HideOnAdmin>
  );
}

async function StorefrontBottomChrome() {
  const { siteSettings, products } = await getStorefrontData();
  return (
    <HideOnAdmin>
      <Footer siteSettings={siteSettings} products={products} />
      {siteSettings.show_floating_support !== false && (
        <FloatingSupport siteSettings={siteSettings} />
      )}
    </HideOnAdmin>
  );
}

async function RootHtmlShell({ children }: { children: React.ReactNode }) {
  const nonce = (await headers()).get('x-nonce') ?? undefined;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakartaSans.variable} h-full antialiased`}
    >
      <head>
        <meta
          name="color-scheme"
          content="light dark"
          suppressHydrationWarning
        />
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{ __html: FOUC_THEME_SCRIPT }}
        />
      </head>
      <body className="aurora-canvas min-h-full flex flex-col selection:bg-indigo-500/20 selection:text-indigo-400">
        <MotionProvider>
          <CartProvider>
            <CartAnimationProvider>
              <Suspense fallback={null}>
                <TopProgressBar />
              </Suspense>
              <Suspense fallback={<AmbientDust />}>
                <HideOnAdmin>
                  <AmbientDust />
                </HideOnAdmin>
              </Suspense>
              <a
                href="#main-content"
                className="visually-hidden fixed left-4 top-4 z-50 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-lg"
              >
                Skip to main content
              </a>
              <Suspense
                fallback={<div className="h-[72px] w-full" aria-hidden="true" />}
              >
                <StorefrontTopChrome nonce={nonce} />
              </Suspense>
              <main id="main-content" className="flex-1">
                {children}
              </main>
              <Suspense fallback={null}>
                <StorefrontBottomChrome />
              </Suspense>
              <CelebrationToast />
            </CartAnimationProvider>
          </CartProvider>
        </MotionProvider>
      </body>
    </html>
  );
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <Suspense fallback={null}>
      <RootHtmlShell>{children}</RootHtmlShell>
    </Suspense>
  );
}
