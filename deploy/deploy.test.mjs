import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import http from 'node:http';
import net from 'node:net';
import { test } from 'node:test';
import { parseEnv } from 'node:util';
import {
  FAKE_ADDRESS,
  privateFiles,
  readProxyReports,
  serverSettings,
  settingsProblems,
  updateSettings,
} from './lib.mjs';

const DOMAIN = 'shop.example';
const VISITOR = '198.51.100.7';
const PROXY = '10.0.0.1';

function report(kind, remote, forwardedFor, headers = {}) {
  return {
    kind,
    remote,
    headers: { host: DOMAIN, 'x-forwarded-for': forwardedFor, 'x-real-ip': FAKE_ADDRESS, ...headers },
  };
}

test('one proxy that adds the address it saw', () => {
  const result = readProxyReports(
    [report('domain', PROXY, `${FAKE_ADDRESS}, ${VISITOR}`), report('direct', VISITOR, FAKE_ADDRESS)],
    DOMAIN
  );
  assert.equal(result.settings.PROXY_ADDRESSES, PROXY);
  assert.equal(result.settings.TRUSTED_PROXY_HOPS, '1');
  assert.equal(result.settings.CLIENT_IP_HEADER, '');
  assert.equal(result.directlyReachable, true);
});

test('a proxy that replaces the header, and two proxies in a row', () => {
  const replaced = readProxyReports([report('domain', PROXY, VISITOR)], DOMAIN);
  assert.equal(replaced.settings.TRUSTED_PROXY_HOPS, '1');
  assert.equal(replaced.directlyReachable, false);
  const two = readProxyReports([report('domain', PROXY, `${FAKE_ADDRESS}, ${VISITOR}, 192.0.2.1`)], DOMAIN);
  assert.equal(two.settings.TRUSTED_PROXY_HOPS, '2');
});

test('all addresses of a proxy with several are kept', () => {
  const reports = ['10.0.0.2', PROXY, '10.0.0.2'].map((remote) => report('domain', remote, VISITOR));
  assert.equal(readProxyReports(reports, DOMAIN).settings.PROXY_ADDRESSES, '10.0.0.1,10.0.0.2');
});

test('X-Real-IP is used only when X-Forwarded-For says nothing and the proxy sets it', () => {
  const real = readProxyReports([report('domain', PROXY, FAKE_ADDRESS, { 'x-real-ip': VISITOR })], DOMAIN);
  assert.equal(real.settings.CLIENT_IP_HEADER, 'x-real-ip');
  assert.match(readProxyReports([report('domain', PROXY, FAKE_ADDRESS)], DOMAIN).problem, /real addresses/);
  assert.match(readProxyReports([report('domain', PROXY, '10.0.0.9')], DOMAIN).problem, /real addresses/);
});

test('servers that cannot be used as they are', () => {
  assert.match(readProxyReports([], DOMAIN).problem, /does not lead/);
  assert.match(
    readProxyReports([report('domain', PROXY, VISITOR), report('direct', PROXY, FAKE_ADDRESS)], DOMAIN).problem,
    /same address/
  );
  assert.match(
    readProxyReports([report('domain', PROXY, '192.0.2.50'), report('direct', VISITOR, FAKE_ADDRESS)], DOMAIN).problem,
    /not the one you connect from/
  );
  assert.match(
    readProxyReports([report('domain', PROXY, VISITOR, { host: '10.0.0.5:30230' })], DOMAIN).problem,
    /domain name/
  );
});

test('a proxy that sends the domain only as X-Forwarded-Host', () => {
  const headers = { host: '10.0.0.5:30230', 'x-forwarded-host': DOMAIN };
  const { settings } = readProxyReports([report('domain', PROXY, VISITOR, headers)], DOMAIN);
  assert.equal(settings.TRUST_PROXY_HEADERS, 'true');
  assert.equal(settings.ALLOWED_HOSTS, '10.0.0.5:30230');
});

const GOOD = {
  DEPLOY_SSH: 'root@192.0.2.5',
  DEPLOY_SSH_PORT: '20123',
  PORT: '30230',
  APP_URL: 'https://shop.example',
  NEXT_PUBLIC_APP_URL: 'https://shop.example',
  SESSION_SECRET: 'x'.repeat(64),
  ADMIN_EMAILS: 'owner@shop.example',
  NEXT_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'sb_publishable_1234567890',
  SUPABASE_SERVICE_ROLE_KEY: 'sb_secret_1234567890',
};

test('settings are checked without showing their values', () => {
  assert.deepEqual(settingsProblems(GOOD), []);
  const bad = settingsProblems({
    ...GOOD,
    SUPABASE_SERVICE_ROLE_KEY: 'old-style-key-value',
    SESSION_SECRET: 'short-one',
    APP_URL: 'https://other.example',
    TURNSTILE_SECRET_KEY: 'only-this-one',
    ADMIN_TOTP_SECRET: 'has a space',
  });
  assert.equal(bad.length, 5);
  assert.doesNotMatch(bad.join(), /old-style-key-value|short-one|only-this-one|has a space/);
});

test('the server gets no SSH details, and its file reads back the same', () => {
  const text = serverSettings(GOOD);
  assert.doesNotMatch(text, /DEPLOY_/);
  const { DEPLOY_SSH, DEPLOY_SSH_PORT, ...expected } = GOOD;
  assert.ok(DEPLOY_SSH && DEPLOY_SSH_PORT);
  assert.deepEqual({ ...parseEnv(text) }, expected);
});

test('updating settings keeps everything else', () => {
  const text = '# note\nA=1\nPROXY_ADDRESSES=\nB=2\n';
  assert.equal(updateSettings(text, { PROXY_ADDRESSES: '$&', C: '3' }), '# note\nA=1\nPROXY_ADDRESSES=$&\nB=2\nC=3\n');
});

test('the template names every setting the checks need', () => {
  const template = parseEnv(fs.readFileSync(new URL('production.env.example', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(GOOD).filter((name) => !(name in template)), []);
});

test('private files are found, normal ones are not', () => {
  const bad = ['.env', '.env.local', 'backend/data/uploads/a.png', 'x/customers.json', 'AUDIT.md', 'a.zip', 'deploy/production.env'];
  assert.deepEqual(privateFiles(bad), bad);
  assert.deepEqual(privateFiles(['server.js', '.next/BUILD_ID', 'node_modules/x/a.key', 'public/logo.jpg']), []);
});

/** Starts a small server behind the guard and connects to it once, from 127.0.0.1 or ::1. */
async function askGuarded(proxyAddresses, host) {
  const program = `
    const server = require('node:http').createServer((req, res) => res.end('hello'));
    server.listen(0, '${host}', () => console.log('PORT ' + server.address().port));`;
  const guard = new URL('server/guard.mjs', import.meta.url).href;
  const child = spawn(process.execPath, ['--import', guard, '-e', program], {
    env: { ...process.env, PROXY_ADDRESSES: proxyAddresses },
  });
  let output = '';
  child.stderr.on('data', (chunk) => (output += chunk));
  try {
    const port = await new Promise((resolve) => {
      child.stdout.on('data', (chunk) => {
        const match = /PORT (\d+)/.exec(String(chunk));
        if (match) resolve(Number(match[1]));
      });
      child.once('exit', () => resolve(null));
    });
    if (port === null) return { started: false, output };
    const answer = await new Promise((resolve) => {
      http
        .get({ host, port, timeout: 5000 }, (res) => resolve(res.statusCode))
        .on('error', (error) => resolve(error.code));
    });
    if (answer !== 200) {
      // The refusal is logged by the other process, so its line can come a moment after the answer
      const deadline = Date.now() + 5000;
      while (!output && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 20));
    }
    return { started: true, answer, output };
  } finally {
    child.kill();
  }
}

test('the guard lets this server itself in, and refuses strangers', async (t) => {
  assert.equal((await askGuarded('10.0.0.1', '127.0.0.1')).answer, 200);
  if (!(await new Promise((resolve) => {
    const probe = net.createServer().once('error', () => resolve(false));
    probe.listen(0, '::1', () => probe.close(() => resolve(true)));
  }))) return t.skip('no IPv6 on this computer');
  const stranger = await askGuarded('10.0.0.1', '::1');
  assert.equal(stranger.answer, 'ECONNRESET');
  assert.match(stranger.output, /refused a direct connection from ::1/);
  assert.equal((await askGuarded('10.0.0.1, ::1/128', '::1')).answer, 200);
});

test('without proxy addresses, or with a wrong one, the shop does not start', async () => {
  const empty = await askGuarded('', '127.0.0.1');
  assert.equal(empty.started, false);
  assert.match(empty.output, /PROXY_ADDRESSES is not set/);
  assert.equal((await askGuarded('proxy.example', '127.0.0.1')).started, false);
});
