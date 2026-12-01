import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '../../..');
export const DEFAULT_BUILD_LOCK_PATH =
  'C:\\Users\\mreal\\.gemini\\antigravity\\scratch\\teamwork\\cfe9cab5-f2ad-44d7-8cd2-a13923825b9b\\.agents\\teamwork\\.build_lock';

export function getBuildLockPath() {
  return process.env.E2E_BUILD_LOCK_PATH || DEFAULT_BUILD_LOCK_PATH;
}

/**
 * Parses a .env* file into a plain key->value map in memory.
 * Never logs or prints secret values.
 */
export function parseEnvFile(filePath) {
  const result = {};
  if (!fs.existsSync(filePath)) return result;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIndex = trimmed.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = trimmed.slice(0, eqIndex).trim();
    let val = trimmed.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (key) {
      result[key] = val;
    }
  }
  return result;
}

export function getLocalEnvMap() {
  return parseEnvFile(path.join(PROJECT_ROOT, '.env.local'));
}

export function getTestAdminPassword(opts = {}) {
  if (opts?.password) return opts.password;
  if (process.env.TEST_ADMIN_PASSWORD) return process.env.TEST_ADMIN_PASSWORD;
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD;
  const localEnv = getLocalEnvMap();
  return localEnv.ADMIN_PASSWORD || '';
}

export function getTestSessionSecret(opts = {}) {
  if (opts?.secret) return opts.secret;
  if (process.env.TEST_SESSION_SECRET) return process.env.TEST_SESSION_SECRET;
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.ADMIN_SESSION_SECRET) return process.env.ADMIN_SESSION_SECRET;
  const localEnv = getLocalEnvMap();
  return localEnv.SESSION_SECRET || localEnv.ADMIN_SESSION_SECRET || '';
}

/**
 * Returns secret strings (>= 8 chars) for negative leak checks in HTML/JS bundles.
 * Never include these values in assertion error messages or console logs.
 */
export function getSecretValuesForLeakCheck() {
  const candidates = new Set();
  const localEnv = getLocalEnvMap();

  const secretKeyPattern = /(SECRET|PASSWORD|SERVICE_ROLE|PRIVATE_KEY|TOKEN)/i;

  for (const [k, v] of Object.entries(localEnv)) {
    if (k === 'NEXT_PUBLIC_SUPABASE_ANON_KEY') continue;
    if (secretKeyPattern.test(k) && typeof v === 'string' && v.length >= 8) {
      candidates.add(v);
    }
  }

  for (const k of [
    'ADMIN_PASSWORD',
    'TEST_ADMIN_PASSWORD',
    'SESSION_SECRET',
    'TEST_SESSION_SECRET',
    'ADMIN_SESSION_SECRET',
    'SUPABASE_SERVICE_ROLE_KEY',
  ]) {
    const v = process.env[k];
    if (typeof v === 'string' && v.length >= 8) {
      candidates.add(v);
    }
  }

  return Array.from(candidates);
}

export function getBaseUrl() {
  return (process.env.E2E_BASE_URL || 'http://127.0.0.1:3000').replace(/\/+$/, '');
}

export function isSpawnDisabled() {
  return process.env.E2E_NO_SPAWN === '1' || process.env.E2E_NO_SPAWN === 'true';
}

export function isServerProductionMode() {
  if (process.env.E2E_SERVER_NODE_ENV) {
    return process.env.E2E_SERVER_NODE_ENV === 'production';
  }
  return process.env.NODE_ENV === 'production';
}
