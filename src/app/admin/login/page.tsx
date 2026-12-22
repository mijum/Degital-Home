'use client';

import React, { Suspense, useEffect, useId, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Eye, EyeOff, Loader2, Lock, ShieldCheck } from 'lucide-react';
import { TurnstileWidget } from '@/components/ui/TurnstileWidget';

function sanitizeAdminNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith('/')) return '/admin';
  if (
    raw.startsWith('//') ||
    raw.includes('\\') ||
    /[\u0000-\u001f\u007f]/.test(raw)
  ) {
    return '/admin';
  }
  try {
    const parsed = new URL(raw, 'http://localhost');
    if (parsed.origin !== 'http://localhost') {
      return '/admin';
    }
    const { pathname, search } = parsed;
    if (pathname !== '/admin' && !pathname.startsWith('/admin/')) {
      return '/admin';
    }
    if (
      pathname === '/admin/login' ||
      pathname.startsWith('/admin/login/')
    ) {
      return '/admin';
    }
    return `${pathname}${search}`;
  } catch {
    return '/admin';
  }
}

function NextPathReader({
  onResolve,
}: {
  onResolve: (path: string) => void;
}) {
  const searchParams = useSearchParams();
  const rawNext = searchParams.get('next');
  useEffect(() => {
    onResolve(sanitizeAdminNextPath(rawNext));
  }, [rawNext, onResolve]);
  return null;
}

function AdminLoginForm() {
  const router = useRouter();
  const [nextPath, setNextPath] = useState('/admin');

  const emailId = useId();
  const passwordId = useId();
  const totpId = useId();

  const [email, setEmail] = useState('admin@digitalhome.local');
  const [password, setPassword] = useState('');
  const [totpCode, setTotpCode] = useState('');
  const [showTotpField, setShowTotpField] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [needsBotCheck, setNeedsBotCheck] = useState(false);
  const [botToken, setBotToken] = useState('');
  const [botCheckRound, setBotCheckRound] = useState(0);

  useEffect(() => {
    if (waitSeconds <= 0) return;
    const timer = setTimeout(() => setWaitSeconds(waitSeconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [waitSeconds]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsSubmitting(true);

    try {
      const res = await fetch('/api/admin/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          ...(totpCode.trim() ? { totpCode: totpCode.trim() } : {}),
          ...(needsBotCheck ? { turnstile_token: botToken } : {}),
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        totpRequired?: boolean;
        botCheckRequired?: boolean;
        retryAfterSeconds?: number;
      };
      if (!res.ok) {
        if (data.totpRequired) {
          setShowTotpField(true);
        }
        setWaitSeconds(data.retryAfterSeconds ?? 0);
        setNeedsBotCheck(Boolean(data.botCheckRequired));
        // A token works once, so each try needs a new check
        setBotToken('');
        setBotCheckRound((round) => round + 1);
        setError(data.error || `Authentication failed (HTTP ${res.status}).`);
        setIsSubmitting(false);
        return;
      }

      const targetNextPath =
        typeof window !== 'undefined'
          ? sanitizeAdminNextPath(
              new URLSearchParams(window.location.search).get('next')
            )
          : nextPath;

      router.push(targetNextPath);
      router.refresh();
    } catch {
      setError('Network error while signing in.');
      setIsSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="glass-card mx-auto w-full max-w-md rounded-3xl p-7 sm:p-9"
    >
      <Suspense fallback={null}>
        <NextPathReader onResolve={setNextPath} />
      </Suspense>
      <div className="mb-6 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-lg shadow-indigo-500/25">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="theme-text-primary text-xl font-extrabold tracking-tight">
              Digital Home CMS
            </h1>
            <p className="theme-text-muted text-xs font-medium">
              Admin Portal Sign In
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-bold text-emerald-500 ring-1 ring-emerald-500/30">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Protected
        </span>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-2xl bg-rose-500/15 px-4 py-3 text-xs font-bold text-rose-500 ring-1 ring-rose-500/30"
        >
          {error}
        </div>
      )}

      <div className="space-y-4">
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={emailId}
            className="theme-text-primary text-xs font-bold"
          >
            Admin Email
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="username"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="admin@digitalhome.bd"
            className="glass-inset theme-text-primary h-11 rounded-2xl px-4 text-sm font-medium"
          />
          <span className="theme-text-muted text-[11px]">
            Used for Supabase Auth; optional in local `.env.local` dev mode.
          </span>
        </div>

        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={passwordId}
            className="theme-text-primary text-xs font-bold"
          >
            Password <span aria-hidden="true">*</span>
          </label>
          <div className="relative flex items-center">
            <input
              id={passwordId}
              name="password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter admin password"
              className="glass-inset theme-text-primary h-11 w-full rounded-2xl pl-4 pr-11 text-sm font-medium"
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-pressed={showPassword}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="theme-text-muted absolute right-2 flex h-8 w-8 items-center justify-center rounded-full transition hover:text-indigo-500"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Eye className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
        </div>

        {showTotpField && (
          <div className="flex flex-col gap-1.5">
            <label
              htmlFor={totpId}
              className="theme-text-primary text-xs font-bold"
            >
              2FA Authenticator Code (6 digits) *
            </label>
            <input
              id={totpId}
              name="totpCode"
              type="text"
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              autoComplete="one-time-code"
              value={totpCode}
              onChange={(e) =>
                setTotpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))
              }
              placeholder="123456"
              className="glass-inset theme-text-primary h-11 rounded-2xl px-4 font-mono text-sm font-bold tracking-widest"
            />
          </div>
        )}
      </div>

      {needsBotCheck && (
        <div className="mt-5">
          <TurnstileWidget key={botCheckRound} onToken={setBotToken} />
        </div>
      )}

      <button
        type="submit"
        disabled={isSubmitting || waitSeconds > 0 || (needsBotCheck && !botToken)}
        className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition-transform duration-150 hover:from-indigo-500 hover:to-violet-500 active:scale-[0.97] disabled:opacity-60"
      >
        {isSubmitting && (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span>
          {isSubmitting
            ? 'Signing in...'
            : waitSeconds > 0
              ? `Try again in ${waitSeconds}s`
              : 'Sign In to Admin CMS'}
        </span>
      </button>

      <div className="mt-5 flex items-center justify-between text-xs font-semibold">
        <Link
          href="/"
          prefetch={true}
          className="theme-text-secondary inline-flex items-center gap-1.5 transition-transform duration-150 hover:text-indigo-500 active:scale-[0.97]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Storefront
        </Link>
        <span className="theme-text-muted text-[11px]">
          Local dev mode supported
        </span>
      </div>
    </form>
  );
}

export default function AdminLoginPage() {
  return (
    <section className="mx-auto flex min-h-[calc(100vh-140px)] max-w-5xl items-center justify-center px-4 py-12 sm:px-6">
      <AdminLoginForm />
    </section>
  );
}
