import { Suspense } from 'react';
import { AdminOrdersClient } from '@/components/admin/AdminOrdersClient';
import { getAdminCmsData } from '@/lib/cms';

async function AdminOrdersLoader() {
  const { data } = await getAdminCmsData();
  return <AdminOrdersClient initialOrders={data.orders} />;
}

export default function AdminOrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminOrdersLoader />
    </Suspense>
  );
}
