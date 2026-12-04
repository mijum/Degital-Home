import { Suspense } from 'react';
import { AdminProductsClient } from '@/components/admin/AdminProductsClient';
import { getAdminCmsData } from '@/lib/cms';

async function AdminProductsLoader({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  const [{ data }, query] = await Promise.all([getAdminCmsData(), searchParams]);
  const openNew = query.new === '1';
  const newSeedSuffix = openNew
    ? String(data.products.length + 1001)
    : undefined;
  return (
    <AdminProductsClient
      key={openNew ? `new-${newSeedSuffix}` : 'catalog'}
      initialProducts={data.products}
      initialOpenNew={openNew}
      initialSeedSuffix={newSeedSuffix}
    />
  );
}

export default function AdminProductsPage({
  searchParams,
}: {
  searchParams: Promise<{ new?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminProductsLoader searchParams={searchParams} />
    </Suspense>
  );
}
