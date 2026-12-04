import { Suspense } from 'react';
import { AdminAppearanceClient } from '@/components/admin/AdminAppearanceClient';
import { getAdminCmsData } from '@/lib/cms';

async function AdminAppearanceLoader() {
  const { data } = await getAdminCmsData();
  return <AdminAppearanceClient initialSettings={data.site_settings} />;
}

export default function AdminAppearancePage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminAppearanceLoader />
    </Suspense>
  );
}
