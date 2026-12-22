'use client';

import React, { useEffect, useId, useState } from 'react';
import Link from 'next/link';
import {
  Loader2,
  Lock,
  LogIn,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import { isBotCheckOn, TurnstileWidget } from '@/components/ui/TurnstileWidget';

export interface AuthenticatedCustomer {
  id: string;
  email: string;
  fullName: string;
  whatsappNumber?: string;
}

interface CheckoutAuthGateProps {
  onAuthenticated: (user: AuthenticatedCustomer) => void;
}

export function CheckoutAuthGate({ onAuthenticated }: CheckoutAuthGateProps) {
  const authId = useId();
  const [mode, setMode] = useState<'signup' | 'login'>('signup');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsappNumber, setWhatsappNumber] = useState('');
  const [password, setPassword] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [botToken, setBotToken] = useState('');
  const [botCheckRound, setBotCheckRound] = useState(0);
  // Signing in needs the check only after a few failures; the server says when
  const [loginNeedsBotCheck, setLoginNeedsBotCheck] = useState(false);
  const [waitSeconds, setWaitSeconds] = useState(0);
  const showBotCheck = isBotCheckOn && (mode === 'signup' || loginNeedsBotCheck);
  const isWaiting = mode === 'login' && waitSeconds > 0;

  useEffect(() => {
    if (waitSeconds <= 0) return;
    const timer = setTimeout(() => setWaitSeconds(waitSeconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [waitSeconds]);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isSubmitting) return;

    setError(null);
    setInfoMessage(null);
    setIsSubmitting(true);

    try {
      const endpoint =
        mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const body =
        mode === 'signup'
          ? {
              full_name: fullName.trim(),
              email: email.trim(),
              whatsapp_number: whatsappNumber.trim() || undefined,
              password,
              ...(showBotCheck ? { turnstile_token: botToken } : {}),
            }
          : {
              email: email.trim(),
              password,
              ...(showBotCheck ? { turnstile_token: botToken } : {}),
            };

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const payload = (await res.json().catch(() => null)) as {
        ok?: boolean;
        user?: AuthenticatedCustomer;
        requiresEmailConfirmation?: boolean;
        message?: string;
        error?: string;
        botCheckRequired?: boolean;
        retryAfterSeconds?: number;
      } | null;

      if (!res.ok || !payload?.ok) {
        if (mode === 'login') {
          setWaitSeconds(payload?.retryAfterSeconds ?? 0);
          if (payload?.botCheckRequired !== undefined) {
            setLoginNeedsBotCheck(payload.botCheckRequired);
          }
        }
        setError(
          payload?.error ||
            (mode === 'signup'
              ? 'Could not create your account.'
              : 'Invalid email or password.')
        );
        return;
      }

      if (payload.requiresEmailConfirmation) {
        setInfoMessage(
          payload.message ||
            'Account created! Please confirm your email, then sign in.'
        );
        setMode('login');
        return;
      }

      if (payload.user) {
        onAuthenticated(payload.user);
      }
    } catch {
      setError('Network error while authenticating. Please try again.');
    } finally {
      setIsSubmitting(false);
      setBotToken('');
      setBotCheckRound((round) => round + 1);
    }
  };

  const handleForgotPassword = async () => {
    if (isSubmitting) return;
    setError(null);
    setInfoMessage(null);
    if (!email.trim()) {
      setError('Enter your email address above first, then press "Forgot password?" again.');
      return;
    }
    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const payload = (await res.json().catch(() => null)) as {
        message?: string;
        error?: string;
      } | null;
      if (res.ok && payload?.message) setInfoMessage(payload.message);
      else setError(payload?.error || 'Could not send a reset link. Please try again.');
    } catch {
      setError('Network error. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div data-testid="checkout-auth-gate" className="space-y-6">
      <div className="theme-divider border-b pb-4">
        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-indigo-500/12 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-indigo-600 ring-1 ring-indigo-500/25 dark:text-indigo-300">
          <Lock className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Account Required to Order</span>
        </div>
        <h1 className="theme-text-primary text-2xl font-extrabold tracking-tight">
          {mode === 'signup'
            ? 'Create Account to Continue'
            : 'Sign In to Continue'}
        </h1>
        <p className="theme-text-muted mt-1 text-xs font-medium">
          Sign in or create a free Digital Home account so your order history,
          invoice, and warranty stay safely linked to you.
        </p>
      </div>

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Account authentication mode"
        className="glass-inset grid grid-cols-2 gap-1.5 rounded-2xl p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signup'}
          onClick={() => {
            setMode('signup');
            setError(null);
            setInfoMessage(null);
          }}
          className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
            mode === 'signup'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'theme-text-secondary hover:text-indigo-500'
          }`}
        >
          <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Create Account</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === 'login'}
          onClick={() => {
            setMode('login');
            setError(null);
            setInfoMessage(null);
          }}
          className={`flex min-h-10 items-center justify-center gap-1.5 rounded-xl text-xs font-extrabold transition ${
            mode === 'login'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'theme-text-secondary hover:text-indigo-500'
          }`}
        >
          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Sign In</span>
        </button>
      </div>

      <form onSubmit={handleSubmit} method="POST" className="space-y-4">
        {mode === 'signup' && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor={`${authId}-name`}
                className="theme-text-primary mb-1.5 block text-xs font-bold"
              >
                Full Name <span aria-hidden="true">*</span>
              </label>
              <input
                id={`${authId}-name`}
                name="full_name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                autoComplete="name"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Tanvir Ahmed"
                className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor={`${authId}-whatsapp`}
                className="theme-text-primary mb-1.5 block text-xs font-bold"
              >
                WhatsApp Number (optional)
              </label>
              <input
                id={`${authId}-whatsapp`}
                name="whatsapp_number"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={whatsappNumber}
                onChange={(e) => setWhatsappNumber(e.target.value)}
                placeholder="01XXXXXXXXX"
                className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
              />
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor={`${authId}-email`}
            className="theme-text-primary mb-1.5 block text-xs font-bold"
          >
            Email Address <span aria-hidden="true">*</span>
          </label>
          <input
            id={`${authId}-email`}
            name="email"
            type="email"
            required
            autoComplete="email"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
          />
        </div>

        <div>
          <label
            htmlFor={`${authId}-password`}
            className="theme-text-primary mb-1.5 block text-xs font-bold"
          >
            Password <span aria-hidden="true">*</span>
          </label>
          <input
            id={`${authId}-password`}
            name="password"
            type="password"
            required
            minLength={8}
            maxLength={128}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder={
              mode === 'signup' ? 'At least 8 characters' : 'Enter your password'
            }
            className="glass-inset theme-text-primary min-h-12 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm"
          />
        </div>

        {mode === 'login' && (
          <button
            type="button"
            onClick={handleForgotPassword}
            disabled={isSubmitting}
            className="theme-text-accent -mt-1 inline-flex min-h-8 items-center text-xs font-bold hover:underline"
          >
            Forgot password?
          </button>
        )}

        {showBotCheck && (
          <TurnstileWidget key={botCheckRound} onToken={setBotToken} />
        )}

        {error && (
          <div
            role="alert"
            className="rounded-2xl bg-rose-500/15 px-4 py-3 text-xs font-semibold text-rose-500 ring-1 ring-rose-500/30"
          >
            {error}
          </div>
        )}

        {infoMessage && (
          <div
            role="status"
            className="rounded-2xl bg-emerald-500/15 px-4 py-3 text-xs font-semibold text-emerald-600 ring-1 ring-emerald-500/30 dark:text-emerald-300"
          >
            {infoMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting || isWaiting}
          className="brand-cta flex min-h-12 w-full items-center justify-center gap-2 rounded-full px-6 text-sm font-bold text-white shadow-lg ring-1 ring-white/20 transition-transform duration-200 ease-out hover:-translate-y-0.5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>
                {mode === 'signup' ? 'Creating Account...' : 'Signing In...'}
              </span>
            </>
          ) : mode === 'signup' ? (
            <>
              <UserPlus className="h-4 w-4" aria-hidden="true" />
              <span>Create Account &amp; Proceed to Order</span>
            </>
          ) : (
            <>
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>
                {isWaiting ? `Try again in ${waitSeconds} s` : 'Sign In & Proceed to Order'}
              </span>
            </>
          )}
        </button>

        {mode === 'signup' && (
          <p className="theme-text-muted text-center text-xs font-medium">
            By creating an account you accept our{' '}
            <Link href="/terms" className="underline hover:text-indigo-500">
              Terms
            </Link>{' '}
            and{' '}
            <Link href="/privacy" className="underline hover:text-indigo-500">
              Privacy Policy
            </Link>
            .
          </p>
        )}

        <p className="theme-text-muted flex items-center justify-center gap-1.5 text-center text-xs font-medium">
          <ShieldCheck
            className="h-4 w-4 text-emerald-500"
            aria-hidden="true"
          />
          <span>
            Orders can only be placed after signing in — your order data is
            never lost.
          </span>
        </p>
      </form>
    </div>
  );
}
