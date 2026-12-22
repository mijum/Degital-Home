import 'server-only';
import { NextResponse } from 'next/server';

/**
 * Shared plumbing for the route handlers in `backend/handlers/`.
 * `src/app/api/**\/route.ts` files stay thin: they forward the request (and the dynamic
 * route context) to a handler here and return its response unchanged.
 */

/** The second argument Next.js passes to a dynamic route handler. */
export interface RouteContext<P extends Record<string, string>> {
  params: Promise<P>;
}

export type IdRouteContext = RouteContext<{ id: string }>;
export type FilenameRouteContext = RouteContext<{ filename: string }>;

export type JsonBodyResult =
  | { ok: true; body: unknown }
  | { ok: false; response: NextResponse };

/**
 * Reads a JSON request body. A body that does not parse answers 400 with `errorMessage`
 * (the routes' existing wording, which some routes vary).
 */
export async function readJsonBody(
  request: Request,
  errorMessage = 'Invalid JSON request body.'
): Promise<JsonBodyResult> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: errorMessage }, { status: 400 }),
    };
  }
}

/** `{ error }` JSON response with the given status. */
export function jsonError(error: string, status: number, init?: ResponseInit) {
  return NextResponse.json({ error }, { ...init, status });
}

/**
 * Waits until `ms` have passed since `startedAt`. Supabase Auth answers faster for emails without an
 * account, so answers about logins and sign-ups are never sent before a time that hides the difference.
 */
export async function answerNotBefore(startedAt: number, ms: number): Promise<void> {
  const left = startedAt + ms - Date.now();
  if (left > 0) await new Promise((resolve) => setTimeout(resolve, left));
}
