import type { Metadata } from 'next';
import { Suspense } from 'react';
import { AccountPageClient } from '@/components/account/AccountPageClient';

export const metadata: Metadata = {
  title: 'My Account | Digital Home Bangladesh',
  description:
    'Sign in or create your Digital Home account to place orders and track your subscription deliveries.',
};

export default function AccountPage() {
  return (
    <Suspense fallback={<AccountPageClient />}>
      <AccountPageClient />
    </Suspense>
  );
}
