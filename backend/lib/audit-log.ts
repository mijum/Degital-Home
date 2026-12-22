import { createHash, randomUUID } from 'node:crypto';

export class AuditLogImmutableError extends Error {
  readonly code = 'AUDIT_LOG_IMMUTABLE';

  constructor(operation: 'UPDATE' | 'DELETE' | 'TRUNCATE') {
    super(
      `AUDIT_LOG_IMMUTABLE: ${operation} is strictly prohibited on append-only audit_events.`
    );
    this.name = 'AuditLogImmutableError';
  }
}

export interface AuditEventInput {
  actorId?: string | null;
  actorRole?: 'admin' | 'customer' | 'anonymous' | 'system';
  action: string;
  tableName: string;
  recordId?: string | null;
  ipAddress?: string | null;
  beforeState?: Record<string, unknown> | null;
  afterState?: Record<string, unknown> | null;
}

export interface AuditEventRecord {
  readonly id: string;
  readonly occurred_at: string;
  readonly actor_id: string | null;
  readonly actor_role: string;
  readonly action: string;
  readonly table_name: string;
  readonly record_id: string | null;
  readonly ip_hash: string | null;
  readonly before_state: Record<string, unknown> | null;
  readonly after_state: Record<string, unknown> | null;
  readonly prev_hash: string;
  readonly event_hash: string;
}

/** `prev_hash` of the first event in a chain. */
export const GENESIS_PREV_HASH = '0'.repeat(64);

function hashIpForAudit(ip: string | null | undefined): string | null {
  if (!ip || !ip.trim()) return null;
  return createHash('sha256')
    .update(`dh_audit_ip:${ip.trim()}`, 'utf8')
    .digest('hex')
    .slice(0, 32);
}

function computeEventHash(
  prevHash: string,
  payload: Omit<AuditEventRecord, 'event_hash'>
): string {
  const canonical = JSON.stringify({
    id: payload.id,
    occurred_at: payload.occurred_at,
    actor_id: payload.actor_id,
    actor_role: payload.actor_role,
    action: payload.action,
    table_name: payload.table_name,
    record_id: payload.record_id,
    ip_hash: payload.ip_hash,
    before_state: payload.before_state,
    after_state: payload.after_state,
    prev_hash: prevHash,
  });
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/** Builds one frozen event, hash-chained to the event before it. */
export function createAuditEvent(
  input: AuditEventInput,
  prevHash: string
): AuditEventRecord {
  const baseRecord: Omit<AuditEventRecord, 'event_hash'> = {
    id: `aud_${randomUUID().replace(/-/g, '')}`,
    occurred_at: new Date().toISOString(),
    actor_id: input.actorId?.trim() || null,
    actor_role: input.actorRole ?? 'system',
    action: input.action.trim(),
    table_name: input.tableName.trim(),
    record_id: input.recordId?.trim() || null,
    ip_hash: hashIpForAudit(input.ipAddress),
    before_state: input.beforeState
      ? Object.freeze({ ...input.beforeState })
      : null,
    after_state: input.afterState
      ? Object.freeze({ ...input.afterState })
      : null,
    prev_hash: prevHash,
  };
  return Object.freeze({
    ...baseRecord,
    event_hash: computeEventHash(prevHash, baseRecord),
  });
}

/** Recomputes the whole chain; a changed, removed or reordered event breaks it. */
export function verifyAuditChain(
  events: readonly AuditEventRecord[]
): { valid: boolean; brokenAtIndex?: number } {
  for (let i = 0; i < events.length; i += 1) {
    const event = events[i];
    const expectedPrev = i === 0 ? GENESIS_PREV_HASH : events[i - 1].event_hash;
    if (
      event.prev_hash !== expectedPrev ||
      event.event_hash !== computeEventHash(expectedPrev, event)
    ) {
      return { valid: false, brokenAtIndex: i };
    }
  }
  return { valid: true };
}

/**
 * Append-Only Tamper-Evident Audit Log Store.
 * Enforces immutability via Object.freeze, SHA-256 hash chaining, and explicit
 * rejection of UPDATE, DELETE, and TRUNCATE operations (mirroring PostgreSQL
 * triggers on `public.audit_events`).
 */
export class AppendOnlyAuditLog {
  private readonly events: AuditEventRecord[] = [];

  append(input: AuditEventInput): AuditEventRecord {
    const prevHash =
      this.events.length > 0
        ? this.events[this.events.length - 1].event_hash
        : GENESIS_PREV_HASH;

    const fullRecord = createAuditEvent(input, prevHash);
    this.events.push(fullRecord);
    return fullRecord;
  }

  list(): readonly AuditEventRecord[] {
    return Object.freeze([...this.events]);
  }

  verifyIntegrity(): { valid: boolean; brokenAtIndex?: number } {
    return verifyAuditChain(this.events);
  }

  update(id: string, patch: Partial<AuditEventRecord>): never {
    void id;
    void patch;
    throw new AuditLogImmutableError('UPDATE');
  }

  delete(id: string): never {
    void id;
    throw new AuditLogImmutableError('DELETE');
  }

  truncate(): never {
    throw new AuditLogImmutableError('TRUNCATE');
  }
}
