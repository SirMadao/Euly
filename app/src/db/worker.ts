/// <reference lib="webworker" />
// The only code that touches the database file. Runs in the leader window's worker.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { MIGRATIONS, SCHEMA_VERSION } from '@euly/shared';
import type { BackupSummary, DbRequest, DbResponse, Stmt } from './protocol';

const DB = '/euly.db';
const CANDIDATE = '/candidate.db';
const PREVIOUS = '/previous.db';
const REQUIRED_TABLES = ['activity', 'session', 'interval', 'capture', 'outbox'];

let sqlite3: any;
let pool: any;
let db: any = null;

function integrity(d: any): string {
  try {
    return (d.selectValues('PRAGMA integrity_check') as string[]).join('; ');
  } catch (e) {
    return `error: ${(e as Error).message}`;
  }
}

async function open(): Promise<{ integrity: string; migratedFrom: number; version: number }> {
  if (!sqlite3) {
    sqlite3 = await sqlite3InitModule();
    pool = await sqlite3.installOpfsSAHPoolVfs({ name: 'euly', initialCapacity: 12 });
  }
  if (db) return { integrity: 'ok', migratedFrom: version(), version: version() };
  const d = new pool.OpfsSAHPoolDb(DB);
  const check = integrity(d);
  if (check !== 'ok') {
    d.close();
    throw new Error(`DAMAGED: ${check}`);
  }
  db = d;
  db.exec('PRAGMA foreign_keys = ON');
  const from = version();
  const pending = MIGRATIONS.filter((m) => m.version > from);
  if (pending.length && from > 0) {
    // Keep a copy of the database before every migration.
    await pool.importDb(`/pre-migration-v${from}.db`, pool.exportFile(DB));
  }
  for (const m of pending) {
    db.transaction(() => {
      db.exec(m.sql);
      db.exec(`PRAGMA user_version = ${m.version}`);
    });
  }
  return { integrity: check, migratedFrom: from, version: version() };
}

const version = (): number => db.selectValue('PRAGMA user_version') as number;

function requireDb() {
  if (!db) throw new Error('The database is not open.');
  return db;
}

function select(sql: string, bind: unknown[] = []): Record<string, unknown>[] {
  return requireDb().selectObjects(sql, bind);
}

/**
 * Run statements in one transaction. If `guard` is set, the first statement
 * must change at least one row or everything is rolled back: this makes a
 * repeated click or a second window's identical action a no-op.
 */
function tx(stmts: Stmt[], guard: boolean, mutationId: string): { applied: boolean } {
  const d = requireDb();
  let applied = true;
  // A retried mutation (same id) returns its original success without re-running (review H2).
  if (version() >= 2 && d.selectValue('SELECT 1 FROM mutation WHERE id = ?', [mutationId])) return { applied: true };
  d.exec('BEGIN IMMEDIATE');
  try {
    if (version() >= 2) d.exec({ sql: 'INSERT INTO mutation (id, at) VALUES (?, ?)', bind: [mutationId, Date.now()] });
    stmts.forEach((s, idx) => {
      d.exec({ sql: s.sql, bind: s.bind ?? [] });
      if (guard && idx === 0 && d.changes() === 0) {
        applied = false;
        throw new Error('__guard__');
      }
    });
    d.exec('COMMIT');
  } catch (e) {
    d.exec('ROLLBACK');
    if ((e as Error).message !== '__guard__') throw e;
  }
  return { applied };
}

/** Validate a candidate file in a separate slot without touching the live database (review H1). */
async function loadCandidate(bytes: Uint8Array): Promise<{ ok: true; summary: BackupSummary } | { ok: false; reason: string }> {
  if (bytes.length > 512 * 1024 * 1024) return { ok: false, reason: 'File is too large to be an Euly backup.' };
  try {
    await pool.importDb(CANDIDATE, bytes);
  } catch (e) {
    return { ok: false, reason: `Not a valid database file: ${(e as Error).message}` };
  }
  try {
    const c = new pool.OpfsSAHPoolDb(CANDIDATE);
    try {
      const check = integrity(c);
      if (check !== 'ok') return { ok: false, reason: `The file is damaged: ${check.slice(0, 200)}` };
      const v = c.selectValue('PRAGMA user_version') as number;
      if (v < 1 || v > SCHEMA_VERSION) return { ok: false, reason: `Unsupported Euly data version ${v}.` };
      const tables = c.selectValues("SELECT name FROM sqlite_master WHERE type = 'table'") as string[];
      const missing = REQUIRED_TABLES.filter((t) => !tables.includes(t));
      if (missing.length) return { ok: false, reason: 'This file is not an Euly backup.' };
      if ((c.selectArrays('PRAGMA foreign_key_check') as unknown[]).length) return { ok: false, reason: 'The file has broken links between records.' };
      if (c.selectValue('SELECT count(*) FROM interval WHERE end_at IS NOT NULL AND end_at < start_at')) return { ok: false, reason: 'The file has sessions that end before they start.' };
      const n = (sql: string) => c.selectValue(sql) as number;
      return {
        ok: true,
        summary: {
          version: v,
          activities: n('SELECT count(*) FROM activity'),
          sessions: n('SELECT count(*) FROM session'),
          captures: n('SELECT count(*) FROM capture WHERE deleted = 0'),
          firstAt: n('SELECT min(started_at) FROM session') ?? null,
          lastAt: n('SELECT max(coalesce(ended_at, started_at)) FROM session') ?? null,
          openSession: n('SELECT count(*) FROM session WHERE ended_at IS NULL') > 0
        }
      };
    } finally {
      c.close();
    }
  } catch (e) {
    return { ok: false, reason: `Could not read the file: ${(e as Error).message}` };
  }
}

async function inspect(bytes: Uint8Array) {
  const r = await loadCandidate(bytes);
  pool.unlink(CANDIDATE);
  return r;
}

/**
 * Replace the live database only after the candidate validates, keeping the
 * previous copy so a failed activation rolls back.
 */
async function importDb(bytes: Uint8Array): Promise<{ accepted: boolean; reason: string }> {
  const r = await loadCandidate(bytes);
  pool.unlink(CANDIDATE);
  if (!r.ok) return { accepted: false, reason: r.reason };
  const previous = db ? pool.exportFile(DB) : null;
  if (previous) await pool.importDb(PREVIOUS, previous);
  if (db) {
    db.close();
    db = null;
  }
  try {
    await pool.importDb(DB, bytes);
    await open();
    // A session running when the backup was made is closed at the last recorded instant,
    // so a backup restored weeks later doesn't credit weeks of time.
    const last = db.selectValue(
      'SELECT max(x) FROM (SELECT max(start_at) AS x FROM interval UNION ALL SELECT max(end_at) FROM interval UNION ALL SELECT max(started_at) FROM session)'
    ) as number | null;
    if (last) {
      db.transaction(() => {
        db.exec({ sql: 'UPDATE interval SET end_at = max(start_at, min(coalesce(deadline_at, ?), ?)) WHERE end_at IS NULL', bind: [last, last] });
        db.exec({ sql: 'UPDATE session SET ended_at = max(started_at, ?) WHERE ended_at IS NULL', bind: [last] });
      });
    }
    return { accepted: true, reason: 'ok' };
  } catch (e) {
    if (db) {
      db.close();
      db = null;
    }
    if (previous) {
      await pool.importDb(DB, previous);
      await open();
    }
    return { accepted: false, reason: `Restore failed and your previous data was kept: ${(e as Error).message}` };
  }
}

async function handle(req: DbRequest): Promise<unknown> {
  switch (req.op) {
    case 'open':
      return open();
    case 'select':
      return select(req.sql, req.bind);
    case 'tx':
      return tx(req.stmts, req.guard ?? false, req.mutationId);
    case 'export':
      requireDb();
      return pool.exportFile(DB);
    case 'inspect':
      return inspect(req.bytes);
    case 'import':
      return importDb(req.bytes);
    case 'info':
      return { integrity: integrity(requireDb()), version: version(), files: pool.getFileNames() };
  }
}

// One command at a time, in arrival order: export, restore and writes never interleave (review H2).
let queue: Promise<void> = Promise.resolve();
self.onmessage = (ev: MessageEvent<{ id: string; req: DbRequest }>) => {
  const { id, req } = ev.data;
  queue = queue.then(async () => {
    let res: DbResponse;
    try {
      res = { id, ok: true, value: await handle(req) };
    } catch (e) {
      res = { id, ok: false, error: (e as Error).message ?? String(e) };
    }
    self.postMessage(res);
  });
};
