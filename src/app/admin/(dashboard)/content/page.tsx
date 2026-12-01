import { Suspense } from 'react';
import { AdminContentClient } from '@/components/admin/AdminContentClient';
import { getAdminCmsData } from '@/lib/cms';

async function AdminContentLoader() {
  const { data } = await getAdminCmsData();
  return (
    <AdminContentClient
      initialReviews={data.reviews}
      initialFaqs={data.faqs}
    />
  );
}

export default function AdminContentPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminContentLoader />
    </Suspense>
  );
}
