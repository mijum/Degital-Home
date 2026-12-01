import { Suspense } from 'react';
import { AdminSettingsClient } from '@/components/admin/AdminSettingsClient';
import { getAdminCmsData } from '@/lib/cms';

async function AdminSettingsLoader() {
  const { data } = await getAdminCmsData();
  return <AdminSettingsClient initialSettings={data.site_settings} />;
}

export default function AdminSettingsPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminSettingsLoader />
    </Suspense>
  );
}
