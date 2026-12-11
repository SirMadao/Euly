/// <reference lib="webworker" />
// The only code that touches the database file. Runs in the leader window's worker.
import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { MIGRATIONS, SCHEMA_VERSION, restoreClosure, defShapeProblem, milestoneSourceProblem, type Interval, type Session } from '@euly/shared';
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
    // While a closing window still holds the files, the pool logs its failure before throwing.
    // The window retries that case quietly (client.ts), so keep those lines out of the console.
    // SQLite keeps the console.error it saw at start-up, so the filter goes in first and is
    // switched on only while the pool is being installed.
    const log = console.error.bind(console);
    let quiet = true;
    console.error = (...a: unknown[]) => { if (!(quiet && /NoModificationAllowed/.test(a.map(String).join(' ')))) log(...a); };
    try {
      // Both handles are published only once the pool is installed, so a failed install (for
      // example, a closing window still holding the files) is retried in full on this worker.
      const s3 = await sqlite3InitModule();
      const p = await s3.installOpfsSAHPoolVfs({ name: 'euly', initialCapacity: 12 });
      // Every database, journal and kept copy takes one slot of the pool. Older versions kept a
      // copy before every upgrade and never removed it, so the pool filled up and the next
      // upgrade could not open its journal (SQLITE_CANTOPEN, 2026-12-11). Drop all but the two
      // newest pre-upgrade copies, then make sure there is always room to spare.
      const copies = (p.getFileNames() as string[]).filter((n) => /^\/pre-migration-v\d+\.db$/.test(n))
        .sort((a, b) => Number(/\d+/.exec(b)![0]) - Number(/\d+/.exec(a)![0]));
      for (const old of copies.slice(2)) p.unlink(old);
      await p.reserveMinimumCapacity(Math.max(24, p.getFileCount() + 8));
      pool = p;
      sqlite3 = s3;
    } finally {
      quiet = false;
    }
  }
  if (db) return { integrity: 'ok', migratedFrom: version(), version: version() };
  const d = new pool.OpfsSAHPoolDb(DB);
  // The handle is published only after integrity and every migration succeed (module review H2),
  // so a failed open is reported again on retry instead of returning a half-migrated database.
  try {
    const check = integrity(d);
    if (check !== 'ok') throw new Error(`DAMAGED: ${check}`);
    d.exec('PRAGMA foreign_keys = ON');
    const from = d.selectValue('PRAGMA user_version') as number;
    const pending = MIGRATIONS.filter((m) => m.version > from);
    if (pending.length && from > 0) {
      // Keep a copy of the database before every migration (the two newest are kept).
      await pool.reserveMinimumCapacity(pool.getFileCount() + 8);
      await pool.importDb(`/pre-migration-v${from}.db`, pool.exportFile(DB));
    }
    try {
      migrate(d, from);
    } catch (e) {
      // Out of file slots for the journal: each migration rolls back on failure, so add room and
      // try once more from wherever it stopped.
      if (!/CANTOPEN/.test((e as Error).message)) throw e;
      await pool.reserveMinimumCapacity(pool.getFileCount() + 16);
      migrate(d, d.selectValue('PRAGMA user_version') as number);
    }
    db = d;
    return { integrity: check, migratedFrom: from, version: version() };
  } catch (e) {
    d.close();
    throw e;
  }
}

/** Apply every migration after `from`, each in its own transaction. Names the version that failed. */
function migrate(d: any, from: number) {
  for (const m of MIGRATIONS.filter((x) => x.version > from)) {
    try {
      d.transaction(() => {
        d.exec(m.sql);
        d.exec(`PRAGMA user_version = ${m.version}`);
      });
    } catch (e) {
      throw new Error(`Upgrading your data to version ${m.version} failed: ${(e as Error).message}`);
    }
  }
}

/** Tables and columns that a database at `v` must have, built by running migrations 1..v in memory. */
const expected = new Map<number, Map<string, Set<string>>>();
function schemaAt(v: number): Map<string, Set<string>> {
  if (!expected.has(v)) {
    const m = new sqlite3.oo1.DB(':memory:');
    try {
      for (const x of MIGRATIONS.filter((y) => y.version <= v)) m.exec(x.sql);
      expected.set(v, tablesOf(m));
    } finally {
      m.close();
    }
  }
  return expected.get(v)!;
}
function tablesOf(d: any): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const t of d.selectValues("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'") as string[]) {
    out.set(t, new Set((d.selectObjects(`PRAGMA table_info("${t.replace(/"/g, '""')}")`) as Array<{ name: string }>).map((c) => c.name)));
  }
  return out;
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
 * repeated click or a second window's identical action a no-op. A statement
 * marked `must` is checked the same way, wherever it is.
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
      if (((guard && idx === 0) || s.must) && d.changes() === 0) {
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

/**
 * Validate a candidate file in a separate slot without touching the live database. The file
 * must have every table and column its declared version requires (module review H1); it is then
 * migrated in that slot and every module's tables are read before it can replace live data.
 */
async function loadCandidate(bytes: Uint8Array): Promise<{ ok: true; summary: BackupSummary; migrated: Uint8Array } | { ok: false; reason: string }> {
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
      const have = tablesOf(c);
      if (REQUIRED_TABLES.some((t) => !have.has(t))) return { ok: false, reason: 'This file is not an Euly backup.' };
      const gaps: string[] = [];
      for (const [t, cols] of schemaAt(v)) {
        const got = have.get(t);
        if (!got) gaps.push(`table ${t}`);
        else for (const col of cols) if (!got.has(col)) gaps.push(`${t}.${col}`);
      }
      if (gaps.length) return { ok: false, reason: `This version ${v} backup is incomplete (missing ${gaps.slice(0, 4).join(', ')}${gaps.length > 4 ? ` and ${gaps.length - 4} more` : ''}). Your current data was not changed.` };
      if ((c.selectArrays('PRAGMA foreign_key_check') as unknown[]).length) return { ok: false, reason: 'The file has broken links between records.' };
      if (c.selectValue('SELECT count(*) FROM interval WHERE end_at IS NOT NULL AND end_at < start_at')) return { ok: false, reason: 'The file has sessions that end before they start.' };
      c.exec('PRAGMA foreign_keys = ON');
      migrate(c, v);
      // Exercise every module's reads on the migrated copy.
      for (const t of schemaAt(SCHEMA_VERSION).keys()) c.selectValue(`SELECT count(*) FROM "${t}"`);
      const problem = decodeProblems(c);
      if (problem) return { ok: false, reason: `${problem} Your current data was not changed.` };
      const n = (sql: string) => (c.selectValue(sql) as number | null) ?? 0;
      const exportedAt = (c.selectValue("SELECT value FROM meta WHERE key = 'backup.exported_at'") as string | undefined) ?? null;
      const open = c.selectObject('SELECT id, mode, started_at FROM session WHERE ended_at IS NULL LIMIT 1') as { id: string; mode: Session['mode']; started_at: number } | undefined;
      let running: BackupSummary['running'] = null;
      if (open) {
        // The same plan closeRestoredSession saves, so the preview matches what is restored.
        const plan = restoreClosure({ mode: open.mode, startedAt: open.started_at }, intervalsOf(c, open.id), exportedAt ? Number(exportedAt) : null);
        running = { mode: open.mode, startedAt: open.started_at, closeAt: plan.known ? plan.sessionEnd : null, focusMs: plan.known ? plan.focusMs : null };
      }
      const migrated: Uint8Array = pool.exportFile(CANDIDATE);
      return {
        ok: true,
        migrated,
        summary: {
          version: v,
          activities: n('SELECT count(*) FROM activity'),
          sessions: n('SELECT count(*) FROM session'),
          captures: n('SELECT count(*) FROM capture WHERE deleted = 0'),
          studios: n('SELECT count(*) FROM studio WHERE deleted = 0'),
          evidence: n('SELECT count(*) FROM forge_evidence WHERE deleted = 0'),
          items: n('SELECT count(*) FROM athena_item WHERE deleted = 0'),
          notes: n('SELECT count(*) FROM athena_note WHERE deleted = 0'),
          firstAt: n('SELECT min(started_at) FROM session') || null,
          lastAt: n('SELECT max(coalesce(ended_at, started_at)) FROM session') || null,
          exportedAt: exportedAt ? Number(exportedAt) : null,
          running
        }
      };
    } finally {
      c.close();
    }
  } catch (e) {
    return { ok: false, reason: `Could not read the file: ${(e as Error).message}` };
  }
}

/** Every index a freshly created database at the latest version has: table, uniqueness and columns. */
let expectedIndexes: Map<string, string> | null = null;
const indexShape = (c: any): Map<string, string> => new Map(
  (c.selectArrays(`SELECT m.name, m.tbl_name, l."unique", (SELECT group_concat(coalesce(i.name, '<expr>'), ',') FROM pragma_index_info(m.name) i)
    FROM sqlite_master m JOIN pragma_index_list(m.tbl_name) l ON l.name = m.name
    WHERE m.type = 'index' AND m.name NOT LIKE 'sqlite_autoindex%'`) as Array<[string, string, number, string]>)
    .map(([name, tbl, unique, cols]) => [name, `${tbl}(${cols})${unique ? ' unique' : ''}`])
);
function indexesAtLatest(): Map<string, string> {
  if (expectedIndexes) return expectedIndexes;
  const m = new sqlite3.oo1.DB(':memory:');
  try {
    migrate(m, 0);
    expectedIndexes = indexShape(m);
  } finally {
    m.close();
  }
  return expectedIndexes;
}

/**
 * Decode what the app's readers decode (review: restore validation). JSON columns must parse with
 * the shape the readers walk, nested records included, and every index the app relies on must
 * exist after migration with the same table, columns and uniqueness. Returns a sentence for Dan
 * naming the table and record, or null when the copy reads cleanly.
 */
function decodeProblems(c: any): string | null {
  const have = indexShape(c);
  for (const [name, shape] of indexesAtLatest()) {
    if (!have.has(name)) return `This backup is missing a database index (${name}).`;
    if (have.get(name) !== shape) return `This backup has a damaged database index (${name}: ${have.get(name)} instead of ${shape}).`;
  }
  for (const [id, version, json] of c.selectArrays('SELECT studio_id, version, definition FROM studio_def') as Array<[string, number, string]>) {
    let p: string | null;
    try { p = defShapeProblem(JSON.parse(json)); } catch { p = 'unreadable JSON'; }
    if (p) return `This backup has unreadable data in a Forge studio definition (studio ${id}, version ${version}: ${p}).`;
  }
  for (const [id, json] of c.selectArrays('SELECT id, source FROM mc_milestone') as Array<[string, string]>) {
    let p: string | null;
    try { p = milestoneSourceProblem(JSON.parse(json)); } catch { p = 'unreadable JSON'; }
    if (p) return `This backup has unreadable data in Mission Control milestones (milestone ${id}: ${p}).`;
  }
  const bad = (sql: string) => (c.selectValue(sql) as number | null) ?? 0;
  const checks: Array<[string, string]> = [
    ["SELECT count(*) FROM studio_def WHERE NOT json_valid(definition) OR json_type(definition, '$.stages') IS NOT 'array' OR json_type(definition, '$.measures') IS NOT 'array'", 'a Forge studio definition'],
    ["SELECT count(*) FROM athena_item WHERE NOT json_valid(tags) OR json_type(tags) IS NOT 'array'", 'an Athena item'],
    ["SELECT count(*) FROM forge_page WHERE NOT json_valid(aliases) OR NOT json_valid(tags) OR json_type(aliases) IS NOT 'array' OR json_type(tags) IS NOT 'array'", 'a studio page'],
    ["SELECT count(*) FROM mc_milestone WHERE NOT json_valid(source) OR json_type(source) IS NOT 'object'", 'Mission Control milestones'],
    ["SELECT count(*) FROM mc_priority WHERE NOT json_valid(origin) OR json_type(origin) IS NOT 'object'", 'the daily top three'],
    ["SELECT count(*) FROM chronos_block WHERE NOT json_valid(timing) OR json_type(timing) IS NOT 'object' OR NOT json_valid(source) OR (remote IS NOT NULL AND NOT json_valid(remote))", 'Chronos plans'],
    ["SELECT count(*) FROM asc_mapping WHERE NOT json_valid(shares) OR json_type(shares) IS NOT 'object'", 'Ascension mappings'],
    ["SELECT count(*) FROM academy_snapshot WHERE NOT json_valid(rows) OR json_type(rows) IS NOT 'array'", 'the Academy tracker copy'],
    ["SELECT count(*) FROM academy_history WHERE NOT json_valid(topics) OR json_type(topics) IS NOT 'array'", 'Academy history'],
    ["SELECT count(*) FROM rhythm_plan WHERE NOT json_valid(weekdays) OR json_type(weekdays) IS NOT 'array' OR NOT json_valid(steps) OR json_type(steps) IS NOT 'array'", 'Rhythm routines'],
    ["SELECT count(*) FROM bushido_commitment WHERE NOT json_valid(history) OR json_type(history) IS NOT 'array' OR (ref IS NOT NULL AND (NOT json_valid(ref) OR json_type(ref) IS NOT 'object'))", 'Bushido commitments'],
    ["SELECT count(*) FROM session_review WHERE NOT json_valid(reasons) OR NOT json_valid(observed)", 'a session review'],
    ["SELECT count(*) FROM meta WHERE key IN ('game.off', 'quest.kept', 'quotes.daily', 'observatory.terms') AND NOT json_valid(value)", 'a saved setting']
  ];
  for (const [sql, what] of checks) if (bad(sql)) return `This backup has unreadable data in ${what}.`;
  return null;
}

async function inspect(bytes: Uint8Array) {
  const r = await loadCandidate(bytes);
  pool.unlink(CANDIDATE);
  return r.ok ? { ok: true, summary: r.summary } : r;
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
    await pool.importDb(DB, r.migrated);
    await open();
    closeRestoredSession(r.summary.exportedAt);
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

/**
 * A session still running in the backup (module review H3). With the export instant recorded,
 * it is closed there (a timer no later than its deadline), and a long or 04:00-crossing
 * stopwatch goes to review as usual. An older backup without that instant keeps the original
 * observations and goes to review with an unknown finish, earning nothing until Dan decides.
 */
function closeRestoredSession(exportedAt: number | null) {
  const s = db.selectObject('SELECT id, mode, started_at FROM session WHERE ended_at IS NULL LIMIT 1') as { id: string; mode: Session['mode']; started_at: number } | undefined;
  if (!s) return;
  const ivs = intervalsOf(db, s.id);
  const plan = restoreClosure({ mode: s.mode, startedAt: s.started_at }, ivs, exportedAt);
  db.transaction(() => {
    for (const [id, end] of plan.ends) db.exec({ sql: 'UPDATE interval SET end_at = ? WHERE id = ? AND end_at IS NULL', bind: [end, id] });
    db.exec({ sql: 'UPDATE session SET ended_at = ? WHERE id = ?', bind: [plan.sessionEnd, s.id] });
    if (plan.reasons.length) {
      const observed = { finishAt: plan.finishAt, intervals: ivs, startedAt: s.started_at, endedAt: null };
      db.exec({ sql: 'INSERT OR IGNORE INTO session_review (session_id, reasons, observed, decision, decided_at, created_at) VALUES (?, ?, ?, NULL, NULL, ?)', bind: [s.id, JSON.stringify(plan.reasons), JSON.stringify(observed), Date.now()] });
    }
  });
}

function intervalsOf(d: { selectObjects: (sql: string, bind?: unknown[]) => unknown[] }, sessionId: string): Interval[] {
  return (d.selectObjects('SELECT * FROM interval WHERE session_id = ? ORDER BY start_at', [sessionId]) as any[]).map((r) => ({
    id: r.id, sessionId: r.session_id, activityId: r.activity_id, kind: r.kind, phase: r.phase, block: r.block, scheduled: r.scheduled === 1, startAt: r.start_at, endAt: r.end_at, deadlineAt: r.deadline_at
  }));
}

/** Export the live file, recording the instant so a session running now can be closed correctly on restore. */
function exportDb(at: number): Uint8Array {
  const d = requireDb();
  // The page's clock, the same one that recorded the session facts.
  d.exec({ sql: "INSERT INTO meta (key, value) VALUES ('backup.exported_at', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", bind: [String(at)] });
  return pool.exportFile(DB);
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
      return exportDb(req.at);
    case 'inspect':
      return inspect(req.bytes);
    case 'import':
      return importDb(req.bytes);
    case 'rescue':
      if (!pool) throw new Error('Euly’s storage could not be opened at all.');
      return { bytes: (pool.getFileNames() as string[]).includes(DB) ? pool.exportFile(DB) : null, files: pool.getFileNames(), count: pool.getFileCount(), capacity: pool.getCapacity() };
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
