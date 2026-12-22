import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { logRedactedError } from '@backend/lib/logger';
import { listAllMediaAssets } from '@backend/services/media-library';
import { AdminMediaClient } from '@/components/admin/AdminMediaClient';
import { requireAdminSession } from '@/lib/cms';

async function AdminMediaLoader() {
  await connection();
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) {
    redirect('/admin/login');
  }
  const assets = await listAllMediaAssets().catch((err) => {
    logRedactedError('media-list', err);
    return null;
  });
  return <AdminMediaClient initialAssets={assets ?? []} loadFailed={!assets} />;
}

export default function AdminMediaPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminMediaLoader />
    </Suspense>
  );
}
