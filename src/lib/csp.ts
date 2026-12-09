import { createHash } from 'node:crypto';

export const FOUC_THEME_SCRIPT = `try{var s=localStorage.getItem('color-scheme');var d=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';var t=(s==='light'||s==='dark')?s:d;var r=document.documentElement;r.setAttribute('data-theme',t);r.classList.remove('light','dark');r.classList.add(t);r.style.colorScheme=t;var m=document.querySelector('meta[name="color-scheme"]');if(m){m.content=(s==='light'||s==='dark')?s:'light dark';}var ua=navigator.userAgent||'';var conn=navigator.connection;var isWv=/FBAN|FBAV|Instagram|Messenger|WhatsApp|Line\\//i.test(ua);var isCoarse=Boolean(window.matchMedia&&window.matchMedia('(pointer: coarse)').matches);var lowHw=isCoarse&&((typeof navigator.hardwareConcurrency==='number'&&navigator.hardwareConcurrency<=4)||(typeof navigator.deviceMemory==='number'&&navigator.deviceMemory<=4));var saveD=Boolean(conn&&conn.saveData);if(isWv||lowHw||saveD){r.dataset.perf='lite';}}catch(e){}`;

export function buildThemeSyncScript(defaultTheme: 'light' | 'dark'): string {
  return `try{var s=localStorage.getItem('color-scheme');if(s!=='light'&&s!=='dark'){var r=document.documentElement;r.setAttribute('data-theme','${defaultTheme}');r.classList.remove('light','dark');r.classList.add('${defaultTheme}');r.style.colorScheme='${defaultTheme}';}}catch(e){}`;
}

export const THEME_SYNC_LIGHT_SCRIPT = buildThemeSyncScript('light');
export const THEME_SYNC_DARK_SCRIPT = buildThemeSyncScript('dark');

export function computeCspSha256(scriptContent: string): string {
  const hash = createHash('sha256').update(scriptContent, 'utf8').digest('base64');
  return `'sha256-${hash}'`;
}

export const FOUC_THEME_SCRIPT_HASH = computeCspSha256(FOUC_THEME_SCRIPT);
export const THEME_SYNC_LIGHT_HASH = computeCspSha256(THEME_SYNC_LIGHT_SCRIPT);
export const THEME_SYNC_DARK_HASH = computeCspSha256(THEME_SYNC_DARK_SCRIPT);

export const INLINE_THEME_SCRIPT_HASHES = [
  FOUC_THEME_SCRIPT_HASH,
  THEME_SYNC_LIGHT_HASH,
  THEME_SYNC_DARK_HASH,
].join(' ');

export interface BuildCspOptions {
  nonce: string;
  isDev?: boolean;
  isPreviewIframe?: boolean;
  upgradeInsecureRequests?: boolean;
}

/**
 * Builds a strict CSP3 Content-Security-Policy header value with per-request
 * cryptographic base64 nonce, 'strict-dynamic', and exact SHA-256 hashes for
 * deterministic anti-FOUC inline theme scripts.
 * Never includes 'unsafe-inline' in script-src.
 * Never includes 'unsafe-eval' in production.
 */
export function buildCspHeader(options: BuildCspOptions): string {
  const isDev = options.isDev ?? process.env.NODE_ENV === 'development';
  const isPreviewIframe = options.isPreviewIframe ?? false;
  const upgradeInsecure =
    options.upgradeInsecureRequests ??
    (process.env.CSP_UPGRADE_INSECURE === 'true' ||
      (process.env.NODE_ENV === 'production' &&
        process.env.CSP_UPGRADE_INSECURE !== 'false'));

  const scriptSrcParts = [
    "'self'",
    `'nonce-${options.nonce}'`,
    "'strict-dynamic'",
    INLINE_THEME_SCRIPT_HASHES,
    ...(isDev ? ["'unsafe-eval'"] : []),
  ];

  const frameAncestors = isPreviewIframe
    ? "frame-ancestors 'self' https://aistudio.google.com https://*.google.com https://*.googleusercontent.com https://*.run.app"
    : "frame-ancestors 'none'";

  const directives = [
    "default-src 'self'",
    `script-src ${scriptSrcParts.join(' ')}`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    `style-src-elem 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' blob: data: https:",
    "font-src 'self' https://fonts.gstatic.com data:",
    "worker-src 'self' blob:",
    "child-src 'self' blob:",
    "frame-src 'self' https://challenges.cloudflare.com",
    `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://challenges.cloudflare.com${isDev ? ' ws: wss:' : ''}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    frameAncestors,
    ...(upgradeInsecure ? ['upgrade-insecure-requests'] : []),
  ];

  return directives.join('; ');
}
