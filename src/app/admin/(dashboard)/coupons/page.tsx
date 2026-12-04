import { Suspense } from 'react';
import { AdminCouponsClient } from '@/components/admin/AdminCouponsClient';
import { getAdminCmsData } from '@/lib/cms';

async function AdminCouponsLoader() {
  const { data } = await getAdminCmsData();
  return <AdminCouponsClient initialCoupons={data.coupons ?? []} />;
}

export default function AdminCouponsPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminCouponsLoader />
    </Suspense>
  );
}
