#!/usr/bin/env node
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { run } from 'node:test';
import { spec } from 'node:test/reporters';
import { fileURLToPath } from 'node:url';
import { isNextBuilt, runNextBuildWithLock, spawnNextStart } from './lib/prod-spawn.mjs';
import { addE2eOrder, captureStoreSnapshot, restoreStoreSnapshot } from './lib/snapshot.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const TIER_FILES = {
  1: path.join(__dirname, 'tier1-features.mjs'),
  2: path.join(__dirname, 'tier2-boundaries.mjs'),
  3: path.join(__dirname, 'tier3-combinations.mjs'),
  4: path.join(__dirname, 'tier4-scenarios.mjs'),
};

const TIER_NAMES = {
  1: 'Tier 1 — Features (F1–F14)',
  2: 'Tier 2 — Boundaries & Corner Cases',
  3: 'Tier 3 — Pairwise Combinations',
  4: 'Tier 4 — Real-World E2E Scenarios',
};

function parseArgs(argv) {
  const opts = {
    tier: 'all',
    baseUrl: '',
    noSpawn: false,
    rebuild: false,
    list: false,
    help: false,
  };

  for (const arg of argv) {
    if (arg === '--list') {
      opts.list = true;
    } else if (arg === '--no-spawn') {
      opts.noSpawn = true;
    } else if (arg === '--rebuild') {
      opts.rebuild = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.help = true;
    } else if (arg.startsWith('--tier=')) {
      opts.tier = arg.slice('--tier='.length).trim().toLowerCase();
    } else if (arg.startsWith('--base-url=')) {
      opts.baseUrl = arg.slice('--base-url='.length).trim();
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  return opts;
}

function resolveSelectedTiers(tierArg) {
  if (tierArg === 'all') return [1, 2, 3, 4];
  const parts = tierArg.split(',').map((s) => s.trim()).filter(Boolean);
  const nums = [];
  for (const p of parts) {
    const n = Number(p);
    if (![1, 2, 3, 4].includes(n)) {
      throw new Error(`Invalid tier "${p}". Expected 1|2|3|4|all.`);
    }
    if (!nums.includes(n)) nums.push(n);
  }
  return nums;
}

function extractTestsFromFile(filePath) {
  const src = fs.readFileSync(filePath, 'utf8');
  const tests = [];
  const regex = /\bit\(\s*(['"`])((?:\\.|(?!\1).)*)\1\s*,/g;
  let match;
  while ((match = regex.exec(src)) !== null) {
    tests.push(match[2]);
  }
  return tests;
}

function printList(tiers) {
  let grandTotal = 0;
  console.log('Digital Home — Opaque-Box E2E Test Suite Inventory');
  console.log('==================================================');
  for (const t of tiers) {
    const filePath = TIER_FILES[t];
    const items = extractTestsFromFile(filePath);
    grandTotal += items.length;
    console.log(`\n${TIER_NAMES[t]} (${items.length} tests) — ${path.relative(process.cwd(), filePath)}`);
    for (let i = 0; i < items.length; i++) {
      console.log(`  ${String(i + 1).padStart(2, '0')}. ${items[i]}`);
    }
  }
  console.log(`\nTotal enumerated tests: ${grandTotal}`);
}

function printHelp() {
  console.log(`Usage: node tests/e2e/run-all.mjs [options]

Options:
  --tier=1|2|3|4|all   Select tier(s) to run or list (default: all)
  --base-url=<url>     Run against an already-running server URL
  --no-spawn           Disable spawning isolated next start servers
  --rebuild            Force npm/next build (under .build_lock) before spawning
  --list               List all tiers and test cases without executing
  --help, -h           Show this help message`);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    printHelp();
    process.exit(0);
  }

  const tiers = resolveSelectedTiers(opts.tier);

  if (opts.list) {
    printList(tiers);
    process.exit(0);
  }

  if (opts.noSpawn && !opts.baseUrl) {
    console.error('Error: --no-spawn requires --base-url=<url>.');
    process.exit(2);
  }

  // Every server started here logs admin activity to a throwaway file, never to the project's own log
  const auditLogPath = path.join(os.tmpdir(), `dh-e2e-audit-${process.pid}.jsonl`);
  process.env.AUDIT_LOG_PATH = auditLogPath;

  const initialSnapshot = captureStoreSnapshot();
  let spawnedServer = null;
  let cleanupDone = false;

  const cleanup = async () => {
    if (cleanupDone) return;
    cleanupDone = true;
    if (spawnedServer) {
      await spawnedServer.stop();
      spawnedServer = null;
    }
    restoreStoreSnapshot(initialSnapshot);
    fs.rmSync(auditLogPath, { force: true });
  };

  const onSignal = async (sig) => {
    console.error(`\nReceived ${sig}; cleaning up server and restoring cms-store.json...`);
    await cleanup();
    process.exit(130);
  };
  process.on('SIGINT', onSignal);
  process.on('SIGTERM', onSignal);

  try {
    if (opts.baseUrl) {
      process.env.E2E_BASE_URL = opts.baseUrl.replace(/\/+$/, '');
      if (opts.noSpawn) {
        process.env.E2E_NO_SPAWN = '1';
      }
    } else {
      if (!isNextBuilt() || opts.rebuild) {
        console.log('Acquiring .build_lock and running next build...');
        await runNextBuildWithLock();
      }

      const strongTestSecret =
        process.env.TEST_SESSION_SECRET ||
        'e2e-standalone-prod-session-secret-more-than-40-chars-2026';
      const strongTestPassword =
        process.env.TEST_ADMIN_PASSWORD ||
        'E2E-Strong-Admin-Pass!2026';

      console.log('Spawning isolated next start production server on ephemeral port...');
      spawnedServer = await spawnNextStart({
        envOverrides: {
          NODE_ENV: 'production',
          SESSION_SECRET: strongTestSecret,
          ADMIN_SESSION_SECRET: strongTestSecret,
          ALLOW_LOCAL_ADMIN_FALLBACK: 'true',
          ADMIN_PASSWORD: strongTestPassword,
          NEXT_PUBLIC_SUPABASE_URL: 'none',
          NEXT_PUBLIC_SUPABASE_ANON_KEY: 'none',
          SUPABASE_SERVICE_ROLE_KEY: 'none',
        },
      });

      process.env.E2E_BASE_URL = spawnedServer.baseUrl;
      process.env.E2E_SERVER_NODE_ENV = 'production';
      process.env.TEST_ADMIN_PASSWORD = strongTestPassword;
      process.env.TEST_SESSION_SECRET = strongTestSecret;
      console.log(`Target server ready at ${spawnedServer.baseUrl}`);
    }

    addE2eOrder();

    const files = tiers.map((t) => TIER_FILES[t]);
    const testStream = run({
      files,
      concurrency: false,
      timeout: 180000,
    });

    let passed = 0;
    let failed = 0;
    let skipped = 0;

    testStream.on('test:pass', (evt) => {
      if (evt?.details?.type !== 'suite') {
        if (evt?.skip !== undefined && evt.skip !== false) {
          skipped += 1;
        } else {
          passed += 1;
        }
      }
    });
    testStream.on('test:fail', (evt) => {
      if (evt?.details?.type !== 'suite') {
        failed += 1;
      }
    });

    testStream.compose(spec).pipe(process.stdout);

    await new Promise((resolve, reject) => {
      testStream.on('end', resolve);
      testStream.on('error', reject);
    });

    console.log(`\nE2E Summary: passed=${passed}, failed=${failed}, skipped=${skipped}`);
    if (failed > 0 || passed === 0) {
      process.exitCode = 1;
    } else {
      process.exitCode = 0;
    }
  } finally {
    process.off('SIGINT', onSignal);
    process.off('SIGTERM', onSignal);
    await cleanup();
  }
}

main().catch((err) => {
  console.error(err?.stack || String(err));
  process.exit(1);
});
