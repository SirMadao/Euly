export interface Stmt {
  sql: string;
  bind?: unknown[];
}

export type DbRequest =
  | { op: 'open' }
  | { op: 'select'; sql: string; bind?: unknown[] }
  | { op: 'tx'; stmts: Stmt[]; guard?: boolean }
  | { op: 'export' }
  | { op: 'import'; bytes: Uint8Array }
  | { op: 'info' };

export type DbResponse = { id: string; ok: true; value: unknown } | { id: string; ok: false; error: string };
