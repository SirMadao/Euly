/// <reference lib="webworker" />
// Database worker for the storage spike. Only the leader window runs it,
// so there is exactly one writer (see leader.ts).
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import type { Request, Response, Stats } from './protocol';

const DB = '/spike.db';
const CANDIDATE = '/candidate.db';
const PRE_MIGRATION = '/pre-migration-backup.db';

let sqlite3: any;
let pool: any;
let db: any = null;
let startupIntegrity = 'not checked';

async function init(): Promise<{ startupIntegrity: string; files: string[] }> {
  if (!sqlite3) {
    sqlite3 = await sqlite3InitModule();
    pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'euly-spike', initialCapacity: 12 });
  }
  open();
  return { startupIntegrity, files: pool.getFileNames() };
}

function open(): void {
  if (db) return;
  db = new pool.OpfsSAHPoolDb(DB);
  startupIntegrity = integrity(db);
  if (startupIntegrity !== 'ok') {
    // Refuse to write to a damaged database: close it and leave it in place.
    db.close();
    db = null;
    throw new Error(`Startup integrity check failed: ${startupIntegrity}. Restore from a backup.`);
  }
  if (version() === 0) {
    db.exec(`
      CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE rows (
        id INTEGER PRIMARY KEY,
        batch TEXT NOT NULL,
        seq INTEGER NOT NULL,
        payload TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (batch, seq)
      );
      PRAGMA user_version = 1;
    `);
  }
}

function integrity(d: any): string {
  try {
    const rows: string[] = d.selectValues('PRAGMA integrity_check');
    return rows.join('; ');
  } catch (e) {
    return `error: ${(e as Error).message}`;
  }
}

function version(): number {
  return db.selectValue('PRAGMA user_version') as number;
}

function requireDb() {
  if (!db) throw new Error('Database is not open. Restore a backup or wipe first.');
  return db;
}

function payload(size: number, seed: number): string {
  let s = '';
  let x = seed * 2654435761;
  while (s.length < size) {
    x = (x * 1103515245 + 12345) >>> 0;
    s += x.toString(36);
  }
  return s.slice(0, size);
}

function writeBatch(batch: string, count: number, size: number): number {
  const d = requireDb();
  let inserted = 0;
  const now = Date.now();
  d.transaction(() => {
    const st = d.prepare('INSERT OR IGNORE INTO rows (batch, seq, payload, created_at) VALUES (?, ?, ?, ?)');
    try {
      for (let i = 0; i < count; i++) {
        st.bind([batch, i, payload(size, i + 1), now]).stepReset();
        inserted += d.changes();
      }
    } finally {
      st.finalize();
    }
  });
  return inserted;
}

function writeOne(batch: string, seq: number): number {
  const d = requireDb();
  d.exec({
    sql: 'INSERT OR IGNORE INTO rows (batch, seq, payload, created_at) VALUES (?, ?, ?, ?)',
    bind: [batch, seq, payload(64, seq + 1), Date.now()]
  });
  return d.changes();
}

async function stats(): Promise<Stats> {
  const d = requireDb();
  const rows: Array<[number, string, number, string]> = d.selectArrays(
    'SELECT id, batch, seq, payload FROM rows ORDER BY id'
  );
  const text = rows.map((r) => r.join('|')).join('\n');
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  const checksum = Array.from(new Uint8Array(hash).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
  const batches: Record<string, number> = {};
  for (const [batch, n] of d.selectArrays('SELECT batch, count(*) FROM rows GROUP BY batch') as Array<[string, number]>) {
    batches[batch] = n;
  }
  const pageCount = d.selectValue('PRAGMA page_count') as number;
  const pageSize = d.selectValue('PRAGMA page_size') as number;
  return {
    count: rows.length,
    checksum,
    batches,
    schemaVersion: version(),
    integrity: integrity(d),
    bytes: pageCount * pageSize,
    files: pool.getFileNames()
  };
}

async function migrate(): Promise<{ from: number; to: number; before: Stats; after: Stats }> {
  const d = requireDb();
  const from = version();
  const before = await stats();
  if (from >= 2) return { from, to: from, before, after: before };
  // Backup before every migration.
  await pool.importDb(PRE_MIGRATION, pool.exportFile(DB));
  d.transaction(() => {
    d.exec(`
      ALTER TABLE rows ADD COLUMN tag TEXT NOT NULL DEFAULT 'v1';
      UPDATE rows SET tag = 'v2';
      CREATE INDEX rows_tag ON rows (tag);
      PRAGMA user_version = 2;
    `);
  });
  return { from, to: version(), before, after: await stats() };
}

function exportDb(): Uint8Array {
  requireDb();
  return pool.exportFile(DB);
}

async function wipe(): Promise<void> {
  if (db) {
    db.close();
    db = null;
  }
  pool.unlink(DB);
  open();
}

/** Import only after the candidate passes an integrity check. */
async function importDb(bytes: Uint8Array): Promise<{ accepted: boolean; reason: string }> {
  try {
    await pool.importDb(CANDIDATE, bytes);
  } catch (e) {
    return { accepted: false, reason: `not a valid database file: ${(e as Error).message}` };
  }
  let reason: string;
  try {
    const cand = new pool.OpfsSAHPoolDb(CANDIDATE);
    reason = integrity(cand);
    cand.close();
  } catch (e) {
    reason = `error: ${(e as Error).message}`;
  }
  if (reason !== 'ok') {
    pool.unlink(CANDIDATE);
    return { accepted: false, reason };
  }
  if (db) {
    db.close();
    db = null;
  }
  await pool.importDb(DB, bytes);
  pool.unlink(CANDIDATE);
  open();
  return { accepted: true, reason };
}

/** Make a damaged copy of the current database and try to import it. */
async function corruptionTest(): Promise<{ accepted: boolean; reason: string; currentStillOk: string }> {
  const bytes = exportDb().slice();
  const pageSize = (requireDb().selectValue('PRAGMA page_size') as number) || 4096;
  if (bytes.length < pageSize * 4) throw new Error('Write rows first so there is something to damage.');
  for (let i = pageSize * 2; i < Math.min(bytes.length, pageSize * 4); i++) bytes[i] = 0xab;
  const result = await importDb(bytes);
  return { ...result, currentStillOk: integrity(requireDb()) };
}

async function handle(req: Request): Promise<unknown> {
  switch (req.op) {
    case 'init':
      return init();
    case 'writeBatch':
      return writeBatch(req.batch, req.count, req.size);
    case 'writeOne':
      return writeOne(req.batch, req.seq);
    case 'stats':
      return stats();
    case 'migrate':
      return migrate();
    case 'export':
      return exportDb();
    case 'wipe':
      return wipe();
    case 'import':
      return importDb(req.bytes);
    case 'corruptionTest':
      return corruptionTest();
  }
}

self.onmessage = async (ev: MessageEvent<{ id: string; req: Request }>) => {
  const { id, req } = ev.data;
  let res: Response;
  try {
    res = { id, ok: true, value: await handle(req) };
  } catch (e) {
    res = { id, ok: false, error: (e as Error).message ?? String(e) };
  }
  self.postMessage(res);
};
