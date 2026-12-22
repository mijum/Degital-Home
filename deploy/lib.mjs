// The parts of deploy.mjs that decide something. Tested in deploy.test.mjs.
import { BlockList, isIP } from 'node:net';

/** Address that check-proxy pretends to come from. Reserved for documentation, so nobody has it. */
export const FAKE_ADDRESS = '203.0.113.9';

const REQUIRED = {
  DEPLOY_SSH: /^[\w.-]+@[\w.:-]+$/,
  DEPLOY_SSH_PORT: /^\d+$/,
  PORT: /^\d+$/,
  APP_URL: /^https:\/\/[\w.-]+$/,
  NEXT_PUBLIC_APP_URL: /^https:\/\/[\w.-]+$/,
  SESSION_SECRET: /^.{32,}$/,
  ADMIN_EMAILS: /@/,
  NEXT_PUBLIC_SUPABASE_URL: /^https:\/\//,
  NEXT_PUBLIC_SUPABASE_ANON_KEY: /^.{10,}$/,
  SUPABASE_SERVICE_ROLE_KEY: /^sb_secret_/,
};

/** What is wrong with the settings for the server, in words. Never contains a value. */
export function settingsProblems(settings) {
  const problems = Object.entries(REQUIRED)
    .filter(([name, shape]) => !shape.test(settings[name] ?? ''))
    .map(([name, shape]) => `${name} is ${settings[name] ? `not in the right form (${shape})` : 'missing'}`);
  if (settings.APP_URL !== settings.NEXT_PUBLIC_APP_URL) {
    problems.push('APP_URL and NEXT_PUBLIC_APP_URL must be the same');
  }
  if (!settings.NEXT_PUBLIC_TURNSTILE_SITE_KEY !== !settings.TURNSTILE_SECRET_KEY) {
    problems.push('only one of the two Turnstile keys is set');
  }
  // systemd reads these characters differently than Node does
  for (const [name, value] of Object.entries(settings)) {
    if (/[^\x21-\x7e]|["'\\]/.test(value)) problems.push(`${name} contains a space, quote or backslash`);
  }
  return problems;
}

/** The settings the shop itself gets: everything except how to reach the server. */
export function serverSettings(settings) {
  return Object.entries(settings)
    .filter(([name]) => !name.startsWith('DEPLOY_'))
    .map(([name, value]) => `${name}=${value}\n`)
    .join('');
}

const PRIVATE_FILE =
  /(^|\/)(\.env[^/]*|\.git|AUDIT\.md|admin-credentials\.json|customers\.json|cms-store\.json|[^/]+\.(env|jsonl|zip|pem|key))$|^backend\/data\//;

/** Files that must never leave this computer. `files` are paths inside the bundle, with `/`. */
export function privateFiles(files) {
  return files.filter((file) => !file.startsWith('node_modules/') && PRIVATE_FILE.test(file));
}

const notPublic = new BlockList();
for (const [address, bits] of [
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.168.0.0', 16],
]) notPublic.addSubnet(address, bits, 'ipv4');
for (const [address, bits] of [['::1', 128], ['fc00::', 7], ['fe80::', 10]]) {
  notPublic.addSubnet(address, bits, 'ipv6');
}

function isPublicAddress(address) {
  const version = isIP(address ?? '');
  return version !== 0 && !notPublic.check(address, version === 6 ? 'ipv6' : 'ipv4');
}

/**
 * Reads how test requests arrived at the server. All of them claimed to come from FAKE_ADDRESS.
 * `reports`: `{ kind: 'domain' | 'direct', remote, headers }`, where `direct` went to the port itself.
 * Returns the settings to use, or the reason why this server cannot be used safely as it is.
 */
export function readProxyReports(reports, domain) {
  const viaDomain = reports.filter((report) => report.kind === 'domain');
  const direct = reports.find((report) => report.kind === 'direct');
  if (viaDomain.length === 0) {
    return { problem: `https://${domain} does not lead to this port. Connect it in the host's panel ("Domains and SSL").` };
  }

  const proxies = [...new Set(viaDomain.map((report) => report.remote))].sort();
  if (direct && proxies.includes(direct.remote)) {
    return {
      problem:
        'Direct visitors and the host\'s proxy arrive from the same address, so direct access cannot be blocked. Use a Cloudflare Tunnel instead (see the guide).',
    };
  }

  const settings = { PROXY_ADDRESSES: proxies.join(','), CLIENT_IP_HEADER: '', TRUST_PROXY_HEADERS: 'false' };

  // Each proxy adds the address it saw at the end. The visitor's is the first one added.
  const added = viaDomain.map(({ headers }) => {
    const chain = (headers['x-forwarded-for'] ?? '').split(',').map((part) => part.trim()).filter(Boolean);
    return chain[0] === FAKE_ADDRESS ? chain.slice(1) : chain;
  });
  const hops = added[0].length;
  const realIp = viaDomain[0].headers['x-real-ip'];
  let visitor;
  if (added.every((chain) => chain.length === hops && isPublicAddress(chain[0]) && chain[0] !== FAKE_ADDRESS)) {
    settings.TRUSTED_PROXY_HOPS = String(hops);
    visitor = added[0][0];
  } else if (realIp !== FAKE_ADDRESS && isPublicAddress(realIp)) {
    settings.CLIENT_IP_HEADER = 'x-real-ip';
    settings.TRUSTED_PROXY_HOPS = '1';
    visitor = realIp;
  } else {
    return {
      problem:
        'The host\'s proxy does not pass on the visitors\' real addresses, so all visitors would share one login limit. Ask the host to add X-Forwarded-For, or use a Cloudflare Tunnel (see the guide).',
    };
  }
  if (direct && isPublicAddress(direct.remote) && isIP(direct.remote) === isIP(visitor) && direct.remote !== visitor) {
    return {
      problem:
        'The address that the host\'s proxy passes on is not the one you connect from. On mobile data that can be a coincidence: try again over another connection. If it stays, ask the host how X-Forwarded-For is set.',
    };
  }

  const { headers } = viaDomain[0];
  if (headers.host !== domain) {
    if (headers['x-forwarded-host'] !== domain) {
      return { problem: 'The host\'s proxy does not pass on the domain name (Host header). Ask the host to do that.' };
    }
    settings.TRUST_PROXY_HEADERS = 'true';
    settings.ALLOWED_HOSTS = headers.host;
  }
  return { settings, directlyReachable: Boolean(direct) };
}

/** Changes values in a settings file and keeps everything else, comments included. */
export function updateSettings(text, changes) {
  let result = text;
  for (const [name, value] of Object.entries(changes)) {
    const line = new RegExp(`^${name}=.*$`, 'm');
    result = line.test(result)
      ? result.replace(line, () => `${name}=${value}`)
      : `${result.trimEnd()}\n${name}=${value}\n`;
  }
  return result;
}
