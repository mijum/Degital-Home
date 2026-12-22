import 'server-only';
import { NextResponse } from 'next/server';
import {
  beginLogin,
  clearLoginFailures,
  extractClientIp,
  MAX_ACCOUNT_WAIT_SECONDS,
  type LoginRole,
} from '@backend/lib/rate-limit';
import { recordAuthEvent } from '@backend/services/auth-log';
import { isBotCheckConfigured, passesBotCheck } from '@backend/services/bot-check';

/** 429 with the seconds left, in the header and for the countdown in the form. */
export function tooManyTries(
  retryAfterSeconds = 60,
  error = 'Too many attempts. Please wait a moment and try again.',
  extra: object = {}
) {
  return NextResponse.json(
    { error, retryAfterSeconds, ...extra },
    { status: 429, headers: { 'Retry-After': String(retryAfterSeconds) } }
  );
}

export interface LoginGuard {
  /** The answer to send instead of checking the password. */
  refused?: NextResponse;
  /** To add to the answer when the password turns out wrong: what the next try needs. */
  nextTry: { botCheckRequired: boolean; retryAfterSeconds: number };
  /** Call after a successful login. */
  clear: () => Promise<void>;
}

/** Counts a login try before the password is checked; the rules are in `beginLogin`. */
export async function guardLogin(
  request: Request,
  role: LoginRole,
  account: string,
  turnstileToken: unknown,
  typedEmail = account
): Promise<LoginGuard> {
  const ip = extractClientIp(request);
  const botCheckOn = isBotCheckConfigured();
  const attempt = await beginLogin(
    role,
    ip,
    account,
    await passesBotCheck(turnstileToken),
    role === 'customer' && !botCheckOn ? MAX_ACCOUNT_WAIT_SECONDS : 0
  );
  const guard: LoginGuard = {
    nextTry: {
      botCheckRequired: attempt.botCheckNext && botCheckOn,
      retryAfterSeconds: attempt.retryAfterSeconds,
    },
    clear: () => clearLoginFailures(role, ip, account),
  };
  if (attempt.outcome === 'try') return guard;

  await recordAuthEvent(request, { role, action: 'LOGIN_BLOCKED', account: typedEmail });
  guard.refused =
    attempt.outcome === 'wait'
      ? tooManyTries(
          attempt.retryAfterSeconds,
          'Too many failed login attempts. Please wait a moment and try again.',
          guard.nextTry
        )
      : NextResponse.json(
          { error: 'Please complete the "I am human" check and try again.', ...guard.nextTry },
          { status: 403 }
        );
  return guard;
}
