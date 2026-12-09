import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Verifying Account | Digital Home Bangladesh',
  robots: {
    index: false,
    follow: false,
  },
};

export default function AuthCallbackLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <>{children}</>;
}
