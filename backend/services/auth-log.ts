import 'server-only';
import { after } from 'next/server';
import { getCmsDataSource } from '@backend/lib/cms-store';
import { logRedactedError } from '@backend/lib/logger';
import { extractClientIp, type LoginRole } from '@backend/lib/rate-limit';
import { supabaseRpc } from '@backend/lib/supabase-rest';
import { appendActivity } from '@backend/services/activity-log';

/**
 * The login log: who tried to get in, from where, and what changed on accounts.
 *
 * - Supabase mode: `public.auth_events`, one row per hour, action, account and address, deleted after 30
 *   days. Also one line in the server log.
 * - Local mode: `backend/data/audit-log.jsonl`, next to the admin activity.
 *
 * Emails are shortened (`na***@example.com`), and passwords never get here. Logging never blocks or
 * fails the request.
 */
export interface AuthEvent {
  role: LoginRole;
  action:
    | 'LOGIN'
    | 'LOGIN_FAILED'
    | 'LOGIN_BLOCKED'
    | 'PASSWORD_CHECK_FAILED'
    | 'PASSWORD_CHANGED'
    | 'RESET_REQUESTED'
    | 'RESET_BLOCKED'
    | 'ACCOUNT_DELETED';
  /** The email that was typed or that is signed in. */
  account?: string;
  reason?: 'credentials' | '2fa_code';
  /** The signed-in user, when there is one. */
  actorId?: string;
}

const EMAIL_REGEX = /^[^\s@]{1,64}@[a-z0-9.-]{1,190}$/i;

/** Enough to recognise one's own customers. Anything else might be a password typed in the wrong field. */
export function shortenEmail(email: string | undefined): string {
  const clean = email?.trim().toLowerCase() ?? '';
  if (!clean) return '';
  if (!EMAIL_REGEX.test(clean)) return 'invalid';
  const [name, domain] = clean.split('@');
  return `${name.slice(0, name.length > 3 ? 2 : 1)}***@${domain}`;
}

const REPEAT_MS = 60 * 1000;
const lastRecorded = new Map<string, number>();

/** Blocked tries cost an attacker nothing, so each server records the same one once a minute. */
function isRepeat(key: string): boolean {
  const now = Date.now();
  if (now - (lastRecorded.get(key) ?? 0) < REPEAT_MS) return true;
  if (lastRecorded.size >= 5000) lastRecorded.clear();
  lastRecorded.set(key, now);
  return false;
}

export async function recordAuthEvent(request: Request, event: AuthEvent): Promise<void> {
  const { role, action, reason, actorId } = event;
  try {
    const ip = extractClientIp(request);
    const address = ip === 'unknown' ? '' : ip;
    const account = shortenEmail(event.account);
    if (action.endsWith('_BLOCKED') && isRepeat([role, action, account, address].join('\n'))) return;

    if (getCmsDataSource() === 'local') {
      await appendActivity({
        actorId: actorId ?? null,
        actorRole: actorId ? role : 'anonymous',
        action,
        tableName: `${role}_account`,
        // The local admin login ignores the email, so what was typed says nothing
        recordId: role === 'admin' ? (actorId ?? null) : account || null,
        ipAddress: address || null,
        afterState: reason ? { reason } : null,
      });
      return;
    }

    const name = reason === '2fa_code' ? `${action} (2FA code)` : action;
    console.info(
      '[DigitalHome:login]',
      JSON.stringify({ at: new Date().toISOString(), role, action: name, account, address })
    );
    after(async () => {
      const res = await supabaseRpc(
        'log_auth_event',
        { p_role: role, p_action: name, p_account: account, p_address: address },
        { timeoutMs: 5000 }
      );
      if (!res.ok) logRedactedError('login-log', new Error(`log_auth_event failed (${res.status}).`));
    });
  } catch (error) {
    logRedactedError('login-log', error);
  }
}
