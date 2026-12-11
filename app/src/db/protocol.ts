export interface Stmt {
  sql: string;
  bind?: unknown[];
  /** This statement must change a row, or the whole transaction is rolled back and reports not applied. */
  must?: boolean;
}

export interface BackupSummary {
  version: number;
  activities: number;
  sessions: number;
  captures: number;
  studios: number;
  evidence: number;
  items: number;
  notes: number;
  firstAt: number | null;
  lastAt: number | null;
  /** When the backup was made; null for backups from before this was recorded. */
  exportedAt: number | null;
  /** A session running when the backup was made, and how it would be closed (null closeAt: unknown, goes to review). */
  running: { mode: string; startedAt: number; closeAt: number | null; focusMs: number | null } | null;
}

/** Requests any window may send to the leader. */
export type SharedRequest =
  | { op: 'select'; sql: string; bind?: unknown[] }
  | { op: 'tx'; stmts: Stmt[]; guard?: boolean; mutationId: string }
  | { op: 'info' };

/** Requests only the leader window may make: they carry or return the whole database. */
export type LeaderRequest =
  | { op: 'open' }
  | { op: 'export'; at: number }
  | { op: 'inspect'; bytes: Uint8Array }
  | { op: 'import'; bytes: Uint8Array }
  | { op: 'rescue' };

export type DbRequest = SharedRequest | LeaderRequest;

export const SHARED_OPS = new Set(['select', 'tx', 'info']);

export type DbResponse = { id: string; ok: true; value: unknown } | { id: string; ok: false; error: string };
