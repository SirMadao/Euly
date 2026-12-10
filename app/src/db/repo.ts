// Domain reads and writes. Every fact write also appends an op to the outbox,
// so sync can be added later without migrating data.
import {
  focusLedger, Hlc, newId, totalXp, levelFor,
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
