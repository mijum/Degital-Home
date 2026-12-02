import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { Suspense } from 'react';
import { AdminShell } from '@/components/admin/AdminShell';
import { getAdminSession, getCmsDataSource } from '@/lib/cms';

async function ProtectedAdminContainer({
  children,
}: {
  children: React.ReactNode;
}) {
  await connection();
  const session = await getAdminSession();
  if (!session) {
    redirect('/admin/login');
  }

  return (
    <AdminShell userEmail={session.sub} dataSource={getCmsDataSource()}>
      {children}
    </AdminShell>
  );
}

export default function AdminDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-7xl p-6">
          <div className="glass-card h-96 animate-pulse rounded-3xl p-8" />
        </div>
      }
    >
      <ProtectedAdminContainer>{children}</ProtectedAdminContainer>
    </Suspense>
  );
}
