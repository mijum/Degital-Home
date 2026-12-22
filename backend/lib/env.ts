const DEV_FALLBACK_SECRET = 'digital-home-local-dev-secret-2026';

const WEAK_SECRET_LITERALS = new Set([
  DEV_FALLBACK_SECRET,
  'replace-with-random-64-char-secret',
  'replace-with-random-64-char-hex-secret-at-least-32-chars',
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
  'replace-with-strong-16-char-admin-passphrase',
  'digitalhome',
]);

const SEQUENTIAL_RUNS = [
  '012345',
  '123456',
  '234567',
  '345678',
  '456789',
  '987654',
  '876543',
  '765432',
  '654321',
  '543210',
  'abcdef',
  'bcdefg',
  'qwerty',
  'asdfgh',
  'zxcvbn',
];

const PREDICTABLE_PASSWORD_REGEX =
  /^(?:admin|password|passcode|digitalhome|welcome|letmein|qwerty|root|superuser)[-_!@#$%^&*0-9.]*$/i;

const BASE32_ALPHABET_REGEX = /^[A-Z2-7]+$/;

export interface ServerEnvConfig {
  nodeEnv: 'development' | 'production' | 'test';
  isProduction: boolean;
  dataMode: 'supabase' | 'local';
  appUrl: string;
  sessionSecret: string;
  supabase: {
    url: string;
    anonKey: string;
    serviceRoleKey: string;
    enabled: boolean;
    misconfigured: boolean;
    misconfigurationReason?: string;
  };
  admin: {
    allowLocalFallback: boolean;
    allowLocalFallbackRequested: boolean;
    authConflict: boolean;
    localPassword: string;
    allowlistedEmails: string[];
    totpSecret: string;
    totpEnabled: boolean;
  };
}

export function getPasswordPolicyError(password: string): string | null {
  if (typeof password !== 'string') {
    return 'Password must be a string.';
  }
  const trimmed = password.trim();
  if (trimmed.length < 12) {
    return 'Password must be at least 12 characters long.';
  }

  const lower = trimmed.toLowerCase();
  if (
    WEAK_PASSWORDS.has(lower) ||
    PREDICTABLE_PASSWORD_REGEX.test(trimmed)
  ) {
    return 'Password uses a predictable or commonly guessed pattern.';
  }

  if (/(.)\1{3,}/.test(trimmed) || /^(.{1,4})\1+$/.test(trimmed)) {
    return 'Password cannot contain repeated characters or repeating patterns.';
  }

  const uniqueCount = new Set(trimmed).size;
  let classes = 0;
  if (/[a-z]/.test(trimmed)) classes += 1;
  if (/[A-Z]/.test(trimmed)) classes += 1;
  if (/[0-9]/.test(trimmed)) classes += 1;
  if (/[^A-Za-z0-9]/.test(trimmed)) classes += 1;

  // Align with NIST SP 800-63B guidance: allow high-entropy multi-word passphrases
  // (>= 20 chars, >= 12 distinct chars, >= 2 character types) without forcing symbol/number
  // quotas, while keeping strict 3-of-4 class rules for 12-19 char passwords.
  if (trimmed.length >= 20) {
    if (uniqueCount < 12) {
      return 'Long passphrases (20+ chars) must include at least 12 distinct characters.';
    }
    if (classes < 2) {
      return 'Long passphrases (20+ chars) must include at least 2 character types (e.g., words separated by spaces, hyphens, or mixed case/digits).';
    }
  } else {
    if (uniqueCount < 8) {
      return 'Password must include at least 8 distinct characters.';
    }
    if (classes < 3) {
      return 'Password must include at least 3 character types (uppercase, lowercase, numbers, symbols).';
    }
  }

  for (const seq of SEQUENTIAL_RUNS) {
    if (lower.includes(seq)) {
      return 'Password cannot contain predictable keyboard or sequential patterns.';
    }
  }

  return null;
}

/** Rules for customers: length first, and none of the passwords every guessing list starts with. */
export function getCustomerPasswordError(password: string, email = ''): string | null {
  if (password.length < 8 || password.length > 128) {
    return 'Password must be between 8 and 128 characters.';
  }
  const lower = password.trim().toLowerCase();
  const mailbox = email.trim().toLowerCase().split('@')[0];
  if (
    WEAK_PASSWORDS.has(lower) ||
    PREDICTABLE_PASSWORD_REGEX.test(lower) ||
    /^(.{1,4})\1+$/.test(lower) ||
    /^(?:iloveyou|bangladesh|abcd1234|1q2w3e4r|football|cricket|sunshine|princess)\d*$/.test(lower) ||
    (lower.length < 12 && SEQUENTIAL_RUNS.some((run) => lower.includes(run))) ||
    (mailbox.length >= 4 && lower.startsWith(mailbox))
  ) {
    return 'This password is too easy to guess. Please choose a different one.';
  }
  return null;
}

export function isWeakPasswordLiteral(password: string): boolean {
  return getPasswordPolicyError(password) !== null;
}

export function isValidTotpSecretLiteral(secret: string): boolean {
  const cleaned = secret.replace(/[\s=-]+/g, '').toUpperCase();
  if (cleaned.length < 16 || !BASE32_ALPHABET_REGEX.test(cleaned)) {
    return false;
  }
  // Reject trivial all-identical Base32 strings (e.g. AAAAAAAAAAAAAAAA)
  return new Set(cleaned).size >= 4;
}

export function isWeakSecretLiteral(secret: string): boolean {
  const trimmed = secret.trim();
  if (
    !trimmed ||
    trimmed.length < 32 ||
    WEAK_SECRET_LITERALS.has(trimmed.toLowerCase())
  ) {
    return true;
  }
  const uniqueChars = new Set(trimmed).size;
  return uniqueChars < 10;
}

export function getAppBaseUrl(
  envMap: NodeJS.ProcessEnv = process.env
): string {
  const configured = (
    envMap.APP_URL ||
    envMap.NEXT_PUBLIC_APP_URL ||
    'https://digitalhome.bd'
  )
    .trim()
    .replace(/\/$/, '');
  return /^https?:\/\//i.test(configured)
    ? configured
    : 'https://digitalhome.bd';
}

export function getValidatedServerEnv(
  options?: {
    requireSessionSecret?: boolean;
    requireConsistentPersistence?: boolean;
  },
  envMap: NodeJS.ProcessEnv = process.env
): ServerEnvConfig {
  const rawNodeEnv = envMap.NODE_ENV;
  const nodeEnv: ServerEnvConfig['nodeEnv'] =
    rawNodeEnv === 'production' || rawNodeEnv === 'test'
      ? rawNodeEnv
      : 'development';
  const isProduction = nodeEnv === 'production';

  const rawSecret = (
    envMap.SESSION_SECRET ||
    envMap.ADMIN_SESSION_SECRET ||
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

  const rawSupabaseUrl = (envMap.NEXT_PUBLIC_SUPABASE_URL ?? '')
    .trim()
    .replace(/\/$/, '');
  const rawAnonKey = (envMap.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  const rawServiceKey = (envMap.SUPABASE_SERVICE_ROLE_KEY ?? '').trim();

  const urlNormalized =
    rawSupabaseUrl && rawSupabaseUrl.toLowerCase() !== 'none'
      ? rawSupabaseUrl
      : '';
  const anonNormalized =
    rawAnonKey && rawAnonKey.toLowerCase() !== 'none' ? rawAnonKey : '';
  const supabaseServiceRoleKey =
    rawServiceKey && rawServiceKey.toLowerCase() !== 'none'
      ? rawServiceKey
      : '';

  const validUrlScheme = isProduction
    ? /^https:\/\//i.test(urlNormalized)
    : /^https?:\/\//i.test(urlNormalized);

  const supabaseUrl = validUrlScheme ? urlNormalized : '';
  const supabaseAnonKey = anonNormalized;

  let misconfigured = false;
  let misconfigurationReason: string | undefined;

  if (urlNormalized && !validUrlScheme) {
    misconfigured = true;
    misconfigurationReason = isProduction
      ? 'NEXT_PUBLIC_SUPABASE_URL must use https:// in production.'
      : 'NEXT_PUBLIC_SUPABASE_URL must be a valid http(s):// URL.';
  } else if (Boolean(urlNormalized) !== Boolean(anonNormalized)) {
    misconfigured = true;
    misconfigurationReason =
      'Both NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set together to use Supabase mode.';
  } else if (supabaseServiceRoleKey && (!urlNormalized || !anonNormalized)) {
    misconfigured = true;
    misconfigurationReason =
      'SUPABASE_SERVICE_ROLE_KEY is set without NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY.';
  }

  if (options?.requireConsistentPersistence && misconfigured) {
    throw new Error(misconfigurationReason || 'Supabase configuration is incomplete.');
  }

  const supabaseEnabled =
    !misconfigured && Boolean(supabaseUrl && supabaseAnonKey);
  const dataMode: 'supabase' | 'local' = supabaseEnabled ? 'supabase' : 'local';

  const allowLocalFallbackRequested =
    envMap.ALLOW_LOCAL_ADMIN_FALLBACK === 'true';
  // Enforce authentication exclusivity: when Supabase Auth is active, local fallback is disabled.
  const authConflict =
    isProduction && supabaseEnabled && allowLocalFallbackRequested;
  const allowLocalFallback = isProduction
    ? !supabaseEnabled && allowLocalFallbackRequested
    : !supabaseEnabled;
  const localPassword = envMap.ADMIN_PASSWORD ?? '';
  const rawAdminEmails = envMap.ADMIN_EMAILS || envMap.ADMIN_EMAIL || '';
  const allowlistedEmails = rawAdminEmails
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);

  const totpSecret = (envMap.ADMIN_TOTP_SECRET ?? '').trim();

  return {
    nodeEnv,
    isProduction,
    dataMode,
    appUrl: getAppBaseUrl(envMap),
    sessionSecret,
    supabase: {
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
      serviceRoleKey: supabaseServiceRoleKey,
      enabled: supabaseEnabled,
      misconfigured,
      ...(misconfigurationReason ? { misconfigurationReason } : {}),
    },
    admin: {
      allowLocalFallback,
      allowLocalFallbackRequested,
      authConflict,
      localPassword,
      allowlistedEmails,
      totpSecret,
      totpEnabled: Boolean(totpSecret),
    },
  };
}

export interface ProductionEnvValidationReport {
  ok: boolean;
  errors: string[];
  warnings: string[];
  config: ServerEnvConfig;
}

export function validateProductionEnv(
  envMap: NodeJS.ProcessEnv = process.env
): ProductionEnvValidationReport {
  const config = getValidatedServerEnv(undefined, envMap);
  const errors: string[] = [];
  const warnings: string[] = [];

  const rawSecret = (
    envMap.SESSION_SECRET ||
    envMap.ADMIN_SESSION_SECRET ||
    ''
  ).trim();
  if (isWeakSecretLiteral(rawSecret)) {
    errors.push(
      'SESSION_SECRET (or ADMIN_SESSION_SECRET) must be >= 32 high-entropy characters and not a default literal.'
    );
  }

  if (config.supabase.misconfigured) {
    errors.push(
      config.supabase.misconfigurationReason ||
        'Partial or invalid Supabase configuration detected.'
    );
  }

  const rawFallbackFlag = (envMap.ALLOW_LOCAL_ADMIN_FALLBACK ?? '').trim();
  if (
    rawFallbackFlag &&
    rawFallbackFlag !== 'true' &&
    rawFallbackFlag !== 'false'
  ) {
    errors.push(
      'ALLOW_LOCAL_ADMIN_FALLBACK must be either "true" or "false" when set.'
    );
  }

  const localFallbackRequested = rawFallbackFlag === 'true';

  if (config.supabase.enabled && localFallbackRequested) {
    errors.push(
      'Conflicting production authentication configuration: ALLOW_LOCAL_ADMIN_FALLBACK=true cannot be enabled when Supabase Auth is configured.'
    );
  }

  if (
    localFallbackRequested &&
    !config.supabase.enabled &&
    isWeakPasswordLiteral(config.admin.localPassword)
  ) {
    const policyErr = getPasswordPolicyError(config.admin.localPassword);
    errors.push(
      `ALLOW_LOCAL_ADMIN_FALLBACK=true requires a strong ADMIN_PASSWORD (${policyErr || 'invalid password'}).`
    );
  }

  if (!config.supabase.enabled && !localFallbackRequested) {
    errors.push(
      'No production admin authentication backend is enabled: configure Supabase Auth or set ALLOW_LOCAL_ADMIN_FALLBACK=true with a strong ADMIN_PASSWORD.'
    );
  }

  if (
    config.admin.totpEnabled &&
    !isValidTotpSecretLiteral(config.admin.totpSecret)
  ) {
    errors.push(
      'ADMIN_TOTP_SECRET must be a valid high-entropy Base32 secret (>= 16 Base32 characters).'
    );
  }

  const configuredUrl = (envMap.APP_URL || envMap.NEXT_PUBLIC_APP_URL || '').trim();
  if (configuredUrl && !/^https:\/\//i.test(configuredUrl)) {
    errors.push('APP_URL / NEXT_PUBLIC_APP_URL must use https:// in production.');
  }

  if (config.isProduction && !configuredUrl) {
    warnings.push(
      'APP_URL is unset; defaulting to https://digitalhome.bd for host allowlist checks.'
    );
  }

  if (config.supabase.enabled && !config.supabase.serviceRoleKey) {
    warnings.push(
      'SUPABASE_SERVICE_ROLE_KEY is unset: customers cannot place orders, use coupons, see their orders or delete their account, picture uploads fail, and login limits are counted per server instance until it is set on the server.'
    );
  }

  const turnstileKeys = [envMap.NEXT_PUBLIC_TURNSTILE_SITE_KEY, envMap.TURNSTILE_SECRET_KEY].filter(
    (key) => key?.trim()
  ).length;
  if (turnstileKeys === 0) {
    warnings.push(
      'Turnstile keys are unset: sign-up has no bot check, admin login guesses from many addresses are only slowed down per address, and a stranger who keeps guessing can make a customer wait up to 10 seconds between logins.'
    );
  } else if (turnstileKeys === 1) {
    warnings.push(
      'Only one of NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY is set: every bot check fails, so nobody can sign up, and logins are refused after 3 failures.'
    );
  }

  // Vercel replaces X-Forwarded-For with the single address it saw
  if (envMap.VERCEL && (envMap.TRUSTED_PROXY_HOPS || '1').trim() !== '1') {
    warnings.push('TRUSTED_PROXY_HOPS must be 1 on Vercel.');
  }

  const { serviceRoleKey } = config.supabase;
  if (config.supabase.enabled && serviceRoleKey && !serviceRoleKey.startsWith('sb_secret_')) {
    warnings.push(
      'SUPABASE_SERVICE_ROLE_KEY is an old key: Supabase cannot be told the visitors\' addresses, so all visitors share its login limit and a stranger can use it up. Use a sb_secret_... key and turn on IP address forwarding (Authentication > Rate Limits).'
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    config,
  };
}

export function assertProductionEnvReady(
  envMap: NodeJS.ProcessEnv = process.env
): ServerEnvConfig {
  const report = validateProductionEnv(envMap);
  if (!report.ok) {
    throw new Error(
      `Invalid production configuration: ${report.errors.join(' ')}`
    );
  }
  for (const warning of report.warnings) console.warn('[DigitalHome:config]', warning);
  return report.config;
}
