import { promises as fs } from 'node:fs';
import path from 'node:path';
import { getValidatedServerEnv } from './env';
import { supabaseKeyHeaders } from './supabase-rest';

/**
 * Where uploaded pictures are kept: a private Supabase Storage bucket, or `backend/data/uploads` when
 * Supabase is not set up. Both are served at `/api/uploads/[filename]`, so links never change.
 */
export const UPLOADS_DIR = path.resolve(process.cwd(), 'backend', 'data', 'uploads');
const BUCKET = 'uploads';
const TIMEOUT_MS = 15_000;

export interface StoredUpload {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export function isUploadFilename(filename: string): boolean {
  return /^[a-zA-Z0-9_-]{1,90}\.(png|jpg|webp|gif|svg)$/.test(filename);
}

export function resolveContainedUploadPath(filename: string): string | null {
  if (!isUploadFilename(filename)) return null;
  const resolved = path.resolve(UPLOADS_DIR, filename);
  const relative = path.relative(UPLOADS_DIR, resolved);
  if (
    !relative ||
    relative.startsWith('..') ||
    path.isAbsolute(relative) ||
    relative.includes(path.sep)
  ) {
    return null;
  }
  return resolved;
}

function requireUploadPath(filename: string): string {
  const filePath = resolveContainedUploadPath(filename);
  if (!filePath) throw new Error('Invalid upload filename.');
  return filePath;
}

function isMissingFile(err: unknown): boolean {
  return (err as NodeJS.ErrnoException).code === 'ENOENT';
}

/** Calls the Storage API with the service key, or returns null when files are kept on disk. */
async function callStorage(
  objectPath: string,
  init: { method: string; body?: BodyInit; headers?: Record<string, string> }
): Promise<Response | null> {
  const { supabase } = getValidatedServerEnv({ requireConsistentPersistence: true });
  if (!supabase.enabled) return null;
  if (!supabase.serviceRoleKey) {
    throw new Error('Uploads need SUPABASE_SERVICE_ROLE_KEY on the server.');
  }
  return fetch(`${supabase.url}/storage/v1/object/${objectPath}`, {
    method: init.method,
    body: init.body,
    headers: { ...supabaseKeyHeaders(supabase.serviceRoleKey), ...init.headers },
    cache: 'no-store',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

async function assertStorageOk(res: Response): Promise<void> {
  if (res.ok) return;
  const { message } = (await res.json().catch(() => ({}))) as { message?: string };
  throw new Error(`Supabase Storage answered ${res.status}: ${message ?? 'no details'}`);
}

export async function saveUpload(filename: string, data: Buffer, mime: string): Promise<void> {
  const filePath = requireUploadPath(filename);
  const res = await callStorage(`${BUCKET}/${filename}`, {
    method: 'POST',
    body: new Uint8Array(data),
    headers: { 'Content-Type': mime, 'x-upsert': 'false' },
  });
  if (res) {
    await assertStorageOk(res);
    return;
  }

  await fs.mkdir(UPLOADS_DIR, { recursive: true, mode: 0o755 });
  await fs.writeFile(filePath, data, { mode: 0o644 });
}

/** The picture, or null when there is none with this name. Throws when storage cannot be reached. */
export async function readUpload(filename: string): Promise<Uint8Array<ArrayBuffer> | null> {
  const filePath = requireUploadPath(filename);
  const res = await callStorage(`${BUCKET}/${filename}`, { method: 'GET' });
  if (res) {
    // Storage reports a missing file as 400 with "not_found" in the body
    if (res.status === 404 || res.status === 400) return null;
    await assertStorageOk(res);
    return new Uint8Array(await res.arrayBuffer());
  }

  try {
    return new Uint8Array(await fs.readFile(filePath));
  } catch (err) {
    if (isMissingFile(err)) return null;
    throw err;
  }
}

/** False when there is no picture with this name. */
export async function deleteUpload(filename: string): Promise<boolean> {
  const filePath = requireUploadPath(filename);
  const res = await callStorage(BUCKET, {
    method: 'DELETE',
    body: JSON.stringify({ prefixes: [filename] }),
    headers: { 'Content-Type': 'application/json' },
  });
  if (res) {
    await assertStorageOk(res);
    return ((await res.json()) as unknown[]).length > 0;
  }

  try {
    await fs.unlink(filePath);
    return true;
  } catch (err) {
    if (isMissingFile(err)) return false;
    throw err;
  }
}

interface StorageListItem {
  name: string;
  created_at: string | null;
  metadata: { size?: number } | null;
}

/** Newest first; at most the 1000 newest from Supabase Storage. */
export async function listUploads(): Promise<StoredUpload[]> {
  const res = await callStorage(`list/${BUCKET}`, {
    method: 'POST',
    body: JSON.stringify({
      prefix: '',
      limit: 1000,
      offset: 0,
      sortBy: { column: 'created_at', order: 'desc' },
    }),
    headers: { 'Content-Type': 'application/json' },
  });

  let uploads: StoredUpload[];
  if (res) {
    await assertStorageOk(res);
    uploads = ((await res.json()) as StorageListItem[]).map((item) => ({
      filename: item.name,
      sizeBytes: item.metadata?.size ?? 0,
      createdAt: item.created_at ?? '',
    }));
  } else {
    const names = await fs.readdir(UPLOADS_DIR).catch((err) => {
      if (isMissingFile(err)) return [] as string[];
      throw err;
    });
    uploads = await Promise.all(
      names.filter(isUploadFilename).map(async (filename) => {
        const stat = await fs.stat(path.join(UPLOADS_DIR, filename));
        return { filename, sizeBytes: stat.size, createdAt: stat.mtime.toISOString() };
      })
    );
  }
  return uploads
    .filter((upload) => isUploadFilename(upload.filename))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
