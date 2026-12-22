// Puts the shop on the server. Run on your own computer, from the project folder:
//
//   node deploy/deploy.mjs init          makes the settings file deploy/production.env
//   node deploy/deploy.mjs build         builds the shop here (never on the small server)
//   node deploy/deploy.mjs upload        sends the build and the settings, and starts the shop
//   node deploy/deploy.mjs check-proxy   finds out how the host's HTTPS proxy reaches the shop
//   node deploy/deploy.mjs check         tests the running shop from outside
//
// The guide is backend/supabase/DEPLOYMENT_GUIDE.md, step 5.
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseEnv } from 'node:util';
import {
  FAKE_ADDRESS,
  privateFiles,
  readProxyReports,
  serverSettings,
  settingsProblems,
  updateSettings,
} from './lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SETTINGS_FILE = path.join(ROOT, 'deploy', 'production.env');
// Inside .next: ignored by git, and emptied by every build
const OUT = path.join(ROOT, '.next', 'vps');
const BUNDLE = path.join(OUT, 'bundle');
const ARCHIVE = path.join(OUT, 'bundle.tar.gz');

class Stop extends Error {}

const inProject = (...parts) => path.join(ROOT, ...parts);
const megabytes = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;

function listFiles(dir) {
  return fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => !entry.isDirectory())
    .map((entry) => path.relative(dir, path.join(entry.parentPath, entry.name)).replaceAll('\\', '/'));
}

function readSettings() {
  if (!fs.existsSync(SETTINGS_FILE)) throw new Stop('There is no deploy/production.env yet. Run: node deploy/deploy.mjs init');
  const settings = parseEnv(fs.readFileSync(SETTINGS_FILE, 'utf8'));
  const problems = settingsProblems(settings);
  if (problems.length > 0) throw new Stop(`Please correct deploy/production.env:\n- ${problems.join('\n- ')}`);
  return settings;
}

function init() {
  if (fs.existsSync(SETTINGS_FILE)) throw new Stop('deploy/production.env exists already; it was not changed.');
  const template = fs.readFileSync(inProject('deploy', 'production.env.example'), 'utf8');
  const text = updateSettings(template, { SESSION_SECRET: randomBytes(32).toString('hex') });
  fs.writeFileSync(SETTINGS_FILE, text, { flag: 'wx', mode: 0o600 });
  console.log('Made deploy/production.env, with a new SESSION_SECRET. Fill in the empty lines; git ignores this file.');
}

/** Settings from this computer's own .env files. A build would silently use them. */
function localSettings() {
  return ['.env', '.env.local', '.env.production', '.env.production.local']
    .filter((name) => fs.existsSync(inProject(name)))
    .map((name) => parseEnv(fs.readFileSync(inProject(name), 'utf8')));
}

/** The image library's Linux program files: the versions in package-lock.json, checked against it. */
async function addLinuxImageLibrary() {
  const lock = JSON.parse(fs.readFileSync(inProject('package-lock.json'), 'utf8')).packages;
  for (const name of ['@img/sharp-linux-x64', '@img/sharp-libvips-linux-x64']) {
    const { resolved, integrity } = lock[`node_modules/${name}`];
    const response = await fetch(resolved).catch(() => null);
    if (!response?.ok) throw new Stop(`Could not download ${name} (${response?.status ?? 'no connection'}).`);
    const data = Buffer.from(await response.arrayBuffer());
    if (`sha512-${createHash('sha512').update(data).digest('base64')}` !== integrity) {
      throw new Stop(`${name}: the download does not match package-lock.json.`);
    }
    const target = path.join(BUNDLE, 'node_modules', name);
    fs.mkdirSync(target, { recursive: true });
    const { status } = spawnSync('tar', ['-xzf', '-', '--strip-components=1'], {
      cwd: target,
      input: data,
      stdio: ['pipe', 'inherit', 'inherit'],
    });
    if (status !== 0) throw new Stop(`Could not unpack ${name}.`);
  }
}

/** Stops when the bundle holds something private. */
function checkBundle(secrets) {
  const files = listFiles(BUNDLE);
  const found = privateFiles(files);
  for (const file of files) {
    const content = fs.readFileSync(path.join(BUNDLE, file));
    if (secrets.some((secret) => content.includes(secret))) found.push(`${file} (contains a secret)`);
  }
  if (found.length > 0) throw new Stop(`The bundle held private data and was deleted:\n- ${found.join('\n- ')}`);
}

async function build() {
  const settings = readSettings();
  const local = localSettings();
  // Empty values keep `next build` from filling the gaps with this computer's own settings
  const blanks = Object.fromEntries(local.flatMap(Object.keys).map((name) => [name, '']));
  const { status } = spawnSync(process.execPath, [inProject('node_modules/next/dist/bin/next'), 'build'], {
    cwd: ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...blanks, ...settings, NODE_ENV: 'production', BUILD_STANDALONE: 'true' },
  });
  if (status !== 0) throw new Stop('The build failed; see above.');

  const secrets = [settings, ...local].flatMap((values) =>
    Object.entries(values)
      .filter(([name, value]) => /SECRET|SERVICE_ROLE/.test(name) && value.length >= 16)
      .map(([, value]) => value)
  );
  fs.rmSync(OUT, { recursive: true, force: true });
  try {
    await makeBundle(secrets);
  } catch (error) {
    fs.rmSync(OUT, { recursive: true, force: true });
    throw error;
  }
  const unpacked = listFiles(BUNDLE).reduce((sum, file) => sum + fs.statSync(path.join(BUNDLE, file)).size, 0);
  console.log(`\nBuilt: ${megabytes(unpacked)}, ${megabytes(fs.statSync(ARCHIVE).size)} to upload. Checked: no shop data, settings or secrets inside.`);
  console.log('Next: node deploy/deploy.mjs upload');
}

/** Collects everything the server needs, checks it, and packs it. */
async function makeBundle(secrets) {
  fs.cpSync(inProject('.next', 'standalone'), BUNDLE, { recursive: true });
  fs.cpSync(inProject('.next', 'static'), path.join(BUNDLE, '.next', 'static'), { recursive: true });
  fs.cpSync(inProject('public'), path.join(BUNDLE, 'public'), { recursive: true });
  fs.cpSync(inProject('deploy', 'server'), path.join(BUNDLE, 'server'), { recursive: true });
  const nodeVersion = fs.readFileSync(inProject('.nvmrc'), 'utf8').trim();
  fs.writeFileSync(path.join(BUNDLE, 'server', 'node-version'), `${nodeVersion}\n`);
  // Linux cannot read Windows line ends in these files
  for (const name of ['install.sh', 'digital-home.service']) {
    const file = path.join(BUNDLE, 'server', name);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n'));
  }
  // Next.js writes this computer's folder names into two files
  for (const name of ['server.js', path.join('.next', 'required-server-files.json')]) {
    const file = path.join(BUNDLE, name);
    const here = JSON.stringify(ROOT).slice(1, -1);
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replaceAll(here, '/opt/digital-home/current'));
  }
  for (const name of fs.readdirSync(path.join(BUNDLE, 'node_modules', '@img'))) {
    if (/^sharp-(win32|darwin)/.test(name)) {
      fs.rmSync(path.join(BUNDLE, 'node_modules', '@img', name), { recursive: true });
    }
  }
  await addLinuxImageLibrary();
  checkBundle(secrets);
  const tar = spawnSync('tar', ['-czf', path.basename(ARCHIVE), path.basename(BUNDLE)], { cwd: OUT, stdio: 'inherit' });
  if (tar.status !== 0) throw new Stop('Could not pack the bundle.');
}

function ssh(settings, command, stdio) {
  return spawn('ssh', ['-p', settings.DEPLOY_SSH_PORT, settings.DEPLOY_SSH, command], { stdio });
}

const finished = (child) =>
  new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('close', resolve);
  });

async function upload() {
  const settings = readSettings();
  if (!fs.existsSync(ARCHIVE)) throw new Stop('There is no build yet. Run: node deploy/deploy.mjs build');

  console.log(`Uploading ${megabytes(fs.statSync(ARCHIVE).size)} ...`);
  const values = Buffer.from(serverSettings(settings));
  // One connection, so one password question. The settings go first, then the bundle.
  const child = ssh(
    settings,
    [
      'set -e',
      'umask 077',
      'dir=$(mktemp -d /opt/digital-home-upload.XXXXXX)',
      'trap \'rm -rf $dir\' EXIT',
      `head -c ${values.length} >$dir/settings`,
      'tar -xzf - -C $dir --no-same-owner',
      'bash $dir/bundle/server/install.sh $dir/bundle $dir/settings',
    ].join('; '),
    ['pipe', 'inherit', 'inherit']
  );
  child.stdin.on('error', () => {}); // The reason is in the exit code and the server's own message
  child.stdin.write(values);
  fs.createReadStream(ARCHIVE).pipe(child.stdin);
  if ((await finished(child)) !== 0) throw new Stop('The upload or the installation failed; see above.');
  if (settings.PROXY_ADDRESSES) await check(settings);
}

const serverAddress = (settings) => settings.DEPLOY_SSH.split('@')[1];

async function checkProxy() {
  const settings = readSettings();
  const domain = new URL(settings.APP_URL).host;
  const token = randomBytes(16).toString('hex');
  console.log('The shop pauses for a few seconds ...');
  const child = ssh(
    settings,
    [
      'was=$(systemctl is-active digital-home)',
      'systemctl stop digital-home',
      `/opt/digital-home/node /opt/digital-home/current/server/check-proxy.mjs ${settings.PORT} ${token}`,
      'if [ $was = active ]; then systemctl start digital-home; fi',
    ].join('; '),
    ['inherit', 'pipe', 'inherit']
  );
  let output = '';
  const ready = new Promise((resolve) => {
    child.stdout.on('data', (chunk) => {
      output += chunk;
      if (output.includes('READY')) resolve(true);
    });
  });
  const done = finished(child);
  if (!(await Promise.race([ready, done.then(() => false)]))) {
    throw new Stop('The test program did not start on the server. Did "upload" work?');
  }

  // Everything a visitor could fake is faked; whatever still arrives as real was added by the proxy
  const ask = (url) =>
    fetch(url, {
      redirect: 'manual',
      signal: AbortSignal.timeout(8000),
      headers: { 'X-Forwarded-For': FAKE_ADDRESS, 'X-Real-IP': FAKE_ADDRESS, 'CF-Connecting-IP': FAKE_ADDRESS },
    }).then((response) => response.text(), () => '');
  const direct = `http://${serverAddress(settings)}:${settings.PORT}`;
  for (let i = 0; i < 3; i += 1) await ask(`https://${domain}/${token}/domain`);
  await ask(`${direct}/${token}/direct`);
  if (!(await ask(`https://${domain}/${token}/end`))) await ask(`${direct}/${token}/end`);
  await done;

  const reports = [...output.matchAll(/^REPORT (.*)$/gm)].map((match) => JSON.parse(match[1]));
  const result = readProxyReports(reports, domain);
  if (result.problem) {
    throw new Stop(`${result.problem}\n\nWhat arrived at the server:\n${JSON.stringify(reports, null, 2)}`);
  }
  fs.writeFileSync(SETTINGS_FILE, updateSettings(fs.readFileSync(SETTINGS_FILE, 'utf8'), result.settings));
  console.log('Saved in deploy/production.env:');
  for (const [name, value] of Object.entries(result.settings)) console.log(`  ${name}=${value}`);
  console.log(
    result.directlyReachable
      ? `The port is reachable without HTTPS (${direct}). The shop will refuse those connections.`
      : 'The port cannot be reached directly from here. The shop would refuse such connections anyway.'
  );
  console.log('Next: node deploy/deploy.mjs upload');
}

async function check(settings) {
  const origin = settings.APP_URL;
  const results = [];
  const get = (url, headers = {}) =>
    fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(15000), headers }).catch(() => null);

  const home = await get(origin);
  results.push([`${origin} answers`, home?.status === 200]);
  const html = (await home?.text()) ?? '';
  results.push(['the security headers arrive', Boolean(home?.headers.get('content-security-policy') && home.headers.get('x-content-type-options'))]);
  const script = html.match(/\/_next\/static\/[^"\\]+\.js/)?.[0];
  results.push(['the scripts load', Boolean(script) && (await get(origin + script))?.status === 200]);
  results.push(['the pictures load', (await get(`${origin}/_next/image?url=%2Fproducts%2Fnetflix-banner.png&w=640&q=75`))?.status === 200]);
  results.push(['the admin area is closed to strangers', (await get(`${origin}/api/admin/settings`))?.status === 401]);
  const direct = await get(`http://${serverAddress(settings)}:${settings.PORT}/`, { Host: new URL(origin).host });
  results.push(['nobody gets past the HTTPS proxy', direct === null]);

  for (const [text, ok] of results) console.log(`${ok ? 'OK     ' : 'PROBLEM'} ${text}`);
  if (results.some(([, ok]) => !ok)) throw new Stop('Not everything works yet; see above.');
}

const commands = { init, build, upload, 'check-proxy': checkProxy, check: () => check(readSettings()) };
const command = commands[process.argv[2]];
if (!command) {
  console.error(`Usage: node deploy/deploy.mjs ${Object.keys(commands).join('|')}`);
  process.exit(2);
}
try {
  await command();
} catch (error) {
  console.error(error instanceof Stop ? `\nSTOPPED: ${error.message}` : error);
  process.exitCode = 1;
}
