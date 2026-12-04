import { Suspense } from 'react';
import { hasLocalPasswordOverride } from '../../../../../backend/lib/auth';
import {
  getValidatedServerEnv,
  isWeakPasswordLiteral,
} from '../../../../../backend/lib/env';
import { isAdminTotpEnabled } from '../../../../../backend/lib/totp';
import { AdminUsersClient } from '@/components/admin/AdminUsersClient';
import { getAdminCmsData } from '@/lib/cms';

async function AdminUsersLoader() {
  const [{ source, session }, hasScryptOverride] = await Promise.all([
    getAdminCmsData(),
    hasLocalPasswordOverride(),
  ]);
  const env = getValidatedServerEnv();
  const strongPw =
    hasScryptOverride ||
    (Boolean(env.admin.localPassword) &&
      !isWeakPasswordLiteral(env.admin.localPassword));

  return (
    <AdminUsersClient
      sessionSub={session.sub}
      sessionProvider={session.provider}
      sessionExpiresAt={session.exp * 1000}
      storageSource={source}
      allowLocalFallback={env.admin.allowLocalFallback}
      supabaseConfigured={env.supabase.enabled}
      strongLocalPassword={strongPw}
      totpEnabled={isAdminTotpEnabled()}
    />
  );
}

export default function AdminUsersPage() {
  return (
    <Suspense
      fallback={
        <div className="glass-card h-80 animate-pulse rounded-3xl p-6" />
      }
    >
      <AdminUsersLoader />
    </Suspense>
  );
}
