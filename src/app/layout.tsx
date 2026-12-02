import type { Metadata } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import { Suspense } from 'react';
import { FloatingNavbar } from '@/components/layout/FloatingNavbar';
import { Footer } from '@/components/layout/Footer';
import { HideOnAdmin } from '@/components/layout/HideOnAdmin';
import { TopProgressBar } from '@/components/layout/TopProgressBar';
import { AmbientAuroraBackground } from '@/components/ui/AmbientAuroraBackground';
import { CelebrationToast } from '@/components/ui/CelebrationToast';
import { FloatingSupport } from '@/components/ui/FloatingSupport';
import { CartProvider } from '@/context/CartContext';
import { getStorefrontData } from '@/lib/cms';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'Digital Home | Premium Subscriptions in Bangladesh (bKash & Nagad)',
  description:
    'Instant digital delivery for Netflix, ChatGPT Plus, Claude Pro, Gemini Advanced, Crunchyroll, Prime Video, and Spotify in BDT with bKash & Nagad support.',
};

const FOUC_THEME_SCRIPT = `try{var m=document.querySelector('meta[name="color-scheme"]');if(m){var s=localStorage.getItem('color-scheme');m.content=(s==='light'||s==='dark')?s:'light dark';}}catch(e){}`;

async function StorefrontBottomChrome() {
  const { siteSettings, products } = await getStorefrontData();
  return (
    <HideOnAdmin>
      <Footer siteSettings={siteSettings} products={products} />
      <FloatingSupport siteSettings={siteSettings} />
    </HideOnAdmin>
  );
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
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
        <CartProvider>
          <Suspense fallback={null}>
            <TopProgressBar />
          </Suspense>
          <AmbientAuroraBackground />
          <a
            href="#main-content"
            className="visually-hidden fixed left-4 top-4 z-50 rounded-full bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-lg"
          >
            Skip to main content
          </a>
          <Suspense fallback={null}>
            <HideOnAdmin>
              <FloatingNavbar />
            </HideOnAdmin>
          </Suspense>
          <main id="main-content" className="flex-1">
            {children}
          </main>
          <Suspense
            fallback={
              <HideOnAdmin>
                <Footer />
                <FloatingSupport />
              </HideOnAdmin>
            }
          >
            <StorefrontBottomChrome />
          </Suspense>
          <CelebrationToast />
        </CartProvider>
      </body>
    </html>
  );
}
