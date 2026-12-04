import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { PROJECT_ROOT } from './env.mjs';

export const STORE_PATH = path.join(PROJECT_ROOT, 'backend', 'data', 'cms-store.json');
export const STORE_DIR = path.dirname(STORE_PATH);

export function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function captureStoreSnapshot() {
  if (!fs.existsSync(STORE_PATH)) {
    return { existed: false, buffer: null, sha256: null };
  }
  const buffer = fs.readFileSync(STORE_PATH);
  return {
    existed: true,
    buffer,
    sha256: sha256Buffer(buffer),
  };
}

export function cleanupTempStoreFiles() {
  if (!fs.existsSync(STORE_DIR)) return [];
  const removed = [];
  for (const name of fs.readdirSync(STORE_DIR)) {
    if (name.startsWith('cms-store.json') && name !== 'cms-store.json') {
      try {
        fs.unlinkSync(path.join(STORE_DIR, name));
        removed.push(name);
      } catch {
        // Ignore transient lock
      }
    }
  }
  return removed;
}

export function findLeftoverTempFiles() {
  if (!fs.existsSync(STORE_DIR)) return [];
  return fs
    .readdirSync(STORE_DIR)
    .filter((name) => name !== 'cms-store.json' && (name.includes('.tmp') || name.startsWith('cms-store.json.')));
}

export function restoreStoreSnapshot(snapshot) {
  cleanupTempStoreFiles();
  if (!snapshot) return;
  if (snapshot.existed && snapshot.buffer !== null) {
    fs.mkdirSync(STORE_DIR, { recursive: true });
    fs.writeFileSync(STORE_PATH, snapshot.buffer);
  } else if (!snapshot.existed && fs.existsSync(STORE_PATH)) {
    fs.unlinkSync(STORE_PATH);
  }
  cleanupTempStoreFiles();
}

export function readStoreJsonSafe() {
  if (!fs.existsSync(STORE_PATH)) return null;
  const raw = fs.readFileSync(STORE_PATH, 'utf8');
  return JSON.parse(raw);
}

export async function withStoreSnapshot(fn) {
  const snap = captureStoreSnapshot();
  try {
    return await fn(snap);
  } finally {
    restoreStoreSnapshot(snap);
  }
}
