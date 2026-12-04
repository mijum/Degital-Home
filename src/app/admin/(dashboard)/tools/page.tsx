import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { AdminToolsClient } from '@/components/admin/AdminToolsClient';
import { requireAdminSession } from '@/lib/cms';

async function AdminToolsLoader() {
  await connection();
  const { errorResponse } = await requireAdminSession();
  if (errorResponse) {
    redirect('/admin/login');
  }
  return <AdminToolsClient />;
}

export default function AdminToolsPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminToolsLoader />
    </Suspense>
  );
}
