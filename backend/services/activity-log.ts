import 'server-only';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import {
  createAuditEvent,
  GENESIS_PREV_HASH,
  verifyAuditChain,
  type AuditEventInput,
  type AuditEventRecord,
} from '@backend/lib/audit-log';
import type { AdminSessionPayload } from '@backend/lib/auth';
import { getCmsDataSource, readAdminCmsSnapshot } from '@backend/lib/cms-store';
import { logRedactedError, redactSensitiveData } from '@backend/lib/logger';
import { extractClientIp } from '@backend/lib/rate-limit';
import type { CmsSnapshot } from '@/types/store';

/**
 * The admin activity log: who changed what, when, with the values before and after.
 *
 * - Local mode: one JSON line per event in `backend/data/audit-log.jsonl` (or `AUDIT_LOG_PATH`). Lines
 *   are only ever appended, and each one is hash-chained to the line before it, so an edited or removed
 *   line is detectable (`readActivityLog().valid`).
 * - Supabase mode: database triggers write `public.audit_events` for orders, products, site_settings and
 *   coupons, before/after values included. Here the app only prints one line to the server log, which
 *   also covers what the triggers do not see (reviews, FAQs, media).
 *
 * Recording never blocks or fails an admin's change: problems are logged and swallowed.
 */

type State = Record<string, unknown>;

export interface AdminActivity {
  /** `SAVE` = created or updated, when it is not known which (Supabase mode). */
  action: 'INSERT' | 'UPDATE' | 'DELETE' | 'SAVE';
  table: string;
  recordId?: string | null;
  before?: object | null;
  after?: object | null;
}

const TAIL_BYTES = 256 * 1024;

export function getActivityLogPath(): string {
  return (
    process.env.AUDIT_LOG_PATH?.trim() ||
    path.join(process.cwd(), 'backend', 'data', 'audit-log.jsonl')
  );
}

// One writer at a time per process, so every event sees the hash of the one before it
const globalForActivityLog = globalThis as typeof globalThis & {
  __dhActivityLogQueue?: Promise<unknown>;
};

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const next = (globalForActivityLog.__dhActivityLogQueue ?? Promise.resolve()).then(task, task);
  globalForActivityLog.__dhActivityLogQueue = next.catch(() => undefined);
  return next;
}

/** Hash of the last complete line; reads only the end of the file. */
async function readLastHash(filePath: string): Promise<string> {
  let handle: fs.FileHandle;
  try {
    handle = await fs.open(filePath, 'r');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return GENESIS_PREV_HASH;
    throw err;
  }
  try {
    const { size } = await handle.stat();
    const length = Math.min(size, TAIL_BYTES);
    const { buffer } = await handle.read(Buffer.alloc(length), 0, length, size - length);
    for (const line of buffer.toString('utf8').split('\n').reverse()) {
      if (!line.trim()) continue;
      try {
        const hash = (JSON.parse(line) as AuditEventRecord).event_hash;
        if (typeof hash === 'string' && hash) return hash;
      } catch {
        // A half-written line, e.g. after a power cut: continue from the last complete one
      }
    }
    return GENESIS_PREV_HASH;
  } finally {
    await handle.close();
  }
}

export async function appendActivity(
  input: AuditEventInput,
  filePath = getActivityLogPath()
): Promise<AuditEventRecord> {
  return enqueue(async () => {
    const event = createAuditEvent(input, await readLastHash(filePath));
    await fs.mkdir(path.dirname(filePath), { recursive: true, mode: 0o700 });
    await fs.appendFile(filePath, `${JSON.stringify(event)}\n`, { encoding: 'utf8', mode: 0o600 });
    return event;
  });
}

/** Every recorded event, oldest first, and whether the chain is intact. */
export async function readActivityLog(
  filePath = getActivityLogPath()
): Promise<{ events: AuditEventRecord[]; valid: boolean; brokenAtIndex?: number }> {
  let raw = '';
  try {
    raw = await fs.readFile(/* turbopackIgnore: true */ filePath, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
  }
  const events: AuditEventRecord[] = [];
  for (const line of raw.split('\n')) {
    if (!line.trim()) continue;
    try {
      events.push(JSON.parse(line) as AuditEventRecord);
    } catch {
      return { events, valid: false, brokenAtIndex: events.length };
    }
  }
  return { events, ...verifyAuditChain(events) };
}

/** Keeps only the fields that changed, so an event says what was edited and nothing else. */
export function pickChanges(before: State, after: State): { before: State; after: State } {
  const changed = { before: {} as State, after: {} as State };
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    if (JSON.stringify(before[key]) === JSON.stringify(after[key])) continue;
    if (key in before) changed.before[key] = before[key];
    if (key in after) changed.after[key] = after[key];
  }
  return changed;
}

/**
 * The stored record before a change: null when it does not exist yet, undefined when unknown.
 * Read in local mode only; in Supabase mode the triggers already see it, and it would cost a round trip.
 */
export async function findBefore<T extends object>(
  pick: (data: CmsSnapshot) => T | undefined
): Promise<T | null | undefined> {
  try {
    if (getCmsDataSource() !== 'local') return undefined;
    return pick((await readAdminCmsSnapshot()).data) ?? null;
  } catch {
    return undefined;
  }
}

/** INSERT, UPDATE or, when the previous state is unknown, SAVE. */
export function savedAs(before: object | null | undefined): 'INSERT' | 'UPDATE' | 'SAVE' {
  if (before === undefined) return 'SAVE';
  return before === null ? 'INSERT' : 'UPDATE';
}

/**
 * Records one successful admin change; call it after the change was saved. Logins and password changes
 * go through `recordAuthEvent` (auth-log.ts).
 */
export async function recordAdminActivity(
  request: Request,
  session: Pick<AdminSessionPayload, 'sub'>,
  activity: AdminActivity
): Promise<void> {
  try {
    let before = (activity.before ?? null) as State | null;
    let after = (activity.after ?? null) as State | null;
    if (before && after) ({ before, after } = pickChanges(before, after));

    const ip = extractClientIp(request);
    const input: AuditEventInput = {
      actorId: session.sub,
      actorRole: 'admin',
      action: activity.action,
      tableName: activity.table,
      recordId: activity.recordId ?? null,
      ipAddress: ip === 'unknown' ? null : ip,
      beforeState: before && (redactSensitiveData(before) as State),
      afterState: after && (redactSensitiveData(after) as State),
    };

    if (getCmsDataSource() === 'local') {
      await appendActivity(input);
    } else {
      console.info(
        '[DigitalHome:admin-activity]',
        JSON.stringify({
          at: new Date().toISOString(),
          actor: input.actorId,
          action: input.action,
          table: input.tableName,
          record: input.recordId,
          changed: Object.keys({ ...before, ...after }),
        })
      );
    }
  } catch (err) {
    logRedactedError('admin-activity', err);
  }
}
