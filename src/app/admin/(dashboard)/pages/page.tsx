import { Suspense } from 'react';
import { AdminPagesClient } from '@/components/admin/AdminPagesClient';
import { getAdminCmsData } from '@/lib/cms';

async function AdminPagesLoader() {
  const { data } = await getAdminCmsData();
  return (
    <AdminPagesClient
      initialSettings={data.site_settings}
      products={data.products}
    />
  );
}

export default function AdminPagesPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminPagesLoader />
    </Suspense>
  );
}
