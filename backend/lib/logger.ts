const SENSITIVE_KEY_PATTERN =
  /password|secret|token|authorization|cookie|apikey|service_?role|totp|otp|signature|transaction_id/i;

const BEARER_OR_JWT_PATTERN =
  /\b(?:Bearer\s+[A-Za-z0-9._~+/-]+=*|eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,})\b/g;

const WINDOWS_OR_POSIX_PATH_PATTERN =
  /(?:[A-Za-z]:\\[\\\S]+|\/(?:home|Users|var|etc|app|opt|srv)\/[\S]+)/g;

export function redactString(input: string): string {
  return input
    .replace(BEARER_OR_JWT_PATTERN, '[REDACTED_TOKEN]')
    .replace(WINDOWS_OR_POSIX_PATH_PATTERN, '[REDACTED_PATH]');
}

export function redactSensitiveData(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[TRUNCATED]';
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    return redactString(value);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactString(value.message),
    };
  }
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => redactSensitiveData(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitiveData(v, depth + 1);
      }
    }
    return out;
  }

  return '[UNSERIALIZABLE]';
}

export function logRedactedError(context: string, err: unknown): void {
  const safePayload = redactSensitiveData(err);
  console.error(`[DigitalHome:${context}]`, safePayload);
}
