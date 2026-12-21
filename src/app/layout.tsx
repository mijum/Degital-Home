import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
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

const FOUC_THEME_SCRIPT = `try{var s=localStorage.getItem('color-scheme');var d=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var t=(s==='light'||s==='dark')?s:d;var r=document.documentElement;r.setAttribute('data-theme',t);r.classList.remove('light','dark');r.classList.add(t);r.style.colorScheme=t;var m=document.querySelector('meta[name="color-scheme"]');if(m){m.content=(s==='light'||s==='dark')?s:'light dark';}var ua=navigator.userAgent||'';var conn=navigator.connection;var isWv=/FBAN|FBAV|Instagram|Messenger|WhatsApp|Line\\//i.test(ua);var isCoarse=Boolean(window.matchMedia&&window.matchMedia('(pointer: coarse)').matches);var lowHw=isCoarse&&((typeof navigator.hardwareConcurrency==='number'&&navigator.hardwareConcurrency<=4)||(typeof navigator.deviceMemory==='number'&&navigator.deviceMemory<=4));var saveD=Boolean(conn&&conn.saveData);if(isWv||lowHw||saveD){r.dataset.perf='lite';}}catch(e){}`;

async function StorefrontTopChrome() {
  const { siteSettings } = await getStorefrontData();
  const activeTheme = resolveActiveTheme(siteSettings);
  const themeCss = buildValidatedThemeCss(activeTheme);
  const defTheme = siteSettings.default_theme;
  const themeSyncScript =
    defTheme === 'light' || defTheme === 'dark'
      ? `try{var s=localStorage.getItem('color-scheme');if(s!=='light'&&s!=='dark'){var r=document.documentElement;r.setAttribute('data-theme','${defTheme}');r.classList.remove('light','dark');r.classList.add('${defTheme}');r.style.colorScheme='${defTheme}';}}catch(e){}`
      : null;

  return (
    <HideOnAdmin>
      <style
        id="digital-home-theme-vars"
        data-active-theme-id={activeTheme.id}
        dangerouslySetInnerHTML={{ __html: themeCss }}
      />
      {themeSyncScript && (
        <script dangerouslySetInnerHTML={{ __html: themeSyncScript }} />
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

export default function RootLayout({ children }: LayoutProps<'/'>) {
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
        <script dangerouslySetInnerHTML={{ __html: FOUC_THEME_SCRIPT }} />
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
                <StorefrontTopChrome />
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
