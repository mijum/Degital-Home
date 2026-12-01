import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { PROJECT_ROOT, getBuildLockPath } from './env.mjs';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function isNextBuilt() {
  return fs.existsSync(path.join(PROJECT_ROOT, '.next', 'BUILD_ID'));
}

export async function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      server.close((err) => {
        if (err) reject(err);
        else resolve(port);
      });
    });
  });
}

export async function acquireBuildLock(timeoutMs = 240000) {
  const lockPath = getBuildLockPath();
  fs.mkdirSync(path.dirname(lockPath), { recursive: true });
  const deadline = Date.now() + timeoutMs;

  while (true) {
    try {
      fs.mkdirSync(lockPath);
      fs.writeFileSync(
        path.join(lockPath, 'owner.json'),
        JSON.stringify({ pid: process.pid, acquiredAt: new Date().toISOString() }),
        'utf8'
      );
      return lockPath;
    } catch (err) {
      if (err && err.code === 'EEXIST') {
        try {
          const stat = fs.statSync(lockPath);
          const ageMs = Date.now() - stat.mtimeMs;
          if (ageMs > 180000) {
            fs.rmSync(lockPath, { recursive: true, force: true });
            continue;
          }
        } catch {
          // Lock removed concurrently
          continue;
        }
        if (Date.now() > deadline) {
          throw new Error(`Timed out waiting for build lock at ${lockPath}`);
        }
        await sleep(1000);
        continue;
      }
      throw err;
    }
  }
}

export function releaseBuildLock(lockPath) {
  if (!lockPath) return;
  try {
    fs.rmSync(lockPath, { recursive: true, force: true });
  } catch {
    // ignore
  }
}

export async function runNextBuildWithLock() {
  const lockPath = await acquireBuildLock();
  try {
    await new Promise((resolve, reject) => {
      const nextBin = path.join(PROJECT_ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
      const child = spawn(process.execPath, [nextBin, 'build'], {
        cwd: PROJECT_ROOT,
        stdio: 'inherit',
        windowsHide: true,
      });
      child.once('error', reject);
      child.once('exit', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`next build exited with code ${code}`));
      });
    });
  } finally {
    releaseBuildLock(lockPath);
  }
}

export function killProcessTree(child) {
  if (!child || child.killed) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      execFileSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], {
        stdio: 'ignore',
      });
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    // ignore if already exited
  }
}

export async function waitForHttpReady(url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let lastError = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(2500) });
      if (res.status > 0 && res.status < 500) {
        return;
      }
      lastError = new Error(`Received status ${res.status}`);
    } catch (err) {
      lastError = err;
    }
    await sleep(250);
  }
  throw new Error(`Server at ${url} did not become ready within ${timeoutMs}ms: ${lastError?.message || ''}`);
}

/**
 * Spawns an isolated `next start` production instance on an ephemeral port
 * with explicit env overrides, waits until ready, and returns { baseUrl, stop, logs }.
 */
export async function spawnNextStart(options = {}) {
  if (!isNextBuilt()) {
    throw new Error('Cannot spawn next start: .next/BUILD_ID does not exist.');
  }

  const port = options.port || (await getFreePort());
  const nextBin = path.join(PROJECT_ROOT, 'node_modules', 'next', 'dist', 'bin', 'next');
  const baseUrl = `http://127.0.0.1:${port}`;

  const childEnv = { ...process.env };
  // Strip any inherited secrets unless explicitly passed in envOverrides
  if (options.clearDefaultSecrets) {
    delete childEnv.SESSION_SECRET;
    delete childEnv.ADMIN_SESSION_SECRET;
    delete childEnv.ADMIN_PASSWORD;
    delete childEnv.ALLOW_LOCAL_ADMIN_FALLBACK;
  }

  const envOverrides = options.envOverrides || {};
  for (const [k, v] of Object.entries(envOverrides)) {
    if (v === undefined || v === null) {
      delete childEnv[k];
    } else {
      childEnv[k] = String(v);
    }
  }
  if (!childEnv.NODE_ENV) {
    childEnv.NODE_ENV = 'production';
  }

  const logs = [];
  const child = spawn(
    process.execPath,
    [nextBin, 'start', '-H', '127.0.0.1', '-p', String(port)],
    {
      cwd: PROJECT_ROOT,
      env: childEnv,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    }
  );

  const capture = (chunk) => {
    const s = chunk.toString('utf8');
    logs.push(s);
    if (logs.length > 100) logs.shift();
  };
  child.stdout?.on('data', capture);
  child.stderr?.on('data', capture);

  const stop = async () => {
    killProcessTree(child);
    await sleep(100);
  };

  try {
    await waitForHttpReady(`${baseUrl}/`, options.timeoutMs || 30000);
    return { baseUrl, port, child, stop, getLogs: () => logs.join('') };
  } catch (err) {
    await stop();
    throw new Error(`${err.message}\nServer logs:\n${logs.join('')}`);
  }
}
