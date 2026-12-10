export type Request =
  | { op: 'init' }
  | { op: 'writeBatch'; batch: string; count: number; size: number }
  | { op: 'writeOne'; batch: string; seq: number }
  | { op: 'stats' }
  | { op: 'migrate' }
  | { op: 'export' }
  | { op: 'wipe' }
  | { op: 'import'; bytes: Uint8Array }
  | { op: 'corruptionTest' };

export type Response = { id: string; ok: true; value: unknown } | { id: string; ok: false; error: string };

export interface Stats {
  count: number;
  checksum: string;
  batches: Record<string, number>;
  schemaVersion: number;
  integrity: string;
  bytes: number;
  files: string[];
}
