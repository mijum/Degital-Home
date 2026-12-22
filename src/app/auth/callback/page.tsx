'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, CheckCircle2, Loader2, UserCheck } from 'lucide-react';
import { GlassCard } from '@/components/ui/GlassCard';
import { getAuthErrorMessage, type AuthErrorCode } from '@/lib/auth-messages';

type LinkResult = { email: string; recovery: boolean } | { error: AuthErrorCode };

async function postCallback(body: object): Promise<{ email?: string } | { error: AuthErrorCode }> {
  const res = await fetch('/api/auth/callback', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }).catch(() => null);
  if (!res) return { error: 'offline' };
  if (!res.ok) {
    return { error: res.status === 429 ? 'busy' : res.status === 401 ? 'expired' : 'failed' };
  }
  return (await res.json().catch(() => ({}))) as { email?: string };
}

/** Reads the link, removes its secret from the address bar, and asks the server whose account it is. */
async function openLink(): Promise<LinkResult> {
  const search = new URLSearchParams(window.location.search);
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  window.history.replaceState(null, '', window.location.pathname);

  if ([search, hash].some((p) => p.has('error') || p.has('error_description'))) {
    const code = search.get('error_code') || hash.get('error_code');
    return { error: code === 'otp_expired' ? 'expired' : 'failed' };
  }
  const accessToken = hash.get('access_token');
  const tokenHash = search.get('token_hash');
  const type = hash.get('type') || search.get('type') || 'signup';
  if (!accessToken && !tokenHash) return { error: 'incomplete' };

  const result = await postCallback(
    accessToken ? { access_token: accessToken } : { token_hash: tokenHash, type }
  );
  if ('error' in result) return result;
  return result.email
    ? { email: result.email, recovery: type === 'recovery' }
    : { error: 'failed' };
}

export default function AuthCallbackPage() {
  const router = useRouter();
  const opening = useRef<Promise<LinkResult> | null>(null);
  const [link, setLink] = useState<{ email: string; recovery: boolean } | null>(null);
  const [status, setStatus] = useState<'verifying' | 'confirm' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Checking your link...');
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    // A link works once, and React may run this effect twice
    opening.current ??= openLink();
    void opening.current.then((result) => {
      if (!active) return;
      if ('error' in result) {
        setStatus('error');
        setMessage(getAuthErrorMessage(result.error));
      } else {
        setLink(result);
        setStatus('confirm');
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleContinue = async () => {
    if (!link || isSubmitting) return;
    setIsSubmitting(true);
    const result = await postCallback({ confirm_email: link.email });
    if ('error' in result) {
      setStatus('error');
      setMessage(getAuthErrorMessage(result.error));
      return;
    }
    window.dispatchEvent(new Event('digital-home-auth-updated'));
    setStatus('success');
    setMessage(
      link.recovery ? 'Now choose your new password...' : 'Taking you to your account...'
    );
    router.replace(link.recovery ? '/account?recovery=1' : '/account?verified=1');
  };

  return (
    <div className="mx-auto w-full max-w-md px-4 py-16 sm:px-6">
      <GlassCard tier="lg" className="rounded-3xl p-8 text-center">
        <div className="relative z-10 flex flex-col items-center gap-4">
          {status === 'verifying' && (
            <div className="theme-chip flex h-14 w-14 items-center justify-center rounded-full">
              <Loader2 className="h-7 w-7 animate-spin" aria-hidden="true" />
            </div>
          )}
          {status === 'confirm' && (
            <div className="theme-chip flex h-14 w-14 items-center justify-center rounded-full">
              <UserCheck className="h-7 w-7" aria-hidden="true" />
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
            {
              {
                verifying: 'Checking Your Link',
                confirm: 'Is This Your Account?',
                success: 'You Are Signed In',
                error: 'This Link Did Not Work',
              }[status]
            }
          </h1>
          {status === 'confirm' && link ? (
            <>
              <p className="theme-text-secondary text-xs font-medium leading-relaxed">
                This link signs you in as{' '}
                <strong className="theme-text-primary break-all">{link.email}</strong>. If that is
                not your email address, do not continue: somebody else sent you this link.
              </p>
              <button
                type="button"
                onClick={handleContinue}
                disabled={isSubmitting}
                className="brand-cta mt-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-6 text-xs font-bold text-white disabled:opacity-70"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                <span>Yes, continue</span>
              </button>
              <Link
                href="/"
                className="theme-text-secondary inline-flex min-h-10 items-center px-4 text-xs font-bold hover:underline"
              >
                No, this is not me
              </Link>
            </>
          ) : (
            <>
              <p
                role={status === 'error' ? 'alert' : 'status'}
                className="theme-text-secondary text-xs font-medium leading-relaxed"
              >
                {message}
              </p>
              <Link
                href="/account"
                className="glass-pill theme-text-primary mt-2 inline-flex min-h-10 items-center justify-center rounded-full px-5 text-xs font-bold"
              >
                Go to My Account
              </Link>
            </>
          )}
        </div>
      </GlassCard>
    </div>
  );
}
