const DEV_FALLBACK_SECRET = 'digital-home-local-dev-secret-2026';

const WEAK_SECRET_LITERALS = new Set([
  DEV_FALLBACK_SECRET,
  'replace-with-random-64-char-secret',
  'change-me',
  'change-me-for-local-dev',
  'secret',
]);

const WEAK_PASSWORDS = new Set([
  'admin123',
  'password',
  'password123',
  'admin',
  '123456',
  '12345678',
  '123456789',
  'qwerty',
  'letmein',
  'change-me-for-local-dev',
  'digitalhome',
]);

export interface ServerEnvConfig {
  nodeEnv: 'development' | 'production' | 'test';
  isProduction: boolean;
  appUrl: string;
  sessionSecret: string;
  supabase: {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
    enabled: boolean;
  };
  admin: {
    allowLocalFallback: boolean;
    localPassword: string;
    allowlistedEmails: string[];
  };
}

export function isWeakPasswordLiteral(password: string): boolean {
  return (
    password.length < 12 || WEAK_PASSWORDS.has(password.trim().toLowerCase())
  );
}

export function isWeakSecretLiteral(secret: string): boolean {
  return (
    !secret ||
    secret.length < 32 ||
    WEAK_SECRET_LITERALS.has(secret.trim().toLowerCase())
  );
}

export function getAppBaseUrl(): string {
  const configured = (
    process.env.APP_URL ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://digitalhome.bd'
  )
    .trim()
    .replace(/\/$/, '');
  return /^https?:\/\//i.test(configured)
    ? configured
    : 'https://digitalhome.bd';
}

export function getValidatedServerEnv(options?: {
  requireSessionSecret?: boolean;
}): ServerEnvConfig {
  const rawNodeEnv = process.env.NODE_ENV;
  const nodeEnv: ServerEnvConfig['nodeEnv'] =
    rawNodeEnv === 'production' || rawNodeEnv === 'test'
      ? rawNodeEnv
      : 'development';
  const isProduction = nodeEnv === 'production';

  const rawSecret = (
    process.env.SESSION_SECRET ||
    process.env.ADMIN_SESSION_SECRET ||
    ''
  ).trim();

  if (options?.requireSessionSecret && isProduction) {
    if (isWeakSecretLiteral(rawSecret)) {
      throw new Error(
        'SESSION_SECRET (or ADMIN_SESSION_SECRET) must be configured in production with at least 32 characters and must not use a default fallback.'
      );
    }
  }

  const sessionSecret = rawSecret || DEV_FALLBACK_SECRET;

  const rawSupabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '')
    .trim()
    .replace(/\/$/, '');
  const rawAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  const rawServiceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  const supabaseUrl =
    /^https?:\/\//i.test(rawSupabaseUrl) &&
    rawSupabaseUrl.toLowerCase() !== 'none'
      ? rawSupabaseUrl
      : '';
  const supabaseAnonKey =
    rawAnonKey && rawAnonKey.toLowerCase() !== 'none' ? rawAnonKey : '';
  const supabaseServiceRoleKey =
    rawServiceKey && rawServiceKey.toLowerCase() !== 'none'
      ? rawServiceKey
      : '';

  const allowLocalFallback =
    !isProduction || process.env.ALLOW_LOCAL_ADMIN_FALLBACK === 'true';
  const localPassword = process.env.ADMIN_PASSWORD ?? '';
  const rawAdminEmails =
    process.env.ADMIN_EMAILS || process.env.ADMIN_EMAIL || '';
  const allowlistedEmails = rawAdminEmails
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  return {
    nodeEnv,
    isProduction,
    appUrl: getAppBaseUrl(),
    sessionSecret,
    supabase: {
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
      serviceRoleKey: supabaseServiceRoleKey,
      enabled: Boolean(supabaseUrl && supabaseAnonKey),
    },
    admin: {
      allowLocalFallback,
      localPassword,
      allowlistedEmails,
    },
  };
}
