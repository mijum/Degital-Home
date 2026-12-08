'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';

export default function AuthCallbackPage() {
  const router = useRouter();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>(
    'verifying'
  );
  const [message, setMessage] = useState(
    'Confirming your Digital Home account...'
  );

  useEffect(() => {
    let active = true;

    async function completeCallback() {
      const searchParams = new URLSearchParams(window.location.search);
      const hashRaw = window.location.hash.startsWith('#')
        ? window.location.hash.slice(1)
        : window.location.hash;
      const hashParams = new URLSearchParams(hashRaw);

      const errorDesc =
        searchParams.get('error_description') ||
        hashParams.get('error_description') ||
        searchParams.get('error') ||
        hashParams.get('error');

      if (errorDesc) {
        const cleanErr = errorDesc.slice(0, 180);
        if (!active) return;
        setStatus('error');
        setMessage(cleanErr);
        window.setTimeout(() => {
          router.replace(`/account?auth_error=${encodeURIComponent(cleanErr)}`);
        }, 1200);
        return;
      }

      const accessToken = hashParams.get('access_token') || '';
      const tokenHash = searchParams.get('token_hash') || '';
      const type =
        hashParams.get('type') || searchParams.get('type') || 'signup';

      if (!accessToken && !tokenHash) {
        if (!active) return;
        setStatus('error');
        setMessage('Missing confirmation token. Please sign in or request a new email.');
        window.setTimeout(() => {
          router.replace(
            '/account?auth_error=' +
              encodeURIComponent(
                'Confirmation link is incomplete or expired. Please sign in.'
              )
          );
        }, 1200);
        return;
      }

      try {
        const res = await fetch('/api/auth/callback', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(accessToken ? { access_token: accessToken } : {}),
            ...(tokenHash ? { token_hash: tokenHash } : {}),
            type,
          }),
        });

        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;

        if (!res.ok || !payload?.ok) {
          const errText =
            payload?.error || 'Could not verify your confirmation link.';
          if (!active) return;
          setStatus('error');
          setMessage(errText);
          window.setTimeout(() => {
            router.replace(`/account?auth_error=${encodeURIComponent(errText)}`);
          }, 1200);
          return;
        }

        window.dispatchEvent(new Event('digital-home-auth-updated'));
        if (!active) return;
        setStatus('success');
        setMessage(
          type === 'recovery'
            ? 'Verified! Redirecting to set your new password...'
            : 'Email confirmed! Redirecting to your account...'
        );
        const dest =
          type === 'recovery' ? '/account?recovery=1' : '/account?verified=1';
        router.replace(dest);
      } catch {
        if (!active) return;
        setStatus('error');
        setMessage('Network error while confirming your account.');
      }
    }

    void completeCallback();
    return () => {
      active = false;
    };
  }, [router]);

  return (
    <div className="mx-auto w-full max-w-md px-4 py-16 sm:px-6">
      <GlassCard tier="lg" className="rounded-3xl p-8 text-center">
        <div className="relative z-10 flex flex-col items-center gap-4">
          {status === 'verifying' && (
            <div className="theme-chip flex h-14 w-14 items-center justify-center rounded-full">
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
            </div>
          )}
          {status === 'success' && (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500 ring-1 ring-emerald-500/30">
              <CheckCircle2 className="h-7 w-7" aria-hidden="true" />
            </div>
          )}
          {status === 'error' && (
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-rose-500/15 text-rose-500 ring-1 ring-rose-500/30">
              <AlertCircle className="h-7 w-7" aria-hidden="true" />
            </div>
          )}

          <h1 className="theme-text-primary text-lg font-extrabold">
            {status === 'verifying'
              ? 'Verifying Your Email'
              : status === 'success'
                ? 'Verification Complete'
                : 'Verification Issue'}
          </h1>
          <p className="theme-text-secondary text-xs font-medium leading-relaxed">
            {message}
          </p>

          <Link
            href="/account"
            className="glass-pill theme-text-primary mt-2 inline-flex min-h-10 items-center justify-center rounded-full px-5 text-xs font-bold"
          >
            Go to My Account
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}
