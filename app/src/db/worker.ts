/// <reference lib="webworker" />
// The only code that touches the database file. Runs in the leader window's worker.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { MIGRATIONS } from '@euly/shared';
import type { DbRequest, DbResponse, Stmt } from './protocol';

const DB = '/euly.db';
const CANDIDATE = '/candidate.db';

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
function tx(stmts: Stmt[], guard: boolean): { applied: boolean } {
  const d = requireDb();
  let applied = true;
  d.exec('BEGIN IMMEDIATE');
  try {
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

async function importDb(bytes: Uint8Array): Promise<{ accepted: boolean; reason: string }> {
  try {
    await pool.importDb(CANDIDATE, bytes);
  } catch (e) {
    return { accepted: false, reason: `Not a valid Euly backup: ${(e as Error).message}` };
  }
  let reason: string;
  let ok = false;
  try {
    const c = new pool.OpfsSAHPoolDb(CANDIDATE);
    reason = integrity(c);
    ok = reason === 'ok' && (c.selectValue("SELECT count(*) FROM sqlite_master WHERE name = 'session'") as number) === 1;
    if (reason === 'ok' && !ok) reason = 'This file is not an Euly database.';
    c.close();
  } catch (e) {
    reason = `error: ${(e as Error).message}`;
  }
  pool.unlink(CANDIDATE);
  if (!ok) return { accepted: false, reason };
  if (db) {
    db.close();
    db = null;
  }
  await pool.importDb(DB, bytes);
  await open();
  return { accepted: true, reason };
}

async function handle(req: DbRequest): Promise<unknown> {
  switch (req.op) {
    case 'open':
      return open();
    case 'select':
      return select(req.sql, req.bind);
    case 'tx':
      return tx(req.stmts, req.guard ?? false);
    case 'export':
      requireDb();
      return pool.exportFile(DB);
    case 'import':
      return importDb(req.bytes);
    case 'info':
      return { integrity: integrity(requireDb()), version: version(), files: pool.getFileNames() };
  }
}

self.onmessage = async (ev: MessageEvent<{ id: string; req: DbRequest }>) => {
  const { id, req } = ev.data;
  let res: DbResponse;
  try {
    res = { id, ok: true, value: await handle(req) };
  } catch (e) {
    res = { id, ok: false, error: (e as Error).message ?? String(e) };
  }
  self.postMessage(res);
};
