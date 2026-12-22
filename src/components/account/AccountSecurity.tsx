'use client';

import React, { useState } from 'react';
import { KeyRound, Trash2 } from 'lucide-react';

const inputClass =
  'glass-sm theme-text-primary min-h-11 w-full rounded-xl px-3.5 text-base font-medium placeholder:text-slate-400 sm:text-sm';
const labelClass = 'theme-text-primary mb-1.5 block text-xs font-bold';

async function send(url: string, method: string, body: object): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    if (res.ok) return null;
    const payload = (await res.json().catch(() => null)) as { error?: string } | null;
    return payload?.error || 'Something went wrong. Please try again.';
  } catch {
    return 'Network error. Please try again.';
  }
}

interface AccountSecurityProps {
  /** Arrived through a reset link, so the current password is not asked for. */
  recovery: boolean;
  onRecoveryEnd: () => void;
  onMessage: (type: 'success' | 'error', text: string) => void;
  onDeleted: () => void;
}

export function AccountSecurity({
  recovery,
  onRecoveryEnd,
  onMessage,
  onDeleted,
}: AccountSecurityProps) {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [busy, setBusy] = useState(false);

  const changePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const error = await send('/api/auth/password', 'POST', {
      password: next,
      ...(recovery ? {} : { current_password: current }),
    });
    setBusy(false);
    if (error) {
      onMessage('error', error);
      return;
    }
    setCurrent('');
    setNext('');
    onRecoveryEnd();
    onMessage('success', 'Your password is changed. Other devices have been signed out.');
  };

  const deleteAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const error = await send('/api/auth/account', 'DELETE', { current_password: deletePassword });
    setBusy(false);
    if (error) onMessage('error', error);
    else onDeleted();
  };

  return (
    <div className="space-y-3">
      <form
        onSubmit={changePassword}
        data-testid="change-password"
        className="glass-inset space-y-3 rounded-2xl p-4"
      >
        <h2 className="theme-text-primary flex items-center gap-2 text-sm font-extrabold uppercase tracking-wider">
          <KeyRound className="h-4 w-4 text-indigo-500" aria-hidden="true" />
          <span>{recovery ? 'Set New Password' : 'Change Password'}</span>
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {!recovery && (
            <div>
              <label htmlFor="account-current-password" className={labelClass}>
                Current password
              </label>
              <input
                id="account-current-password"
                type="password"
                required
                maxLength={128}
                autoComplete="current-password"
                value={current}
                onChange={(e) => setCurrent(e.target.value)}
                className={inputClass}
              />
            </div>
          )}
          <div>
            <label htmlFor="account-new-password" className={labelClass}>
              New password
            </label>
            <input
              id="account-new-password"
              type="password"
              required
              minLength={8}
              maxLength={128}
              autoComplete="new-password"
              value={next}
              onChange={(e) => setNext(e.target.value)}
              placeholder="At least 8 characters"
              className={inputClass}
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={busy}
          className="brand-cta min-h-11 rounded-full px-5 text-xs font-bold text-white disabled:opacity-70"
        >
          Update password
        </button>
      </form>

      <div className="glass-inset rounded-2xl p-4">
        {!deleting ? (
          <button
            type="button"
            onClick={() => setDeleting(true)}
            className="theme-text-secondary inline-flex min-h-10 items-center gap-2 text-xs font-bold transition hover:text-rose-500"
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>Delete my account</span>
          </button>
        ) : (
          <form onSubmit={deleteAccount} data-testid="delete-account" className="space-y-3">
            <h2 className="theme-text-primary text-sm font-extrabold">Delete your account?</h2>
            <p className="theme-text-secondary text-xs font-medium leading-relaxed">
              This removes your login, name, email and phone numbers and cannot be undone. We keep the
              order number, plan, amount and payment ID for our records. We will no longer be able to
              look up your orders, so finish any warranty request first.
            </p>
            <div className="max-w-sm">
              <label htmlFor="account-delete-password" className={labelClass}>
                Current password
              </label>
              <input
                id="account-delete-password"
                type="password"
                required
                maxLength={128}
                autoComplete="current-password"
                value={deletePassword}
                onChange={(e) => setDeletePassword(e.target.value)}
                className={inputClass}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                disabled={busy}
                className="min-h-11 rounded-full bg-rose-600 px-5 text-xs font-bold text-white disabled:opacity-70"
              >
                Delete account
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleting(false);
                  setDeletePassword('');
                }}
                className="glass-pill theme-text-secondary min-h-11 rounded-full px-5 text-xs font-bold"
              >
                Keep account
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
