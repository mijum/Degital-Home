export function isSafeHttpsUrl(
  value: unknown,
  maxLength = 500
): value is string {
  if (typeof value !== 'string') return false;
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;
  const trimmed = value.trim();
  const limit =
    typeof maxLength === 'number' && Number.isFinite(maxLength) && maxLength > 0
      ? maxLength
      : 500;
  if (!trimmed || trimmed.length > limit) return false;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return false;
    if (!parsed.hostname || parsed.hostname.includes('..')) return false;
    if (parsed.username || parsed.password) return false;
    return true;
  } catch {
    return false;
  }
}

export function safeExternalHref(
  value: unknown,
  fallback = '#'
): string {
  if (isSafeHttpsUrl(value)) {
    return value.trim();
  }
  return isSafeHttpsUrl(fallback) ? fallback.trim() : '#';
}
