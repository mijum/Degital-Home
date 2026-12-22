/**
 * Messages for a failed email link. The address bar carries only one of these codes, never the text:
 * otherwise anybody could make a link that shows their own words on our site.
 */
const AUTH_ERROR_MESSAGES = {
  expired: 'This link has expired or was already used. Please sign in or request a new one.',
  incomplete: 'This link is incomplete. Please open it again from your email, or sign in.',
  busy: 'Too many attempts. Please wait a few minutes and try again.',
  offline: 'Network error while checking this link. Please open it again from your email.',
  failed: 'We could not confirm this link. Please sign in or request a new one.',
} as const;

export type AuthErrorCode = keyof typeof AUTH_ERROR_MESSAGES;

export function getAuthErrorMessage(code: string): string {
  return Object.hasOwn(AUTH_ERROR_MESSAGES, code)
    ? AUTH_ERROR_MESSAGES[code as AuthErrorCode]
    : AUTH_ERROR_MESSAGES.failed;
}
