'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  Loader2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface AdminUsersClientProps {
  sessionSub: string;
  sessionProvider: 'supabase' | 'local';
  sessionExpiresAt: number;
  storageSource: 'supabase' | 'local';
  allowLocalFallback: boolean;
  supabaseConfigured: boolean;
  strongLocalPassword: boolean;
  totpEnabled?: boolean;
}

export function AdminUsersClient({
  sessionSub,
  sessionProvider,
  sessionExpiresAt,
  storageSource,
  allowLocalFallback,
  supabaseConfigured,
  strongLocalPassword,
  totpEnabled = false,
}: AdminUsersClientProps) {
  const router = useRouter();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('');
    setError('');
    if (newPassword.length < 12) {
      setError('New password must be at least 12 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch('/api/admin/auth/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        error?: string;
        ok?: boolean;
      };
      if (!res.ok) {
        setError(json.error || 'Failed to update admin password.');
        return;
      }
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setStatus(
        'Local admin password updated (scrypt hash saved & older sessions invalidated). Redirecting to sign in...'
      );
      setTimeout(() => {
        router.push('/admin/login');
        router.refresh();
      }, 900);
    } catch {
      setError('Network error updating admin password.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="glass-card rounded-3xl p-6">
        <h1 className="theme-text-primary flex items-center gap-2 text-xl font-extrabold">
          <ShieldCheck className="theme-text-accent h-5 w-5" aria-hidden="true" />
          <span>Users &amp; Security</span>
        </h1>
        <p className="theme-text-muted mt-0.5 text-xs font-medium">
          Inspect your active signed session, security posture checks, and
          update the local CMS administrator password.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Session & Posture */}
        <div className="glass-card space-y-4 rounded-3xl p-6">
          <h2 className="theme-text-primary flex items-center gap-2 text-sm font-extrabold">
            <UserCheck className="theme-text-accent h-4 w-4" aria-hidden="true" />
            <span>Active Session &amp; Security Posture</span>
          </h2>

          <div className="space-y-2.5 text-xs">
            <div className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3">
              <span className="theme-text-muted font-semibold">Signed In As</span>
              <span className="theme-text-primary font-extrabold">{sessionSub}</span>
            </div>
            <div className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3">
              <span className="theme-text-muted font-semibold">Auth Provider</span>
              <span className="theme-chip rounded-full px-2.5 py-0.5 text-[11px] font-bold uppercase">
                {sessionProvider}
              </span>
            </div>
            <div className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3">
              <span className="theme-text-muted font-semibold">Session Expires</span>
              <span className="theme-text-primary font-bold">
                {new Date(sessionExpiresAt).toLocaleString()}
              </span>
            </div>
            <div className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3">
              <span className="theme-text-muted font-semibold">Storage Engine</span>
              <span className="theme-text-primary font-bold">
                {storageSource === 'supabase' ? 'Supabase Cloud' : 'Local JSON Store'}
              </span>
            </div>
            <div className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3">
              <span className="theme-text-muted font-semibold">
                Supabase Connection
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  supabaseConfigured
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-amber-500/15 text-amber-500'
                }`}
              >
                {supabaseConfigured ? 'Connected' : 'Local Mode'}
              </span>
            </div>
            <div className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3">
              <span className="theme-text-muted font-semibold">
                2FA Authenticator (TOTP)
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  totpEnabled
                    ? 'bg-emerald-500/15 text-emerald-500'
                    : 'bg-slate-400/20 text-slate-400'
                }`}
              >
                {totpEnabled ? 'Enforced' : 'Optional (Set ADMIN_TOTP_SECRET)'}
              </span>
            </div>
            <div className="glass-inset flex items-center justify-between rounded-2xl px-4 py-3">
              <span className="theme-text-muted font-semibold">
                CSRF / Rate Limit / CSP
              </span>
              <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-500">
                Active
              </span>
            </div>
          </div>

          {allowLocalFallback && !strongLocalPassword && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-2xl bg-amber-500/15 p-3.5 text-xs font-bold text-amber-500 ring-1 ring-amber-500/35"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Weak local fallback password detected! Replace the default or
                weak local bootstrap password immediately using the scrypt password
                form on this page (minimum 12 characters with diversity; blocked
                automatically in production).
              </span>
            </div>
          )}
        </div>

        {/* Change Local Password */}
        <form
          onSubmit={handlePasswordChange}
          className="glass-card space-y-4 rounded-3xl p-6"
        >
          <h2 className="theme-text-primary flex items-center gap-2 text-sm font-extrabold">
            <KeyRound className="theme-text-accent h-4 w-4" aria-hidden="true" />
            <span>Change Local Admin Password</span>
          </h2>

          {sessionProvider !== 'local' ? (
            <div className="glass-inset rounded-2xl p-4 text-xs font-medium leading-relaxed">
              You are authenticated via Supabase Auth. Manage your password and
              MFA directly inside the Supabase Auth dashboard.
            </div>
          ) : (
            <>
              {error && (
                <div
                  role="alert"
                  className="rounded-2xl bg-rose-500/10 px-4 py-2.5 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30"
                >
                  {error}
                </div>
              )}

              {status && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-2xl bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-500 ring-1 ring-emerald-500/30"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{status}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="cur-pw"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Current Password *
                </label>
                <input
                  id="cur-pw"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>

              <div>
                <label
                  htmlFor="new-pw"
                  className="theme-text-primary block text-xs font-bold"
                >
                  New Password (min 12 chars) *
                </label>
                <input
                  id="new-pw"
                  type="password"
                  required
                  minLength={12}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>

              <div>
                <label
                  htmlFor="confirm-pw"
                  className="theme-text-primary block text-xs font-bold"
                >
                  Confirm New Password *
                </label>
                <input
                  id="confirm-pw"
                  type="password"
                  required
                  minLength={12}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="glass-inset theme-text-primary mt-1 h-10 w-full rounded-xl px-3 text-xs font-medium"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 py-2.5 text-xs font-bold text-white shadow-md transition-transform active:scale-[0.97] disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{saving ? 'Updating...' : 'Update Local Password'}</span>
              </button>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
