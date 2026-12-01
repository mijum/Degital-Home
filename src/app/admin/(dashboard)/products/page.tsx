import { Suspense } from 'react';
import { AdminProductsClient } from '@/components/admin/AdminProductsClient';
import { getAdminCmsData } from '@/lib/cms';

async function AdminProductsLoader() {
  const { data } = await getAdminCmsData();
  return <AdminProductsClient initialProducts={data.products} />;
}

export default function AdminProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminProductsLoader />
    </Suspense>
  );
}
