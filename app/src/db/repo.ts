// Domain reads and writes. Every fact write also appends an op to the outbox,
// so sync can be added later without migrating data.
import {
  focusLedger, Hlc, newId, totalXp, levelFor, EXAMS_2027, derivedId,
  type StudioDef, type Evidence,
  type Exam,
  type Interval, type LedgerEntry, type Op, type Session
} from '@euly/shared';
import { db } from './client';
import type { Stmt } from './protocol';
import type { SubjectColour } from '../styles/subjects';

const deviceId = (() => {
  let id = localStorage.getItem('euly-device');
  if (!id) {
    id = newId();
    localStorage.setItem('euly-device', id);
  }
  return id;
})();
const hlc = new Hlc(deviceId.slice(-8), Date.now, localStorage.getItem('euly-hlc'), (v) => localStorage.setItem('euly-hlc', v));

function outbox(tbl: string, rowId: string, fields: Record<string, unknown>, deleted = false): Stmt {
  return {
    sql: 'INSERT INTO outbox (op_id, hlc, tbl, row_id, fields, deleted) VALUES (?, ?, ?, ?, ?, ?)',
    bind: [newId(), hlc.now(), tbl, rowId, JSON.stringify(fields), deleted ? 1 : 0]
  };
}

// ---------- activities ----------

export type Kind = 'study' | 'practice';
export interface Activity {
  id: string;
  name: string;
  kind: Kind;
  colour: SubjectColour;
  sort: number;
  archived: boolean;
}

export async function listActivities(includeArchived = false): Promise<Activity[]> {
  const rows = await db.select<{ id: string; name: string; kind: Kind; colour: SubjectColour; sort: number; archived: number }>(
    `SELECT id, name, kind, colour, sort, archived FROM activity ${includeArchived ? '' : 'WHERE archived = 0'} ORDER BY sort, name`
  );
  return rows.map((r) => ({ ...r, archived: r.archived === 1 }));
}

export async function addActivity(name: string, kind: Kind, colour: SubjectColour): Promise<void> {
  const id = newId();
  const now = Date.now();
  const [{ n }] = (await db.select<{ n: number }>('SELECT coalesce(max(sort), 0) + 1 AS n FROM activity')) as [{ n: number }];
  const fields = { name: name.trim(), kind, colour, sort: n, archived: 0, created_at: now, updated_at: now };
  await db.tx([
    { sql: 'INSERT OR IGNORE INTO activity (id, name, kind, colour, sort, archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(fields)] },
    outbox('activity', id, fields)
  ]);
}

// ---------- sessions ----------

type SessionRow = { id: string; activity_id: string; mode: Session['mode']; focus_ms: number | null; break_ms: number | null; started_at: number; ended_at: number | null };
type IntervalRow = { id: string; session_id: string; activity_id: string; kind: Interval['kind']; phase: Interval['phase']; block: number; scheduled: number; start_at: number; end_at: number | null; deadline_at: number | null };

const toSession = (r: SessionRow): Session => ({ id: r.id, activityId: r.activity_id, mode: r.mode, focusMs: r.focus_ms, breakMs: r.break_ms, startedAt: r.started_at, endedAt: r.ended_at });
const toInterval = (r: IntervalRow): Interval => ({ id: r.id, sessionId: r.session_id, activityId: r.activity_id, kind: r.kind, phase: r.phase, block: r.block, scheduled: r.scheduled === 1, startAt: r.start_at, endAt: r.end_at, deadlineAt: r.deadline_at });

export async function openSession(): Promise<{ session: Session | null; intervals: Interval[] }> {
  const rows = await db.select<SessionRow>('SELECT * FROM session WHERE ended_at IS NULL LIMIT 1');
  if (!rows[0]) return { session: null, intervals: [] };
  const ivs = await db.select<IntervalRow>('SELECT * FROM interval WHERE session_id = ? ORDER BY start_at', [rows[0].id]);
  return { session: toSession(rows[0]), intervals: ivs.map(toInterval) };
}

/** Sessions and intervals that may overlap [from, to). */
export async function sessionsBetween(from: number, to: number): Promise<{ sessions: Session[]; intervals: Interval[] }> {
  const sessions = (await db.select<SessionRow>('SELECT * FROM session WHERE started_at < ? AND (ended_at IS NULL OR ended_at >= ?)', [to, from])).map(toSession);
  if (!sessions.length) return { sessions, intervals: [] };
  const ids = sessions.map(() => '?').join(',');
  const intervals = (await db.select<IntervalRow>(`SELECT * FROM interval WHERE session_id IN (${ids}) ORDER BY start_at`, sessions.map((s) => s.id))).map(toInterval);
  return { sessions, intervals };
}

function opStmts(op: Op): Stmt[] {
  switch (op.type) {
    case 'insertSession': {
      const s = op.session;
      const f = { activity_id: s.activityId, mode: s.mode, focus_ms: s.focusMs, break_ms: s.breakMs, started_at: s.startedAt, ended_at: s.endedAt };
      return [{ sql: 'INSERT OR IGNORE INTO session (id, activity_id, mode, focus_ms, break_ms, started_at, ended_at) VALUES (?, ?, ?, ?, ?, ?, ?)', bind: [s.id, ...Object.values(f)] }, outbox('session', s.id, f)];
    }
    case 'insertInterval': {
      const i = op.interval;
      const f = { session_id: i.sessionId, activity_id: i.activityId, kind: i.kind, phase: i.phase, block: i.block, scheduled: i.scheduled ? 1 : 0, start_at: i.startAt, end_at: i.endAt, deadline_at: i.deadlineAt };
      return [{ sql: 'INSERT OR IGNORE INTO interval (id, session_id, activity_id, kind, phase, block, scheduled, start_at, end_at, deadline_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', bind: [i.id, ...Object.values(f)] }, outbox('interval', i.id, f)];
    }
    case 'closeInterval':
      return [{ sql: 'UPDATE interval SET end_at = ? WHERE id = ? AND end_at IS NULL', bind: [op.at, op.id] }, outbox('interval', op.id, { end_at: op.at })];
    case 'endSession':
      return [{ sql: 'UPDATE session SET ended_at = ? WHERE id = ? AND ended_at IS NULL', bind: [op.at, op.id] }, outbox('session', op.id, { ended_at: op.at })];
  }
}

/**
 * Persist engine ops in one transaction. The first op guards the transition:
 * if another window already made it, nothing is written.
 */
export async function applySessionOps(ops: Op[]): Promise<boolean> {
  if (!ops.length) return false;
  const stmts = ops.flatMap(opStmts);
  const applied = await db.tx(stmts, true);
  if (applied) await recomputeXp();
  return applied;
}

// ---------- XP ----------

export async function recomputeXp(): Promise<void> {
  const intervals = (await db.select<IntervalRow>("SELECT * FROM interval WHERE phase = 'focus'")).map(toInterval);
  const ledger = focusLedger(intervals, Date.now());
  await db.tx([
    { sql: 'DELETE FROM xp_ledger' },
    ...ledger.map((e) => ({
      sql: 'INSERT OR REPLACE INTO xp_ledger (id, rule_id, rule_version, source_id, period, units) VALUES (?, ?, ?, ?, ?, ?)',
      bind: [e.id, e.ruleId, e.ruleVersion, e.sourceId, e.period, e.units]
    }))
  ]);
}

export async function xpStatus(): Promise<{ xp: number; level: number; intoLevel: number; needed: number }> {
  const rows = await db.select<{ id: string; rule_id: string; rule_version: number; source_id: string; period: string; units: number }>('SELECT * FROM xp_ledger');
  const ledger: LedgerEntry[] = rows.map((r) => ({ id: r.id, ruleId: r.rule_id, ruleVersion: r.rule_version, sourceId: r.source_id, period: r.period, units: r.units }));
  const xp = totalXp(ledger);
  return { xp, ...levelFor(xp) };
}

// ---------- inbox ----------

export interface Capture {
  id: string;
  text: string;
  createdAt: number;
}

/** Save a capture. Pass the same id to retry without creating a duplicate. */
export async function saveCapture(id: string, text: string): Promise<void> {
  const f = { text, created_at: Date.now(), triaged_at: null, deleted: 0 };
  await db.tx([{ sql: 'INSERT OR IGNORE INTO capture (id, text, created_at, triaged_at, deleted) VALUES (?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('capture', id, f)]);
}

export async function listCaptures(): Promise<Capture[]> {
  return (await db.select<{ id: string; text: string; created_at: number }>('SELECT id, text, created_at FROM capture WHERE deleted = 0 ORDER BY created_at DESC')).map((r) => ({ id: r.id, text: r.text, createdAt: r.created_at }));
}

export async function deleteCapture(id: string): Promise<void> {
  await db.tx([{ sql: 'UPDATE capture SET deleted = 1 WHERE id = ?', bind: [id] }, outbox('capture', id, { deleted: 1 }, true)]);
}

// ---------- academy ----------

export type ExamRow = Exam & { updatedAt: number };

/** Adds the summer 2027 papers once. Deleting one later keeps it deleted. */
export async function seedExams(): Promise<void> {
  const seeded = await db.select<{ value: string }>("SELECT value FROM meta WHERE key = 'exams-seeded'");
  if (seeded.length) return;
  const now = Date.now();
  const stmts: Stmt[] = [{ sql: "INSERT OR IGNORE INTO meta (key, value) VALUES ('exams-seeded', '2027')", bind: [] }];
  for (const e of EXAMS_2027) {
    const f = { subject: e.subject, board: e.board, paper: e.paper, code: e.code, date: e.date, session: e.session, minutes: e.minutes, deleted: 0, updated_at: now };
    stmts.push({ sql: 'INSERT OR IGNORE INTO exam (id, subject, board, paper, code, date, session, minutes, deleted, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', bind: [e.id, ...Object.values(f)] }, outbox('exam', e.id, f));
  }
  await db.tx(stmts);
}

export async function listExams(): Promise<ExamRow[]> {
  const rows = await db.select<{ id: string; subject: string; board: string; paper: string; code: string; date: string; session: 'AM' | 'PM'; minutes: number; updated_at: number }>(
    'SELECT id, subject, board, paper, code, date, session, minutes, updated_at FROM exam WHERE deleted = 0 ORDER BY date, session'
  );
  return rows.map(({ updated_at, ...r }) => ({ ...r, updatedAt: updated_at }));
}

export async function saveExam(e: Exam): Promise<void> {
  const f = { subject: e.subject, board: e.board, paper: e.paper, code: e.code, date: e.date, session: e.session, minutes: e.minutes, deleted: 0, updated_at: Date.now() };
  await db.tx([
    { sql: 'INSERT INTO exam (id, subject, board, paper, code, date, session, minutes, deleted, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET subject = excluded.subject, board = excluded.board, paper = excluded.paper, code = excluded.code, date = excluded.date, session = excluded.session, minutes = excluded.minutes, deleted = 0, updated_at = excluded.updated_at', bind: [e.id, ...Object.values(f)] },
    outbox('exam', e.id, f)
  ]);
}

export async function deleteExam(id: string): Promise<void> {
  await db.tx([{ sql: 'UPDATE exam SET deleted = 1, updated_at = ? WHERE id = ?', bind: [Date.now(), id] }, outbox('exam', id, { deleted: 1 }, true)]);
}

export type Snapshot = { subject: string; fetchedAt: number; rows: string[][] };

/** Cached copy of a tracker tab. Derived from the Sheet, so it is not synced. */
export async function saveSnapshots(snaps: Snapshot[]): Promise<void> {
  await db.tx(snaps.map((s) => ({ sql: 'INSERT INTO academy_snapshot (subject, fetched_at, rows) VALUES (?, ?, ?) ON CONFLICT (subject) DO UPDATE SET fetched_at = excluded.fetched_at, rows = excluded.rows', bind: [s.subject, s.fetchedAt, JSON.stringify(s.rows)] })));
}

export async function listSnapshots(): Promise<Snapshot[]> {
  return (await db.select<{ subject: string; fetched_at: number; rows: string }>('SELECT subject, fetched_at, rows FROM academy_snapshot')).map((r) => ({ subject: r.subject, fetchedAt: r.fetched_at, rows: JSON.parse(r.rows) }));
}

export async function getMeta(key: string): Promise<string | null> {
  return (await db.select<{ value: string }>('SELECT value FROM meta WHERE key = ?', [key]))[0]?.value ?? null;
}
export async function setMeta(key: string, value: string): Promise<void> {
  await db.tx([{ sql: 'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', bind: [key, value] }]);
}

// ---------- forge ----------

export type Studio = { id: string; name: string; template: string; activityId: string | null; defVersion: number; def: StudioDef };
export type Measurement = { id: string; measureKey: string; value: number; context: string; observedOn: string; createdAt: number };

export async function listStudios(): Promise<Studio[]> {
  const rows = await db.select<{ id: string; name: string; template: string; activity_id: string | null; def_version: number; definition: string }>(
    'SELECT s.id, s.name, s.template, s.activity_id, s.def_version, d.definition FROM studio s JOIN studio_def d ON d.studio_id = s.id AND d.version = s.def_version WHERE s.deleted = 0 ORDER BY s.created_at'
  );
  return rows.map((r) => ({ id: r.id, name: r.name, template: r.template, activityId: r.activity_id, defVersion: r.def_version, def: JSON.parse(r.definition) as StudioDef }));
}

/**
 * Creates a studio, its first definition and (optionally) a new Practice activity in one
 * transaction. Pass the same id on retry: INSERT OR IGNORE makes a retried save a no-op.
 */
export async function createStudio(id: string, name: string, template: string, def: StudioDef, activity: { id: string } | { create: { name: string; colour: SubjectColour } }): Promise<void> {
  const now = Date.now();
  const stmts: Stmt[] = [];
  let activityId: string;
  if ('create' in activity) {
    activityId = derivedId('studio-activity', id);
    const [{ n }] = (await db.select<{ n: number }>('SELECT coalesce(max(sort), 0) + 1 AS n FROM activity')) as [{ n: number }];
    const f = { name: activity.create.name.trim(), kind: 'practice', colour: activity.create.colour, sort: n, archived: 0, created_at: now, updated_at: now };
    stmts.push({ sql: 'INSERT OR IGNORE INTO activity (id, name, kind, colour, sort, archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', bind: [activityId, ...Object.values(f)] }, outbox('activity', activityId, f));
  } else activityId = activity.id;
  const sf = { name: name.trim(), template, activity_id: activityId, def_version: 1, created_at: now, updated_at: now, deleted: 0 };
  const df = { studio_id: id, version: 1, definition: JSON.stringify(def), created_at: now };
  stmts.push(
    { sql: 'INSERT OR IGNORE INTO studio (id, name, template, activity_id, def_version, created_at, updated_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(sf)] },
    outbox('studio', id, sf),
    { sql: 'INSERT OR IGNORE INTO studio_def (studio_id, version, definition, created_at) VALUES (?, ?, ?, ?)', bind: Object.values(df) as Array<string | number> },
    outbox('studio_def', `${id}:1`, df)
  );
  await db.tx(stmts);
}

export async function listMeasurements(studioId: string): Promise<Measurement[]> {
  return (await db.select<{ id: string; measure_key: string; value: number; context: string; observed_on: string; created_at: number }>(
    'SELECT id, measure_key, value, context, observed_on, created_at FROM forge_measurement WHERE studio_id = ? AND deleted = 0 ORDER BY observed_on DESC, created_at DESC', [studioId]
  )).map((r) => ({ id: r.id, measureKey: r.measure_key, value: r.value, context: r.context, observedOn: r.observed_on, createdAt: r.created_at }));
}

export async function addMeasurement(id: string, studio: Studio, m: { measureKey: string; value: number; context: string; observedOn: string }): Promise<void> {
  const f = { studio_id: studio.id, def_version: studio.defVersion, measure_key: m.measureKey, value: m.value, context: m.context.trim(), observed_on: m.observedOn, created_at: Date.now(), deleted: 0 };
  await db.tx([{ sql: 'INSERT OR IGNORE INTO forge_measurement (id, studio_id, def_version, measure_key, value, context, observed_on, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('forge_measurement', id, f)]);
}

export async function listEvidence(studioId: string): Promise<Array<Evidence & { reference: string }>> {
  return (await db.select<{ id: string; skill_key: string; criterion_key: string; observed_on: string; note: string; reference: string; self_assessed: number; measurement_id: string | null; value: number | null }>(
    'SELECT id, skill_key, criterion_key, observed_on, note, reference, self_assessed, measurement_id, value FROM forge_evidence WHERE studio_id = ? AND deleted = 0 ORDER BY observed_on DESC', [studioId]
  )).map((r) => ({ id: r.id, skill: r.skill_key, criterion: r.criterion_key, observedOn: r.observed_on, note: r.note, reference: r.reference, selfAssessed: r.self_assessed === 1, measurementId: r.measurement_id, value: r.value }));
}

export async function addEvidence(id: string, studio: Studio, e: { skill: string; criterion: string; observedOn: string; note: string; reference: string; selfAssessed: boolean; value: number | null; measureKey: string | null }): Promise<void> {
  const now = Date.now();
  const stmts: Stmt[] = [];
  let measurementId: string | null = null;
  if (e.value !== null && e.measureKey) {
    measurementId = derivedId('evidence-measurement', id);
    const mf = { studio_id: studio.id, def_version: studio.defVersion, measure_key: e.measureKey, value: e.value, context: e.note.slice(0, 80), observed_on: e.observedOn, created_at: now, deleted: 0 };
    stmts.push({ sql: 'INSERT OR IGNORE INTO forge_measurement (id, studio_id, def_version, measure_key, value, context, observed_on, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', bind: [measurementId, ...Object.values(mf)] }, outbox('forge_measurement', measurementId, mf));
  }
  const f = { studio_id: studio.id, def_version: studio.defVersion, skill_key: e.skill, criterion_key: e.criterion, observed_on: e.observedOn, note: e.note.trim(), reference: e.reference.trim(), self_assessed: e.selfAssessed ? 1 : 0, measurement_id: measurementId, value: e.value, created_at: now, deleted: 0 };
  stmts.push({ sql: 'INSERT OR IGNORE INTO forge_evidence (id, studio_id, def_version, skill_key, criterion_key, observed_on, note, reference, self_assessed, measurement_id, value, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('forge_evidence', id, f));
  await db.tx(stmts);
}

/** Sessions of one activity, newest first, for a studio's practice log. */
export async function sessionsForActivity(activityId: string, limit = 10): Promise<{ sessions: Session[]; intervals: Interval[] }> {
  const ss = await db.select<SessionRow>('SELECT * FROM session WHERE activity_id = ? ORDER BY started_at DESC LIMIT ?', [activityId, limit]);
  if (!ss.length) return { sessions: [], intervals: [] };
  const ids = ss.map((s) => s.id);
  const ivs = await db.select<IntervalRow>(`SELECT * FROM interval WHERE session_id IN (${ids.map(() => '?').join(',')}) ORDER BY start_at`, ids);
  return { sessions: ss.map(toSession), intervals: ivs.map(toInterval) };
}
