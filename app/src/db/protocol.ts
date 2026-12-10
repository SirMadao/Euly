export interface Stmt {
  sql: string;
  bind?: unknown[];
}

export interface BackupSummary {
  version: number;
  activities: number;
  sessions: number;
  captures: number;
  firstAt: number | null;
  lastAt: number | null;
  openSession: boolean;
}

/** Requests any window may send to the leader. */
export type SharedRequest =
  | { op: 'select'; sql: string; bind?: unknown[] }
  | { op: 'tx'; stmts: Stmt[]; guard?: boolean; mutationId: string }
  | { op: 'info' };

/** Requests only the leader window may make: they carry or return the whole database. */
export type LeaderRequest =
  | { op: 'open' }
  | { op: 'export' }
  | { op: 'inspect'; bytes: Uint8Array }
  | { op: 'import'; bytes: Uint8Array };

export type DbRequest = SharedRequest | LeaderRequest;

export const SHARED_OPS = new Set(['select', 'tx', 'info']);

export type DbResponse = { id: string; ok: true; value: unknown } | { id: string; ok: false; error: string };
