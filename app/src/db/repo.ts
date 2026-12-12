// Domain reads and writes. Every fact write also appends an op to the outbox,
// so sync can be added later without migrating data.
import {
  type Principle, type Commitment, type CommitmentEvent, type CommitmentStatus, type RecordRef, type Reflection, ROADMAPS, type RoutinePart, type RoutinePlan, type RoutineStep, type SleepEntry, focusLedger, questLedger, eligibleSpans, type Timing, type FocusSpan, STARTER_ATTRIBUTES, attributeId, sanctuaryEvents, academyEvents, forgeEvents, athenaEvents, type Attribute, type Mapping, type Family, type SourceEvent, parseTab, reviewEvents, statusOf, londonDate, learningDayStart as dayStartOf, QUEST_RULE, keepEarned, Hlc, newId, freeName, usedImages, type CortexNote, noteRefs, type AthleteTest, type AthleteResult, type RecoveryEntry, type RecoveryKind, type TestKind, totalXp, levelFor, EXAMS_2027, derivedId,
  settledIntervals, finish, lastObserved, reviewReasons, dayImpact, addedXp, trimIntervals, trimError, correctionError,
  type ReviewReason, type Observed, skillStatuses, allocate, focusSpans, evidenceFor, type DefVersion, type Carry, demonstrationHistory, type Demonstration, type StudioDef, type Evidence, urlKey, type ItemType, type ItemStatus, type Progress, type ProgressUnit,
  type Exam, STARTER_COLLECTIONS, normText, formatTimestamp, type CockpitMode, type Quote, type QuoteCollection, type DailyPick, spaceFor, titleTaken, retarget, dailyTitle, PRACTICE_SECTION, type Section, type PageType, type PageRef, type Prepared,
  observeTopics, readingChanged, cleanQuoteText, type AcademyObservation, type TopicObs, type ReadingObs,
  type Interval, type LedgerEntry, type Op, type Session
,
  TOP, type Goal, type Milestone, type MilestoneSource, type Priority, type PriorityOrigin, type PriorityStatus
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

/** What depends on an activity: recorded sessions (history and XP) and live studios. */
/** Everything that refers to an activity: its sessions, time moved to it inside other sessions, and studios (deleted ones too). */
export async function activityUse(id: string): Promise<{ sessions: number; movedIntervals: number; studios: string[]; deletedStudios: number }> {
  const [n] = await db.select<{ n: number }>('SELECT count(*) AS n FROM session WHERE activity_id = ?', [id]);
  const [m] = await db.select<{ n: number }>('SELECT count(*) AS n FROM interval i JOIN session s ON s.id = i.session_id WHERE i.activity_id = ? AND s.activity_id <> ?', [id, id]);
  const rows = await db.select<{ name: string; deleted: number }>('SELECT name, deleted FROM studio WHERE activity_id = ?', [id]);
  return { sessions: n?.n ?? 0, movedIntervals: m?.n ?? 0, studios: rows.filter((r) => !r.deleted).map((r) => r.name), deletedStudios: rows.filter((r) => r.deleted).length };
}

/**
 * Delete an activity that nothing refers to. The guard re-checks inside the transaction, so a
 * session started in another window meanwhile keeps the activity (returns false: archive instead).
 */
export async function deleteActivity(id: string): Promise<boolean> {
  return db.tx([
    {
      sql: 'DELETE FROM activity WHERE id = ? AND NOT EXISTS (SELECT 1 FROM session WHERE activity_id = ?) AND NOT EXISTS (SELECT 1 FROM interval WHERE activity_id = ?) AND NOT EXISTS (SELECT 1 FROM studio WHERE activity_id = ?)',
      bind: [id, id, id, id]
    },
    outbox('activity', id, {}, true)
  ], true);
}

/** What deleting an archived activity would remove: its sessions and their focus time. */
export async function activityHistory(id: string): Promise<{ sessions: number; focusMs: number; studio: boolean }> {
  const [s] = await db.select<{ n: number }>('SELECT COUNT(*) AS n FROM session WHERE activity_id = ?', [id]);
  const [f] = await db.select<{ ms: number | null }>("SELECT SUM(end_at - start_at) AS ms FROM interval WHERE phase = 'focus' AND end_at IS NOT NULL AND (activity_id = ? OR session_id IN (SELECT id FROM session WHERE activity_id = ?))", [id, id]);
  const [st] = await db.select<{ n: number }>('SELECT COUNT(*) AS n FROM studio WHERE activity_id = ?', [id]);
  return { sessions: s?.n ?? 0, focusMs: f?.ms ?? 0, studio: (st?.n ?? 0) > 0 };
}

/**
 * Permanently delete an ARCHIVED activity with its whole history (Dan, 2026-12-12): sessions,
 * intervals, pending reviews and Chronos links go; planned Chronos blocks keep their title but lose
 * the activity. XP is derived, so it is recomputed afterwards. Refused while a Forge studio uses it
 * or a session for it is still open. One transaction: all or nothing.
 */
export async function purgeActivity(id: string): Promise<boolean> {
  const sess = 'SELECT id FROM session WHERE activity_id = ?';
  const [open] = await db.select<{ n: number }>('SELECT COUNT(*) AS n FROM session WHERE activity_id = ? AND ended_at IS NULL', [id]);
  if (open?.n) return false;
  const ok = await db.tx([
    { sql: `DELETE FROM chronos_link WHERE session_id IN (${sess})`, bind: [id] },
    { sql: `DELETE FROM session_review WHERE session_id IN (${sess})`, bind: [id] },
    { sql: `DELETE FROM interval WHERE activity_id = ? OR session_id IN (${sess})`, bind: [id, id] },
    { sql: 'DELETE FROM session WHERE activity_id = ?', bind: [id] },
    { sql: 'UPDATE chronos_block SET activity_id = NULL WHERE activity_id = ?', bind: [id] },
    // Last, so foreign keys hold; `must` rolls the whole transaction back if it is refused.
    { sql: `DELETE FROM activity WHERE id = ? AND archived = 1 AND NOT EXISTS (SELECT 1 FROM studio WHERE activity_id = ?)`, bind: [id, id], must: true },
    outbox('activity', id, {}, true)
  ]);
  if (ok) await recomputeXp();
  return ok;
}

/** Archive hides an activity from Sanctuary and pickers; its sessions, totals and XP stay. */
export async function setActivityArchived(id: string, archived: boolean): Promise<void> {
  const now = Date.now();
  await db.tx([{ sql: 'UPDATE activity SET archived = ?, updated_at = ? WHERE id = ?', bind: [archived ? 1 : 0, now, id] }, outbox('activity', id, { archived: archived ? 1 : 0, updated_at: now })]);
}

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

let rebuild: Promise<void> = Promise.resolve();
/**
 * Rebuilds the derived XP ledger. Only settled time counts (see settledIntervals), time
 * while gamification was off is removed, and the result is published only if no fact or
 * setting changed since it was read, so an older rebuild can never overwrite a newer one.
 */
export function recomputeXp(): Promise<void> {
  rebuild = rebuild.then(recomputeOnce, recomputeOnce);
  return rebuild;
}
/** Settled focus time of every session except `exclude`, clipped for gamification off periods, read at one revision. */
async function settledState(now: number, exclude: string | null = null) {
  const [{ rev, game }] = (await db.select<{ rev: number; game: string }>("SELECT (SELECT coalesce(max(rowid), 0) FROM outbox) AS rev, coalesce((SELECT value FROM meta WHERE key = 'game.off'), '') AS game")) as [{ rev: number; game: string }];
  const sessions = (await db.select<SessionRow>('SELECT * FROM session')).map(toSession);
  const pending = new Set((await db.select<{ session_id: string }>('SELECT session_id FROM session_review WHERE decision IS NULL')).map((r) => r.session_id));
  const focus = (await db.select<IntervalRow>("SELECT * FROM interval WHERE phase = 'focus'")).map(toInterval);
  const off = game ? (JSON.parse(game) as OffPeriod[]) : [];
  // Off periods are removed after allocation, inside the ledger (module review: off/on ownership).
  const settled = settledIntervals(sessions, focus, now, pending);
  return { rev, game, off, pending, sessions, focus, baseline: exclude ? settled.filter((i) => i.sessionId !== exclude) : settled };
}

/**
 * Quest rewards from the same eligible facts as focus XP. Academy topic quests count review
 * events (academy_review): reviews Euly saw happen, at the moment it saw them. Evidence in a
 * deleted studio still counts: XP earned stays (Dan, 2026-12-11).
 */
async function questAwards(now: number, settled: Interval[], off: OffPeriod[], sessions: Session[], kept: LedgerEntry[]): Promise<LedgerEntry[]> {
  const spans = eligibleSpans(settled, off, now);
  const evidence = await evidenceTimes();
  const reviews = await reviewFacts();
  const starts = [...spans.map((p) => p.start), ...evidence, ...reviews.map((r) => r.at)];
  const fresh = starts.length ? questLedger({ sessions, spans, evidence, reviews, off, now }, Math.min(...starts)) : [];
  return keepEarned(kept, fresh);
}

/**
 * Quest awards already in the ledger are preserved once, before the first rebuild under the
 * current quest rules (review of PRs 29-34: an upgrade must not erase earned quest XP). The copy
 * lives in meta 'quest.kept', which backups carry. Bump QUEST_SNAPSHOT whenever a quest rule
 * changes, so every award earned under the previous rule is kept as it was.
 */
const QUEST_SNAPSHOT = 'quest-rules-2026-12-12';
async function keptQuests(): Promise<{ kept: LedgerEntry[]; snapshot: boolean; prev: string }> {
  const kept = JSON.parse((await getMeta('quest.kept')) ?? '[]') as LedgerEntry[];
  const prev = (await getMeta('quest.snapshot')) ?? '';
  if (prev === QUEST_SNAPSHOT) return { kept, snapshot: false, prev };
  const rows = (await db.select<{ id: string; rule_id: string; rule_version: number; source_id: string; period: string; units: number }>('SELECT * FROM xp_ledger WHERE rule_id = ?', [QUEST_RULE.id]))
    .map((r) => ({ id: r.id, ruleId: r.rule_id, ruleVersion: r.rule_version, sourceId: r.source_id, period: r.period, units: r.units }));
  return { kept: keepEarned(kept, rows), snapshot: true, prev };
}

async function recomputeOnce(): Promise<void> {
  const now = Date.now();
  const { rev, game, baseline, off, sessions } = await settledState(now);
  const { kept, snapshot, prev } = await keptQuests();
  const ledger = [...focusLedger(baseline, now, off), ...(await questAwards(now, baseline, off, sessions, kept))];
  const meta = (key: string, value: string) => ({ sql: 'INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', bind: [key, value] });
  await db.tx([
    {
      sql: "INSERT INTO meta (key, value) SELECT 'xp.rev', ? WHERE (SELECT coalesce(max(rowid), 0) FROM outbox) = ? AND coalesce((SELECT value FROM meta WHERE key = 'game.off'), '') = ? AND coalesce((SELECT value FROM meta WHERE key = 'quest.snapshot'), '') = ? ON CONFLICT (key) DO UPDATE SET value = excluded.value",
      bind: [`${rev}:${now}`, rev, game, prev]
    },
    // The snapshot is written in the same transaction as the rebuild: both happen or neither.
    ...(snapshot ? [meta('quest.kept', JSON.stringify(kept)), meta('quest.snapshot', QUEST_SNAPSHOT)] : []),
    { sql: 'DELETE FROM xp_ledger' },
    ...ledger.map((e) => ({
      sql: 'INSERT OR REPLACE INTO xp_ledger (id, rule_id, rule_version, source_id, period, units) VALUES (?, ?, ?, ?, ?, ?)',
      bind: [e.id, e.ruleId, e.ruleVersion, e.sourceId, e.period, e.units]
    }))
  ], true);
}

// ---------- session review ----------

export type Review = {
  session: Session; intervals: Interval[]; reasons: ReviewReason[]; observed: Observed;
  decision: 'kept' | 'trimmed' | 'corrected' | null; decidedAt: number | null;
};
type ReviewRow = { session_id: string; reasons: string; observed: string; decision: Review['decision']; decided_at: number | null };

/**
 * Finish a session. A stopwatch that ran over three hours or across 04:00, or any session
 * whose finish is earlier than what it already recorded (the PC clock went back), is saved
 * with its original observations and waits for review before it earns XP.
 */
export async function finishSession(session: Session, intervals: Interval[], now: number): Promise<{ review: boolean }> {
  const last = lastObserved(session, intervals);
  const clockBad = now < last;
  const reasons: ReviewReason[] = clockBad ? ['clock'] : reviewReasons(session, now);
  // With a contradictory clock the open interval is closed at its own start as a placeholder:
  // the review shows "Duration unknown" and Keep stays disabled, so it never becomes credit.
  const ops = finish(session, intervals, clockBad ? last : now);
  const stmts = ops.flatMap(opStmts);
  if (reasons.length) {
    const observed: Observed = { finishAt: now, intervals, startedAt: session.startedAt, endedAt: null };
    const f = { reasons: JSON.stringify(reasons), observed: JSON.stringify(observed), decision: null, decided_at: null, created_at: now };
    stmts.push({ sql: 'INSERT OR IGNORE INTO session_review (session_id, reasons, observed, decision, decided_at, created_at) VALUES (?, ?, ?, ?, ?, ?)', bind: [session.id, ...Object.values(f)] }, outbox('session_review', session.id, f));
  }
  const applied = await db.tx(stmts, true);
  if (applied) await recomputeXp();
  return { review: applied && reasons.length > 0 };
}

export async function getReview(sessionId: string): Promise<Review | null> {
  const r = (await db.select<ReviewRow>('SELECT * FROM session_review WHERE session_id = ?', [sessionId]))[0];
  if (!r) return null;
  const s = (await db.select<SessionRow>('SELECT * FROM session WHERE id = ?', [sessionId]))[0];
  if (!s) return null;
  const ivs = (await db.select<IntervalRow>('SELECT * FROM interval WHERE session_id = ? ORDER BY start_at', [sessionId])).map(toInterval);
  return { session: toSession(s), intervals: ivs, reasons: JSON.parse(r.reasons) as ReviewReason[], observed: JSON.parse(r.observed) as Observed, decision: r.decision, decidedAt: r.decided_at };
}

export async function pendingReviews(): Promise<Array<{ sessionId: string; activityId: string; startedAt: number }>> {
  return (await db.select<{ id: string; activity_id: string; started_at: number }>('SELECT s.id, s.activity_id, s.started_at FROM session_review r JOIN session s ON s.id = r.session_id WHERE r.decision IS NULL ORDER BY s.started_at')).map((r) => ({ sessionId: r.id, activityId: r.activity_id, startedAt: r.started_at }));
}

/** Day-by-day impact of a candidate version of one session, against the settled ledger at one revision. */
export async function previewSession(sessionId: string, candidate: Interval[], from: number, to: number) {
  const now = Date.now();
  const st = await settledState(now, sessionId);
  const mine = candidate.filter((i) => i.phase === 'focus');
  return { rev: st.rev, game: !st.off.length || st.off[st.off.length - 1]!.to !== null, days: dayImpact(sessionId, st.baseline, mine, from, to, now, st.off) };
}

/** Provisional XP if the open session were finished now (Cockpit). Settled totals are unchanged. */
export async function provisionalXp(session: Session, intervals: Interval[]): Promise<{ xp: number; capped: boolean } | null> {
  const now = Date.now();
  const st = await settledState(now, session.id);
  if (st.off.length && st.off[st.off.length - 1]!.to === null) return null;
  const mine = intervals.filter((i) => i.phase === 'focus').map((i) => ({ ...i, endAt: i.endAt ?? (i.deadlineAt !== null ? Math.min(now, i.deadlineAt) : now) }));
  const days = dayImpact(session.id, st.baseline, mine, session.startedAt, now, now, st.off);
  const xp = addedXp(days);
  return { xp, capped: xp === 0 && days.some((d) => d.sessionMs >= 60000) };
}

const decide = (sessionId: string, decision: NonNullable<Review['decision']>, rev: number): Stmt[] => {
  const at = Date.now();
  return [
    { sql: 'UPDATE session_review SET decision = ?, decided_at = ? WHERE session_id = ? AND decision IS NULL AND (SELECT coalesce(max(rowid), 0) FROM outbox) = ?', bind: [decision, at, sessionId, rev] },
    outbox('session_review', sessionId, { decision, decided_at: at })
  ];
};
/** Outcome of a decision: 'changed' means facts moved since the preview; check it again. */
export type DecideResult = 'saved' | 'changed' | 'already';
async function publish(sessionId: string, stmts: Stmt[]): Promise<DecideResult> {
  const ok = await db.tx(stmts, true);
  if (ok) {
    await recomputeXp();
    return 'saved';
  }
  const r = await getReview(sessionId);
  return r?.decision ? 'already' : 'changed';
}

export const keepSession = (sessionId: string, rev: number) => publish(sessionId, decide(sessionId, 'kept', rev));

export async function trimSession(r: Review, from: number, to: number, rev: number): Promise<DecideResult> {
  const err = trimError(r.session, from, to);
  if (err) throw new Error(err);
  const { kept, removed } = trimIntervals(r.intervals, from, to);
  const stmts: Stmt[] = decide(r.session.id, 'trimmed', rev);
  for (const i of kept) stmts.push({ sql: 'UPDATE interval SET start_at = ?, end_at = ?, deadline_at = ? WHERE id = ?', bind: [i.startAt, i.endAt, i.deadlineAt, i.id] }, outbox('interval', i.id, { start_at: i.startAt, end_at: i.endAt, deadline_at: i.deadlineAt }));
  for (const id of removed) stmts.push({ sql: 'DELETE FROM interval WHERE id = ?', bind: [id] }, outbox('interval', id, {}, true));
  stmts.push({ sql: 'UPDATE session SET started_at = ?, ended_at = ? WHERE id = ?', bind: [from, to, r.session.id] }, outbox('session', r.session.id, { started_at: from, ended_at: to }));
  return publish(r.session.id, stmts);
}

export async function correctSession(r: Review, intervalId: string, start: number, end: number, rev: number): Promise<DecideResult> {
  const err = correctionError(r.intervals, intervalId, start, end, Date.now());
  if (err) throw new Error(err);
  const ivs = r.intervals.map((i) => (i.id === intervalId ? { ...i, startAt: start, endAt: end } : i));
  const from = Math.min(...ivs.map((i) => i.startAt)), to = Math.max(...ivs.map((i) => i.endAt ?? i.startAt));
  const stmts: Stmt[] = decide(r.session.id, 'corrected', rev);
  stmts.push(
    { sql: 'UPDATE interval SET start_at = ?, end_at = ? WHERE id = ?', bind: [start, end, intervalId] }, outbox('interval', intervalId, { start_at: start, end_at: end }),
    { sql: 'UPDATE session SET started_at = ?, ended_at = ? WHERE id = ?', bind: [from, to, r.session.id] }, outbox('session', r.session.id, { started_at: from, ended_at: to })
  );
  return publish(r.session.id, stmts);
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

/**
 * Cached copy of a tracker tab. Derived from the Sheet, so it is not synced. Each subject's head
 * only moves forwards (review of PRs 29-34): a reply older than the saved copy is dropped, and
 * the events are derived against the head that was read, which must still be the head when they
 * are written, or the save is retried against the newer one.
 */
export async function saveSnapshots(snaps: Snapshot[], attempt = 0): Promise<void> {
  const before = new Map((await listSnapshots()).map((s) => [s.subject, s]));
  const fresh = snaps.filter((s) => { const prev = before.get(s.subject); return !prev || prev.fetchedAt < s.fetchedAt; });
  if (!fresh.length) return;
  const today = londonDate(Date.now());
  const stmts: Stmt[] = fresh.flatMap((s) => {
    const prev = before.get(s.subject);
    const events = reviewEvents(s.subject, prev ? parseTab(prev.subject, prev.rows).topics : null, parseTab(s.subject, s.rows).topics, s.fetchedAt, today);
    const head: Stmt = prev
      ? { sql: 'UPDATE academy_snapshot SET fetched_at = ?, rows = ? WHERE subject = ? AND fetched_at = ?', bind: [s.fetchedAt, JSON.stringify(s.rows), s.subject, prev.fetchedAt], must: true }
      : { sql: 'INSERT OR IGNORE INTO academy_snapshot (subject, fetched_at, rows) VALUES (?, ?, ?)', bind: [s.subject, s.fetchedAt, JSON.stringify(s.rows)], must: true };
    return [head, ...events.flatMap((e) => {
      const f = { topic_id: e.topicId, subject: e.subject, reviewed_on: e.reviewedOn, at: e.at };
      return [{ sql: 'INSERT OR IGNORE INTO academy_review (id, topic_id, subject, reviewed_on, at) VALUES (?, ?, ?, ?, ?)', bind: [e.id, ...Object.values(f)] }, outbox('academy_review', e.id, f)];
    }), historyStmt(s)];
  });
  if (!(await db.tx(stmts))) {
    // Another window moved a head in between: try again against the newer copy (stale replies drop out).
    if (attempt < 2) return saveSnapshots(snaps, attempt + 1);
    throw new Error('The tracker copy changed in another window while saving. Refresh to try again.');
  }
  await recomputeXp(); // the weekly Academy quest reads the review events
}

/** The day's dated observation of a subject (the last sync of a calendar day wins). */
function historyStmt(s: Snapshot): Stmt {
  const on = londonDate(s.fetchedAt);
  const topics = observeTopics(parseTab(s.subject, s.rows).topics, on);
  return { sql: 'INSERT INTO academy_history (subject, observed_on, fetched_at, topics) VALUES (?, ?, ?, ?) ON CONFLICT (subject, observed_on) DO UPDATE SET fetched_at = excluded.fetched_at, topics = excluded.topics WHERE excluded.fetched_at >= academy_history.fetched_at', bind: [s.subject, on, s.fetchedAt, JSON.stringify(topics)] };
}

/** Dated Academy observations. The latest snapshot already on this PC counts as one, on the day it was fetched. */
export async function academyHistory(): Promise<AcademyObservation[]> {
  const missing = await db.select<{ subject: string; fetched_at: number; rows: string }>(
    'SELECT s.subject, s.fetched_at, s.rows FROM academy_snapshot s WHERE NOT EXISTS (SELECT 1 FROM academy_history h WHERE h.subject = s.subject AND h.fetched_at >= s.fetched_at)'
  );
  if (missing.length) await db.tx(missing.map((r) => historyStmt({ subject: r.subject, fetchedAt: r.fetched_at, rows: JSON.parse(r.rows) })));
  return (await db.select<{ subject: string; observed_on: string; fetched_at: number; topics: string }>('SELECT * FROM academy_history ORDER BY observed_on'))
    .map((r) => ({ subject: r.subject, observedOn: r.observed_on, fetchedAt: r.fetched_at, topics: JSON.parse(r.topics) as TopicObs[] }));
}

/** When each live evidence record was recorded, in every studio including deleted ones. */
export async function evidenceTimes(): Promise<number[]> {
  return (await db.select<{ created_at: number }>('SELECT created_at FROM forge_evidence WHERE deleted = 0')).map((r) => r.created_at);
}

/** Academy reviews Euly saw happen (topic and instant), for quests. */
export async function reviewFacts(): Promise<Array<{ id: string; at: number; reviewedOn: string }>> {
  return (await db.select<{ topic_id: string; at: number; reviewed_on: string }>('SELECT topic_id, at, reviewed_on FROM academy_review')).map((r) => ({ id: r.topic_id, at: r.at, reviewedOn: r.reviewed_on }));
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
/** `unit` and `name` are as defined in the studio version the measurement was recorded under. */
export type Measurement = { id: string; measureKey: string; value: number; context: string; observedOn: string; createdAt: number; defVersion?: number; unit?: string; name?: string };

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
export async function createStudio(id: string, name: string, template: string, def: StudioDef, activity: { id: string } | { create: { name: string; colour: SubjectColour } }, seedPages = true): Promise<void> {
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
  // Chess and piano are one studio each (Dan, 2026-12-11): checked inside the transaction, so two
  // wizards open at once can't both create one (review of PRs 29-34).
  const single = ROADMAPS.find((r) => r.id === template || r.name.toLowerCase() === name.trim().toLowerCase());
  stmts.push({
    sql: `INSERT INTO studio (id, name, template, activity_id, def_version, created_at, updated_at, deleted) SELECT ?, ?, ?, ?, ?, ?, ?, ?
          WHERE NOT EXISTS (SELECT 1 FROM studio WHERE id = ?)${single ? ' AND NOT EXISTS (SELECT 1 FROM studio WHERE deleted = 0 AND (template = ? OR lower(trim(name)) = ?))' : ''}`,
    bind: [id, ...Object.values(sf), id, ...(single ? [single.id, single.name.toLowerCase()] : [])], must: true
  });
  stmts.push(
    outbox('studio', id, sf),
    { sql: 'INSERT OR IGNORE INTO studio_def (studio_id, version, definition, created_at) VALUES (?, ?, ?, ?)', bind: Object.values(df) as Array<string | number> },
    outbox('studio_def', `${id}:1`, df),
    ...(seedPages ? starterStmts(id, template, []) : sectionStmts(id, spaceFor(template).sections))
  );
  if (!(await db.tx(stmts))) throw new Error(single ? `there is already a ${single.name} studio (perhaps created in another window). Open it and use Review and apply` : 'this studio already exists');
}

/**
 * Delete a studio: it leaves Forge with its pages, sections and evidence, and Athena links to it
 * are retired. Its practice activity and recorded sessions stay (archive the activity separately).
 */
export async function deleteStudio(id: string): Promise<boolean> {
  const now = Date.now();
  const links = await db.select<{ id: string }>("SELECT id FROM athena_link WHERE target_type = 'studio' AND target_id = ? AND deleted = 0", [id]);
  return db.tx([
    { sql: 'UPDATE studio SET deleted = 1, updated_at = ? WHERE id = ? AND deleted = 0', bind: [now, id] }, outbox('studio', id, { deleted: 1, updated_at: now }, true),
    ...links.flatMap((l) => [{ sql: 'UPDATE athena_link SET deleted = 1 WHERE id = ?', bind: [l.id] }, outbox('athena_link', l.id, { deleted: 1 }, true)])
  ], true);
}

export async function listMeasurements(studioId: string): Promise<Measurement[]> {
  const defs = new Map((await db.select<{ version: number; definition: string }>('SELECT version, definition FROM studio_def WHERE studio_id = ?', [studioId])).map((d) => [d.version, JSON.parse(d.definition) as StudioDef]));
  return (await db.select<{ id: string; measure_key: string; value: number; context: string; observed_on: string; created_at: number; def_version: number }>(
    'SELECT id, measure_key, value, context, observed_on, created_at, def_version FROM forge_measurement WHERE studio_id = ? AND deleted = 0 ORDER BY observed_on DESC, created_at DESC', [studioId]
  )).map((r) => {
    const m = defs.get(r.def_version)?.measures.find((x) => x.key === r.measure_key);
    return { id: r.id, measureKey: r.measure_key, value: r.value, context: r.context, observedOn: r.observed_on, createdAt: r.created_at, defVersion: r.def_version, unit: m?.unit, name: m?.name };
  });
}

export async function addMeasurement(id: string, studio: Studio, m: { measureKey: string; value: number; context: string; observedOn: string }): Promise<void> {
  const f = { studio_id: studio.id, def_version: studio.defVersion, measure_key: m.measureKey, value: m.value, context: m.context.trim(), observed_on: m.observedOn, created_at: Date.now(), deleted: 0 };
  await db.tx([{ sql: 'INSERT OR IGNORE INTO forge_measurement (id, studio_id, def_version, measure_key, value, context, observed_on, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('forge_measurement', id, f)]);
}

export type EvidenceRow = Evidence & { reference: string; createdAt: number; defVersion: number };
/** Every evidence record of a studio, from every definition version. Use evidenceFor() to see what counts now. */
export async function listEvidence(studioId: string): Promise<EvidenceRow[]> {
  return (await db.select<{ id: string; skill_key: string; criterion_key: string; observed_on: string; note: string; reference: string; self_assessed: number; measurement_id: string | null; value: number | null; created_at: number; def_version: number; quality_ok: number | null }>(
    'SELECT id, skill_key, criterion_key, observed_on, note, reference, self_assessed, measurement_id, value, created_at, def_version, quality_ok FROM forge_evidence WHERE studio_id = ? AND deleted = 0 ORDER BY observed_on DESC, created_at DESC', [studioId]
  )).map((r) => ({ id: r.id, skill: r.skill_key, criterion: r.criterion_key, observedOn: r.observed_on, note: r.note, reference: r.reference, selfAssessed: r.self_assessed === 1, measurementId: r.measurement_id, value: r.value, createdAt: r.created_at, defVersion: r.def_version, qualityOk: r.quality_ok === null ? null : r.quality_ok === 1 }));
}

export async function listDefs(studioId: string): Promise<DefVersion[]> {
  return (await db.select<{ version: number; definition: string; created_at: number }>('SELECT version, definition, created_at FROM studio_def WHERE studio_id = ? ORDER BY version', [studioId]))
    .map((r) => ({ version: r.version, def: JSON.parse(r.definition) as StudioDef, createdAt: r.created_at }));
}
export async function listCarries(studioId: string): Promise<Carry[]> {
  return (await db.select<{ version: number; skill_key: string; criterion_key: string; evidence_id: string }>('SELECT version, skill_key, criterion_key, evidence_id FROM forge_carry WHERE studio_id = ? AND deleted = 0', [studioId]))
    .map((r) => ({ version: r.version, skill: r.skill_key, criterion: r.criterion_key, evidenceId: r.evidence_id }));
}

/** Skill keys with any evidence and `m:<key>` for measures with any recording, in any version. */
export async function usedInStudio(studioId: string): Promise<Set<string>> {
  const rows = await db.select<{ k: string }>(
    "SELECT skill_key AS k FROM forge_evidence WHERE studio_id = ? AND deleted = 0 UNION SELECT 'm:' || measure_key FROM forge_measurement WHERE studio_id = ? AND deleted = 0", [studioId, studioId]);
  return new Set(rows.map((r) => r.k));
}

/** Evidence that counts for the studio's current version, plus the full history for reading. */
export async function studioEvidence(studio: Studio): Promise<{ all: EvidenceRow[]; current: EvidenceRow[]; versions: DefVersion[]; carries: Carry[]; rev: string }> {
  const [all, versions, carries, rev] = await Promise.all([listEvidence(studio.id), listDefs(studio.id), listCarries(studio.id), evidenceRev(studio.id)]);
  return { all, versions, carries, rev, current: evidenceFor(versions, studio.defVersion, all, carries) as EvidenceRow[] };
}

/** A fingerprint of a studio's evidence: changes when evidence is added, deleted or re-judged. */
const EVIDENCE_REV_SQL = "(SELECT count(*) || ':' || coalesce(sum(deleted), 0) || ':' || coalesce(max(created_at), 0) || ':' || coalesce(sum(coalesce(quality_ok, 2)), 0) FROM forge_evidence WHERE studio_id = ?)";
async function evidenceRev(studioId: string): Promise<string> {
  return (await db.select<{ r: string }>(`SELECT ${EVIDENCE_REV_SQL} AS r`, [studioId]))[0]!.r;
}

export type PublishResult = { ok: true; version: number } | { ok: false; reason: string };
/**
 * Publish a new definition version with its explicit carry decisions, in one transaction.
 * Guarded on the base version: if another window published meanwhile, nothing is written.
 */
export async function publishVersion(studio: Studio, base: number, def: StudioDef, carries: Array<Omit<Carry, 'version'>>, evidenceSeen: string): Promise<PublishResult> {
  const version = base + 1;
  const now = Date.now();
  const df = { studio_id: studio.id, version, definition: JSON.stringify(def), created_at: now };
  const stmts: Stmt[] = [
    // Also guarded on the evidence the impact review was built from (review 2026-12).
    { sql: `UPDATE studio SET def_version = ?, updated_at = ? WHERE id = ? AND def_version = ? AND deleted = 0 AND ${EVIDENCE_REV_SQL} = ?`, bind: [version, now, studio.id, base, studio.id, evidenceSeen] },
    outbox('studio', studio.id, { def_version: version, updated_at: now }),
    { sql: 'INSERT INTO studio_def (studio_id, version, definition, created_at) VALUES (?, ?, ?, ?)', bind: Object.values(df) as Array<string | number> },
    outbox('studio_def', `${studio.id}:${version}`, df)
  ];
  for (const c of carries) {
    const id = derivedId('forge-carry', studio.id, version, c.skill, c.criterion, c.evidenceId);
    const f = { studio_id: studio.id, version, skill_key: c.skill, criterion_key: c.criterion, evidence_id: c.evidenceId, created_at: now, deleted: 0 };
    stmts.push({ sql: 'INSERT OR IGNORE INTO forge_carry (id, studio_id, version, skill_key, criterion_key, evidence_id, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('forge_carry', id, f));
  }
  const ok = await db.tx(stmts, true);
  if (ok) return { ok: true, version };
  if ((await evidenceRev(studio.id)) !== evidenceSeen) return { ok: false, reason: 'Evidence was added or changed while you were reviewing, so the impact shown is out of date. Nothing was published; review the changes again.' };
  return { ok: false, reason: 'Another window published a newer version. Your draft is kept; review the changes again.' };
}

/** Copy a version's structure into a new studio with its own Practice activity and no evidence or history. */
export async function duplicateStudio(source: Studio, def: StudioDef, name: string, colour: SubjectColour): Promise<string> {
  const id = newId();
  await createStudio(id, name, source.template, structuredClone(def), { create: { name, colour } }, false);
  return id;
}

export async function addEvidence(id: string, studio: Pick<Studio, 'id' | 'defVersion'>, e: { skill: string; criterion: string; observedOn: string; note: string; reference: string; selfAssessed: boolean; value: number | null; measureKey: string | null; qualityOk?: boolean | null }): Promise<void> {
  const now = Date.now();
  // The studio must still be live and on the version the form was opened for (review of PRs
  // 29-34): a form left open while the studio was deleted or redefined saves nothing.
  const stmts: Stmt[] = [{ sql: 'UPDATE studio SET id = id WHERE id = ? AND deleted = 0 AND def_version = ?', bind: [studio.id, studio.defVersion], must: true }];
  let measurementId: string | null = null;
  if (e.value !== null && e.measureKey) {
    measurementId = derivedId('evidence-measurement', id);
    const mf = { studio_id: studio.id, def_version: studio.defVersion, measure_key: e.measureKey, value: e.value, context: e.note.slice(0, 80), observed_on: e.observedOn, created_at: now, deleted: 0 };
    stmts.push({ sql: 'INSERT OR IGNORE INTO forge_measurement (id, studio_id, def_version, measure_key, value, context, observed_on, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', bind: [measurementId, ...Object.values(mf)] }, outbox('forge_measurement', measurementId, mf));
  }
  const f = { studio_id: studio.id, def_version: studio.defVersion, skill_key: e.skill, criterion_key: e.criterion, observed_on: e.observedOn, note: e.note.trim(), reference: e.reference.trim(), self_assessed: e.selfAssessed ? 1 : 0, measurement_id: measurementId, value: e.value, created_at: now, deleted: 0, quality_ok: e.qualityOk === undefined || e.qualityOk === null ? null : e.qualityOk ? 1 : 0 };
  stmts.push({ sql: 'INSERT OR IGNORE INTO forge_evidence (id, studio_id, def_version, skill_key, criterion_key, observed_on, note, reference, self_assessed, measurement_id, value, created_at, deleted, quality_ok) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('forge_evidence', id, f));
  if (!(await db.tx(stmts))) throw new Error('this studio was deleted or its definition changed in another window, so the evidence was not saved');
  await recomputeXp(); // the daily evidence quest
}

/**
 * A studio's practice log (module review): credited time per session for this activity, after
 * allocating every overlapping interval once and including minutes moved here from other
 * sessions, newest first.
 */
export async function practiceLog(activityId: string, limit = 10): Promise<Array<{ sessionId: string; at: number; creditedMs: number; breakMs: number; running: boolean }>> {
  const mine = (await db.select<IntervalRow>('SELECT * FROM interval WHERE activity_id = ? ORDER BY start_at DESC LIMIT 400', [activityId])).map(toInterval);
  if (!mine.length) return [];
  const now = Date.now();
  const from = Math.min(...mine.map((i) => i.startAt)), to = Math.max(...mine.map((i) => i.endAt ?? now));
  const { sessions, intervals } = await sessionsBetween(from, to + 1);
  const spans = allocate(focusSpans(intervals.filter((i) => i.phase === 'focus'), from, to + 1, now)).filter((p) => p.activityId === activityId);
  const out = new Map<string, { sessionId: string; at: number; creditedMs: number; breakMs: number; running: boolean }>();
  for (const p of spans) {
    const s = sessions.find((x) => x.id === p.sessionId);
    const row = out.get(p.sessionId) ?? { sessionId: p.sessionId, at: p.start, creditedMs: 0, breakMs: 0, running: s?.endedAt === null };
    row.creditedMs += p.end - p.start;
    row.at = Math.min(row.at, p.start);
    out.set(p.sessionId, row);
  }
  for (const i of mine) if (i.phase === 'break' && out.has(i.sessionId)) out.get(i.sessionId)!.breakMs += (i.endAt ?? now) - i.startAt;
  return [...out.values()].sort((a, b) => b.at - a.at).slice(0, limit);
}

/** Sessions of one activity, newest first. */
export async function sessionsForActivity(activityId: string, limit = 10): Promise<{ sessions: Session[]; intervals: Interval[] }> {
  const ss = await db.select<SessionRow>('SELECT * FROM session WHERE activity_id = ? ORDER BY started_at DESC LIMIT ?', [activityId, limit]);
  if (!ss.length) return { sessions: [], intervals: [] };
  const ids = ss.map((s) => s.id);
  const ivs = await db.select<IntervalRow>(`SELECT * FROM interval WHERE session_id IN (${ids.map(() => '?').join(',')}) ORDER BY start_at`, ids);
  return { sessions: ss.map(toSession), intervals: ivs.map(toInterval) };
}

// ---------- forge pages (studio v2) ----------

export type StudioSection = Section & { id: string; position: number };
export type Page = {
  id: string; studioId: string; section: string; type: PageType; title: string; aliases: string[]; tags: string[]; body: string;
  day: string | null; template: boolean; sourcePath: string | null; sourceHash: string | null; importBatch: string | null; createdAt: number; updatedAt: number;
};
type PageRow = { id: string; studio_id: string; section_key: string; type: PageType; title: string; aliases: string; tags: string; body: string; day: string | null; template: number; source_path: string | null; source_hash: string | null; import_batch: string | null; created_at: number; updated_at: number };
const toPage = (r: PageRow): Page => ({
  id: r.id, studioId: r.studio_id, section: r.section_key, type: r.type, title: r.title, aliases: JSON.parse(r.aliases) as string[], tags: JSON.parse(r.tags) as string[], body: r.body,
  day: r.day, template: r.template === 1, sourcePath: r.source_path, sourceHash: r.source_hash, importBatch: r.import_batch, createdAt: r.created_at, updatedAt: r.updated_at
});
const PAGE_COLS = ['studio_id', 'section_key', 'type', 'title', 'aliases', 'tags', 'body', 'day', 'template', 'source_path', 'source_hash', 'import_batch', 'created_at', 'updated_at', 'retired'] as const;
function insertPage(id: string, f: Record<(typeof PAGE_COLS)[number], string | number | null>, ignore = false): Stmt[] {
  return [
    { sql: `INSERT ${ignore ? 'OR IGNORE ' : ''}INTO forge_page (id, ${PAGE_COLS.join(', ')}) VALUES (?, ${PAGE_COLS.map(() => '?').join(', ')})`, bind: [id, ...PAGE_COLS.map((k) => f[k])] },
    outbox('forge_page', id, f)
  ];
}
const pageFields = (studioId: string, p: { section: string; type: PageType; title: string; aliases?: string[]; tags?: string[]; body: string; day?: string | null; template?: boolean; sourcePath?: string | null; sourceHash?: string | null; importBatch?: string | null }, now: number) => ({
  studio_id: studioId, section_key: p.section, type: p.type, title: p.title.trim(), aliases: JSON.stringify(p.aliases ?? []), tags: JSON.stringify(p.tags ?? []), body: p.body,
  day: p.day ?? null, template: p.template ? 1 : 0, source_path: p.sourcePath ?? null, source_hash: p.sourceHash ?? null, import_batch: p.importBatch ?? null, created_at: now, updated_at: now, retired: 0
});

function sectionStmts(studioId: string, sections: Section[], from = 0): Stmt[] {
  const now = Date.now();
  return sections.flatMap((x, i) => {
    const id = derivedId('forge-section', studioId, x.key);
    const f = { studio_id: studioId, key: x.key, name: x.name, page_type: x.type, position: from + i + 1, created_at: now, deleted: 0 };
    return [{ sql: 'INSERT OR IGNORE INTO forge_section (id, studio_id, key, name, page_type, position, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('forge_section', id, f)];
  });
}
/** Starter sections and pages for a template; pages whose title is already used are left out. */
function starterStmts(studioId: string, template: string, taken: PageRef[]): Stmt[] {
  const space = spaceFor(template);
  const now = Date.now();
  return [
    ...sectionStmts(studioId, space.sections),
    ...space.pages.filter((p) => !titleTaken(p.title, taken)).flatMap((p) => insertPage(derivedId('forge-starter', studioId, p.title), pageFields(studioId, { ...p, template: true }, now), true))
  ];
}

export async function listSections(studio: Studio): Promise<StudioSection[]> {
  let rows = await db.select<{ id: string; key: string; name: string; page_type: PageType; position: number }>('SELECT id, key, name, page_type, position FROM forge_section WHERE studio_id = ? AND deleted = 0 ORDER BY position', [studio.id]);
  if (!rows.length) {
    // Studios made before v2 get their template's sections (no pages: "Add starter pages" offers them).
    await db.tx(sectionStmts(studio.id, spaceFor(studio.template).sections));
    rows = await db.select('SELECT id, key, name, page_type, position FROM forge_section WHERE studio_id = ? AND deleted = 0 ORDER BY position', [studio.id]);
  }
  return rows.map((r) => ({ id: r.id, key: r.key, name: r.name, type: r.page_type, position: r.position }));
}
export async function addSection(studio: Studio, name: string, type: PageType): Promise<string> {
  const [{ n }] = (await db.select<{ n: number }>('SELECT coalesce(max(position), 0) AS n FROM forge_section WHERE studio_id = ?', [studio.id])) as [{ n: number }];
  const k = `s-${newId().slice(-8)}`;
  await db.tx(sectionStmts(studio.id, [{ key: k, name: name.trim(), type }], n));
  return k;
}
export async function seedStarterPages(studio: Studio): Promise<number> {
  const before = await listPages(studio.id);
  await db.tx(starterStmts(studio.id, studio.template, before));
  return (await listPages(studio.id)).length - before.length;
}

export async function listPages(studioId: string): Promise<Page[]> {
  return (await db.select<PageRow>('SELECT * FROM forge_page WHERE studio_id = ? AND retired = 0 ORDER BY section_key, lower(title)', [studioId])).map(toPage);
}
export async function getPage(id: string): Promise<Page | null> {
  const r = (await db.select<PageRow>('SELECT * FROM forge_page WHERE id = ? AND retired = 0', [id]))[0];
  return r ? toPage(r) : null;
}

export type PageWrite = { ok: true; id: string; updatedAt?: number } | { ok: false; reason: string; current?: Page | null };
export async function createPage(studio: Studio, p: { section: string; type: PageType; title: string; body: string; aliases?: string[]; tags?: string[] }): Promise<PageWrite> {
  const taken = titleTaken(p.title, await listPages(studio.id));
  if (taken) return { ok: false, reason: `“${taken.title}” already uses that name in this studio.` };
  const id = newId();
  await db.tx(insertPage(id, pageFields(studio.id, p, Date.now())));
  return { ok: true, id };
}

/**
 * Save a page edit, guarded on the version the editor opened (updated_at). A rename rewrites the
 * links that named the old title in the same transaction; deliberate aliases survive.
 */
export async function savePage(base: Page, after: { title: string; section: string; type: PageType; aliases: string[]; tags: string[]; body: string }): Promise<PageWrite> {
  const pages = await listPages(base.studioId);
  const taken = titleTaken(after.title, pages, base.id) ?? after.aliases.map((a) => titleTaken(a, pages, base.id)).find(Boolean) ?? null;
  if (taken) return { ok: false, reason: `“${taken.title}” already uses that name in this studio.` };
  const now = Math.max(Date.now(), base.updatedAt + 1);
  const f = { title: after.title.trim(), section_key: after.section, type: after.type, aliases: JSON.stringify(after.aliases), tags: JSON.stringify(after.tags), body: after.body, updated_at: now, template: 0 };
  const stmts: Stmt[] = [
    { sql: `UPDATE forge_page SET ${Object.keys(f).map((k) => `${k} = ?`).join(', ')} WHERE id = ? AND retired = 0 AND updated_at = ?`, bind: [...Object.values(f), base.id, base.updatedAt] },
    outbox('forge_page', base.id, f)
  ];
  if (f.title !== base.title) stmts.push(...retargetStmts(pages.filter((p) => p.id !== base.id), base.title, f.title, now));
  if (await db.tx(stmts, true)) return { ok: true, id: base.id, updatedAt: now };
  const current = await getPage(base.id);
  // The page itself is as opened, so a page that links to it changed while its links were rewritten.
  if (current && current.updatedAt === base.updatedAt) return { ok: false, reason: 'A page that links here was edited in another window while renaming. Nothing was saved. Save again to rename with the latest links.' };
  return { ok: false, reason: 'This page was saved in another window after you opened it. Both versions are shown; keep one.', current };
}

/**
 * Rewrites of the pages that link to `from`. Each is guarded on the version that was read, so a
 * concurrent edit to a referring page rolls the whole rename back instead of being overwritten.
 */
function retargetStmts(pages: Page[], from: string, to: string | null, now: number): Stmt[] {
  if (to === null) return [];
  return pages.flatMap((p) => {
    const body = retarget(p.body, from, to);
    const at = Math.max(now, p.updatedAt + 1);
    return body === p.body ? [] : [{ sql: 'UPDATE forge_page SET body = ?, updated_at = ? WHERE id = ? AND retired = 0 AND updated_at = ?', bind: [body, at, p.id, p.updatedAt], must: true }, outbox('forge_page', p.id, { body, updated_at: at })];
  });
}

/**
 * Retire a page; referring links either point at `redirect` or stay as named unresolved links.
 * Returns false (nothing changed) if the page or a page that links to it changed meanwhile.
 */
export async function retirePage(page: Page, redirect: Page | null, seen?: Page[]): Promise<boolean> {
  const now = Math.max(Date.now(), page.updatedAt + 1);
  // The versions shown in the confirmation, so a later edit to a linking page aborts the retire.
  const pages = (seen ?? (await listPages(page.studioId))).filter((p) => p.id !== page.id);
  return db.tx([
    { sql: 'UPDATE forge_page SET retired = 1, updated_at = ? WHERE id = ? AND retired = 0 AND updated_at = ?', bind: [now, page.id, page.updatedAt] }, outbox('forge_page', page.id, { retired: 1, updated_at: now }, true),
    ...retargetStmts(pages, page.title, redirect?.title ?? null, now)
  ], true);
}

/** Today's practice page: one per studio and learning day, same identity every time it opens. */
export async function ensureDaily(studio: Studio, isoDate: string): Promise<string> {
  const id = derivedId('forge-daily', studio.id, isoDate);
  if (!(await db.select('SELECT 1 FROM forge_page WHERE id = ?', [id])).length) {
    await db.tx(insertPage(id, pageFields(studio.id, { section: PRACTICE_SECTION.key, type: 'daily', title: dailyTitle(isoDate), body: '', day: isoDate }, Date.now()), true));
  }
  return id;
}

/**
 * A learning day's practice for one activity, from Sanctuary's allocated intervals: each session
 * contributes only the minutes inside this day (03:50-04:10 shows ten minutes on each day).
 */
export async function dayPractice(activityId: string, dayStart: number, dayEnd: number): Promise<Array<{ sessionId: string; from: number; to: number; creditedMs: number; breakMs: number; running: boolean }>> {
  const now = Date.now();
  const { sessions, intervals } = await sessionsBetween(dayStart, dayEnd);
  const spans = allocate(focusSpans(intervals, dayStart, dayEnd, now)).filter((p) => p.activityId === activityId);
  const out = new Map<string, { sessionId: string; from: number; to: number; creditedMs: number; breakMs: number; running: boolean }>();
  for (const p of spans) {
    const r = out.get(p.sessionId) ?? { sessionId: p.sessionId, from: p.start, to: p.end, creditedMs: 0, breakMs: 0, running: sessions.find((x) => x.id === p.sessionId)?.endedAt === null };
    r.creditedMs += p.end - p.start; r.from = Math.min(r.from, p.start); r.to = Math.max(r.to, p.end);
    out.set(p.sessionId, r);
  }
  for (const i of intervals) {
    if (i.phase !== 'break' || i.activityId !== activityId || !out.has(i.sessionId)) continue;
    const a = Math.max(i.startAt, dayStart), b = Math.min(i.endAt ?? now, dayEnd);
    if (b > a) out.get(i.sessionId)!.breakMs += b - a;
  }
  return [...out.values()].sort((a, b) => a.from - b.from);
}

type ImportRecord = { studioId: string; at: number; replaced: Page[] };
const importRecord = async (batch: string): Promise<ImportRecord | null> => { const v = await getMeta(`forge.import.${batch}`); return v ? JSON.parse(v) as ImportRecord : null; };

/**
 * Pages an import would replace that were edited in Euly after they were last imported (or were
 * never imported: a template page). Their text would be lost by a plain replace, so the review
 * shows a comparison and offers Keep both.
 */
export async function editedSinceImport(pages: Page[]): Promise<Set<string>> {
  const out = new Set<string>();
  const at = new Map<string, number | null>();
  for (const p of pages) {
    if (!p.importBatch) { out.add(p.id); continue; }
    if (!at.has(p.importBatch)) at.set(p.importBatch, (await importRecord(p.importBatch))?.at ?? null);
    const t = at.get(p.importBatch)!;
    if (t === null || p.updatedAt !== t) out.add(p.id);
  }
  return out;
}

export type ImportResult = { ok: true; batch: string } | { ok: false; changed: string[] };
/**
 * Apply a reviewed Obsidian import as one transaction. Each replaced page is guarded on the version
 * shown in the review (`seen`): if any changed since, nothing is written and the review refreshes.
 * Replaced pages' previous text is kept for Undo.
 */
export async function applyImport(studio: Studio, p: Prepared, newSections: Section[], seen: Page[]): Promise<ImportResult> {
  const batch = newId();
  const now = Date.now();
  const current = await listPages(studio.id);
  const base = new Map(seen.map((x) => [x.id, x]));
  const changed = p.replace.filter((r) => { const b = base.get(r.id), c = current.find((x) => x.id === r.id); return !b || !c || c.updatedAt !== b.updatedAt; });
  if (changed.length) return { ok: false, changed: changed.map((r) => base.get(r.id)?.title ?? r.title) };
  const before = p.replace.map((r) => base.get(r.id)!);
  const ids = p.create.map((c) => derivedId('forge-import', studio.id, c.path, c.hash));
  const existing = new Map(ids.length ? (await db.select<{ id: string; retired: number }>(`SELECT id, retired FROM forge_page WHERE id IN (${ids.map(() => '?').join(', ')})`, ids)).map((r) => [r.id, r.retired]) : []);
  const [{ n }] = (await db.select<{ n: number }>('SELECT coalesce(max(position), 0) AS n FROM forge_section WHERE studio_id = ?', [studio.id])) as [{ n: number }];
  const stmts: Stmt[] = [
    ...sectionStmts(studio.id, newSections, n),
    // The same note imported again after Undo has the same id as the retired page: bring that page
    // back (guarded on it still being retired) rather than an insert that would be ignored. A page
    // that is already live is left alone, with no outbox record (review of PRs 29-34).
    ...p.create.flatMap((c) => {
      const id = derivedId('forge-import', studio.id, c.path, c.hash);
      const f = pageFields(studio.id, { ...c, sourcePath: c.path, sourceHash: c.hash, importBatch: batch }, now);
      const was = existing.get(id);
      if (was === undefined) return insertPage(id, f);
      if (was === 0) return [];
      return [{ sql: `UPDATE forge_page SET ${PAGE_COLS.map((k) => `${k} = ?`).join(', ')} WHERE id = ? AND retired = 1`, bind: [...PAGE_COLS.map((k) => f[k]), id], must: true }, outbox('forge_page', id, f)];
    }),
    ...p.replace.flatMap((r) => {
      const was = base.get(r.id)!;
      const f = { title: r.title, ...(r.section ? { section_key: r.section } : {}), ...(r.type ? { type: r.type } : {}), body: r.body, aliases: JSON.stringify(r.aliases), tags: JSON.stringify(r.tags), source_path: r.path, source_hash: r.hash, import_batch: batch, template: 0, updated_at: now };
      return [{ sql: `UPDATE forge_page SET ${Object.keys(f).map((k) => `${k} = ?`).join(', ')} WHERE id = ? AND retired = 0 AND updated_at = ?`, bind: [...Object.values(f), r.id, was.updatedAt], must: true }, outbox('forge_page', r.id, f)];
    }),
    { sql: 'INSERT INTO meta (key, value) VALUES (?, ?)', bind: [`forge.import.${batch}`, JSON.stringify({ studioId: studio.id, at: now, replaced: before } satisfies ImportRecord)] }
  ];
  if (await db.tx(stmts)) return { ok: true, batch };
  const after = await listPages(studio.id);
  return { ok: false, changed: p.replace.filter((r) => after.find((x) => x.id === r.id)?.updatedAt !== base.get(r.id)!.updatedAt).map((r) => base.get(r.id)!.title) };
}

/**
 * Undo an import: retire pages it created and restore pages it replaced, but only pages left as
 * the import wrote them. A page Dan has edited since is kept as it is and listed.
 */
export async function undoImport(batch: string, tries = 0): Promise<{ kept: string[] }> {
  const rec = await importRecord(batch);
  if (!rec) return { kept: [] };
  const { replaced, at } = rec;
  const now = Math.max(Date.now(), at + 1);
  const touched = await db.select<{ id: string; title: string; updated_at: number }>('SELECT id, title, updated_at FROM forge_page WHERE import_batch = ? AND retired = 0', [batch]);
  const kept = touched.filter((t) => t.updated_at !== at);
  const untouched = new Set(touched.filter((t) => t.updated_at === at).map((t) => t.id));
  const stmts: Stmt[] = [];
  for (const r of replaced) {
    if (!untouched.has(r.id)) continue;
    const f = { title: r.title, section_key: r.section, type: r.type, body: r.body, aliases: JSON.stringify(r.aliases), tags: JSON.stringify(r.tags), source_path: r.sourcePath, source_hash: r.sourceHash, import_batch: r.importBatch, template: r.template ? 1 : 0, updated_at: now };
    stmts.push({ sql: `UPDATE forge_page SET ${Object.keys(f).map((k) => `${k} = ?`).join(', ')} WHERE id = ? AND updated_at = ?`, bind: [...Object.values(f), r.id, at], must: true }, outbox('forge_page', r.id, f));
  }
  const restored = new Set(replaced.map((r) => r.id));
  for (const id of untouched) if (!restored.has(id)) stmts.push({ sql: 'UPDATE forge_page SET retired = 1, updated_at = ? WHERE id = ? AND updated_at = ?', bind: [now, id, at], must: true }, outbox('forge_page', id, { retired: 1, updated_at: now }, true));
  stmts.push({ sql: 'DELETE FROM meta WHERE key = ?', bind: [`forge.import.${batch}`] });
  // A page edited between the read above and this write: try again with the fresh state.
  if (!(await db.tx(stmts))) { if (tries < 3) return undoImport(batch, tries + 1); throw new Error('Pages kept changing while undoing. Nothing was undone; try again.'); }
  return { kept: kept.map((k) => k.title) };
}

// ---------- athena ----------

export type Item = {
  id: string; type: ItemType; title: string; author: string; url: string; fileRef: string; status: ItemStatus; rating: number | null;
  progress: Progress; tags: string[]; quoteText: string; inCockpit: boolean; createdAt: number; updatedAt: number;
};
export type Note = { id: string; itemId: string; kind: 'note' | 'highlight'; text: string; excerpt: string; locator: string; seconds: number | null; inQuotes: boolean; inCockpit: boolean; createdAt: number };
export type Link = { id: string; itemId: string; targetType: 'studio' | 'subject'; targetId: string; label: string };
export type Group = { id: string; kind: 'collection' | 'list'; name: string; items: Array<{ memberId: string; itemId: string; position: number }> };

type ItemRow = { id: string; type: ItemType; title: string; author: string; url: string; file_ref: string; status: ItemStatus; rating: number | null; progress_unit: ProgressUnit | null; progress_value: number | null; progress_total: number | null; tags: string; quote_text: string; in_cockpit: number; created_at: number; updated_at: number };
const toItem = (r: ItemRow): Item => ({
  id: r.id, type: r.type, title: r.title, author: r.author, url: r.url, fileRef: r.file_ref, status: r.status, rating: r.rating,
  progress: { unit: r.progress_unit, value: r.progress_value, total: r.progress_total }, tags: JSON.parse(r.tags) as string[],
  quoteText: r.quote_text, inCockpit: r.in_cockpit === 1, createdAt: r.created_at, updatedAt: r.updated_at
});

export async function listItems(): Promise<Item[]> {
  return (await db.select<ItemRow>('SELECT * FROM athena_item WHERE deleted = 0 ORDER BY created_at DESC, id')).map(toItem);
}
export async function findByUrl(url: string): Promise<Item | null> {
  const k = urlKey(url);
  if (!k) return null;
  const r = await db.select<ItemRow>('SELECT * FROM athena_item WHERE url_key = ? AND deleted = 0 LIMIT 1', [k]);
  return r[0] ? toItem(r[0]) : null;
}

const itemFields = (i: Omit<Item, 'id' | 'createdAt' | 'updatedAt'>) => ({
  type: i.type, title: i.title.trim(), author: i.author.trim(), url: i.url.trim(), url_key: urlKey(i.url), file_ref: i.fileRef.trim(), status: i.status, rating: i.rating,
  progress_unit: i.progress.unit, progress_value: i.progress.value, progress_total: i.progress.total, tags: JSON.stringify(i.tags), quote_text: i.quoteText, in_cockpit: i.inCockpit ? 1 : 0
});

/** A dated reading observation, written in the same transaction as the change it records. */
function readingStmts(itemId: string, i: Pick<Item, 'status' | 'progress'>, at: number): Stmt[] {
  const id = newId();
  const f = { item_id: itemId, observed_at: at, status: i.status, unit: i.progress.unit, value: i.progress.value, total: i.progress.total };
  return [{ sql: 'INSERT INTO athena_progress (id, item_id, observed_at, status, unit, value, total) VALUES (?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] as Array<string | number | null> }, outbox('athena_progress', id, f)];
}

/** A reading observation copied from the item row as committed, so history matches what was saved. */
function committedReadingStmts(itemId: string, at: number): Stmt[] {
  const id = newId();
  return [
    { sql: 'INSERT INTO athena_progress (id, item_id, observed_at, status, unit, value, total) SELECT ?, id, ?, status, progress_unit, progress_value, progress_total FROM athena_item WHERE id = ?', bind: [id, at, itemId] },
    {
      sql: "INSERT INTO outbox (op_id, hlc, tbl, row_id, fields, deleted) SELECT ?, ?, 'athena_progress', ?, json_object('item_id', item_id, 'observed_at', observed_at, 'status', status, 'unit', unit, 'value', value, 'total', total), 0 FROM athena_progress WHERE id = ?",
      bind: [newId(), hlc.now(), id, id]
    }
  ];
}

export async function addItem(id: string, i: Omit<Item, 'id' | 'createdAt' | 'updatedAt'>): Promise<void> {
  const now = Date.now();
  const f = { ...itemFields(i), created_at: now, updated_at: now, deleted: 0 };
  await db.tx([
    { sql: `INSERT OR IGNORE INTO athena_item (id, ${Object.keys(f).join(', ')}) VALUES (?, ${Object.keys(f).map(() => '?').join(', ')})`, bind: [id, ...Object.values(f)] as Array<string | number | null>, },
    outbox('athena_item', id, f),
    ...(i.type !== 'quotation' && readingChanged(null, i) ? readingStmts(id, i, now) : [])
  ], true);
}

export async function readingHistory(): Promise<ReadingObs[]> {
  return (await db.select<{ id: string; item_id: string; observed_at: number; status: ItemStatus; unit: ProgressUnit | null; value: number | null; total: number | null }>('SELECT * FROM athena_progress ORDER BY observed_at'))
    .map((r) => ({ id: r.id, itemId: r.item_id, observedAt: r.observed_at, status: r.status, progress: { unit: r.unit, value: r.value, total: r.total } }));
}

/** Saves only fields that changed against `before`. */
export type UpdateResult = { ok: true } | { ok: false; current: Item | null; fields: string[] };
/**
 * Save only the fields this editor changed, and only if each still holds the value the editor
 * started from (module review H4). A stale draft from a second window, or an edit to a deleted
 * item, writes nothing (and no outbox change) and returns the current values for comparison.
 */
const PROGRESS_KEYS = ['progress_unit', 'progress_value', 'progress_total'] as const;
export async function updateItem(base: Item, after: Item): Promise<UpdateResult> {
  const a = itemFields(after), b = itemFields(base);
  let keys = (Object.keys(a) as Array<keyof typeof a>).filter((k) => b[k] !== a[k]);
  // Unit, current and total are one value (review: 80 of 50): written and guarded together, so
  // two windows can't each change half of it.
  if (keys.some((k) => (PROGRESS_KEYS as readonly string[]).includes(k))) keys = [...new Set([...keys, ...PROGRESS_KEYS])];
  if (!keys.length) return { ok: true };
  const f: Record<string, string | number | null> = Object.fromEntries(keys.map((k) => [k, a[k]]));
  f.updated_at = Date.now();
  const applied = await db.tx([
    {
      sql: `UPDATE athena_item SET ${Object.keys(f).map((k) => `${k} = ?`).join(', ')} WHERE id = ? AND deleted = 0 ${keys.map((k) => `AND ${k} IS ?`).join(' ')}`,
      bind: [...Object.values(f), after.id, ...keys.map((k) => b[k])] as Array<string | number | null>
    },
    outbox('athena_item', after.id, f),
    ...(after.type !== 'quotation' && readingChanged(base, after) ? committedReadingStmts(after.id, f.updated_at as number) : [])
  ], true);
  if (applied) return { ok: true };
  const cur = (await db.select<ItemRow>('SELECT * FROM athena_item WHERE id = ? AND deleted = 0', [after.id]))[0];
  const current = cur ? toItem(cur) : null;
  const c = current ? itemFields(current) : null;
  return { ok: false, current, fields: c ? keys.filter((k) => c[k] !== b[k]) : [] };
}

/**
 * Delete an item and, in the same transaction, retire everything that points at it: studio and
 * subject links, collection and reading-list places, and quote collection memberships of the item and its highlights. Nothing
 * is left behind to show as "Unavailable" elsewhere (module review, Athena delete).
 */
export async function deleteItem(id: string): Promise<boolean> {
  const now = Date.now();
  const [links, members, quoteMembers] = await Promise.all([
    db.select<{ id: string }>('SELECT id FROM athena_link WHERE item_id = ? AND deleted = 0', [id]),
    db.select<{ id: string }>('SELECT id FROM athena_member WHERE item_id = ? AND deleted = 0', [id]),
    db.select<{ id: string }>('SELECT id FROM quote_member WHERE deleted = 0 AND (quote_id = ? OR quote_id IN (SELECT id FROM athena_note WHERE item_id = ?))', [id, id])
  ]);
  const retire = (tbl: string, rows: Array<{ id: string }>): Stmt[] => rows.flatMap((r) => [{ sql: `UPDATE ${tbl} SET deleted = 1 WHERE id = ?`, bind: [r.id] }, outbox(tbl, r.id, { deleted: 1 }, true)]);
  return db.tx([
    { sql: 'UPDATE athena_item SET deleted = 1, updated_at = ? WHERE id = ? AND deleted = 0', bind: [now, id] }, outbox('athena_item', id, { deleted: 1, updated_at: now }, true),
    ...retire('athena_link', links), ...retire('athena_member', members), ...retire('quote_member', quoteMembers)
  ], true);
}

type NoteRow = { id: string; item_id: string; kind: 'note' | 'highlight'; text: string; excerpt: string; locator: string; seconds: number | null; in_quotes: number; in_cockpit: number; created_at: number };
const toNote = (r: NoteRow): Note => ({ id: r.id, itemId: r.item_id, kind: r.kind, text: r.text, excerpt: r.excerpt, locator: r.locator, seconds: r.seconds, inQuotes: r.in_quotes === 1, inCockpit: r.in_cockpit === 1, createdAt: r.created_at });
export async function listNotes(itemId?: string): Promise<Note[]> {
  return (await db.select<NoteRow>(`SELECT * FROM athena_note WHERE deleted = 0 ${itemId ? 'AND item_id = ?' : ''} ORDER BY coalesce(seconds, 1e12), created_at`, itemId ? [itemId] : [])).map(toNote);
}
export async function addNote(id: string, n: Omit<Note, 'id' | 'createdAt'>): Promise<void> {
  const now = Date.now();
  const f = { item_id: n.itemId, kind: n.kind, text: n.text, excerpt: n.excerpt, locator: n.locator.trim(), seconds: n.seconds, in_quotes: n.inQuotes ? 1 : 0, in_cockpit: n.inCockpit ? 1 : 0, created_at: now, updated_at: now, deleted: 0 };
  await db.tx([{ sql: `INSERT OR IGNORE INTO athena_note (id, ${Object.keys(f).join(', ')}) VALUES (?, ${Object.keys(f).map(() => '?').join(', ')})`, bind: [id, ...Object.values(f)] as Array<string | number | null> }, outbox('athena_note', id, f)]);
}
export async function setNoteFlags(id: string, flags: { inQuotes?: boolean; inCockpit?: boolean }): Promise<void> {
  const f: Record<string, number> = { updated_at: Date.now() };
  if (flags.inQuotes !== undefined) f.in_quotes = flags.inQuotes ? 1 : 0;
  if (flags.inCockpit !== undefined) f.in_cockpit = flags.inCockpit ? 1 : 0;
  if (flags.inQuotes === false) f.in_cockpit = 0;
  await db.tx([{ sql: `UPDATE athena_note SET ${Object.keys(f).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, bind: [...Object.values(f), id] }, outbox('athena_note', id, f)]);
}
export async function deleteNote(id: string): Promise<void> {
  await db.tx([{ sql: 'UPDATE athena_note SET deleted = 1, updated_at = ? WHERE id = ?', bind: [Date.now(), id] }, outbox('athena_note', id, { deleted: 1 }, true)]);
}

export async function listLinks(): Promise<Link[]> {
  // A link whose item was deleted (a tombstone restored from a backup, or a delete from before
  // links were retired with it) is hidden. A link whose item isn't on this device at all is kept,
  // so it can be unlinked.
  return (await db.select<{ id: string; item_id: string; target_type: 'studio' | 'subject'; target_id: string; label: string }>('SELECT l.id, l.item_id, l.target_type, l.target_id, l.label FROM athena_link l LEFT JOIN athena_item i ON i.id = l.item_id WHERE l.deleted = 0 AND coalesce(i.deleted, 0) = 0 ORDER BY l.created_at'))
    .map((r) => ({ id: r.id, itemId: r.item_id, targetType: r.target_type, targetId: r.target_id, label: r.label }));
}
/** One relationship per item and target: the id is derived, so a retried link is a no-op. */
export async function addLink(itemId: string, targetType: 'studio' | 'subject', targetId: string, label: string): Promise<void> {
  const id = derivedId('athena-link', itemId, targetType, targetId);
  const f = { item_id: itemId, target_type: targetType, target_id: targetId, label, created_at: Date.now(), deleted: 0 };
  await db.tx([{ sql: 'INSERT INTO athena_link (id, item_id, target_type, target_id, label, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET deleted = 0, label = excluded.label', bind: [id, ...Object.values(f)] }, outbox('athena_link', id, f)]);
}
export async function removeLink(id: string): Promise<void> {
  await db.tx([{ sql: 'UPDATE athena_link SET deleted = 1 WHERE id = ?', bind: [id] }, outbox('athena_link', id, { deleted: 1 }, true)]);
}

export async function listGroups(): Promise<Group[]> {
  const gs = await db.select<{ id: string; kind: 'collection' | 'list'; name: string }>('SELECT id, kind, name FROM athena_group WHERE deleted = 0 ORDER BY created_at');
  const ms = await db.select<{ id: string; group_id: string; item_id: string; position: number }>('SELECT m.id, m.group_id, m.item_id, m.position FROM athena_member m JOIN athena_item i ON i.id = m.item_id AND i.deleted = 0 WHERE m.deleted = 0 ORDER BY m.position');
  return gs.map((g) => ({ ...g, items: ms.filter((m) => m.group_id === g.id).map((m) => ({ memberId: m.id, itemId: m.item_id, position: m.position })) }));
}
export async function addGroup(id: string, kind: 'collection' | 'list', name: string): Promise<void> {
  const f = { kind, name: name.trim(), created_at: Date.now(), deleted: 0 };
  await db.tx([{ sql: 'INSERT OR IGNORE INTO athena_group (id, kind, name, created_at, deleted) VALUES (?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('athena_group', id, f)]);
}
export async function addMember(groupId: string, itemId: string): Promise<void> {
  const id = derivedId('athena-member', groupId, itemId);
  const [{ p }] = (await db.select<{ p: number }>('SELECT coalesce(max(position), 0) + 1 AS p FROM athena_member WHERE group_id = ? AND deleted = 0', [groupId])) as [{ p: number }];
  const f = { group_id: groupId, item_id: itemId, position: p, deleted: 0 };
  await db.tx([{ sql: 'INSERT INTO athena_member (id, group_id, item_id, position, deleted) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET deleted = 0, position = CASE WHEN athena_member.deleted = 1 THEN excluded.position ELSE athena_member.position END', bind: [id, ...Object.values(f)] }, outbox('athena_member', id, f)]);
}
export async function removeMember(memberId: string): Promise<void> {
  await db.tx([{ sql: 'UPDATE athena_member SET deleted = 1 WHERE id = ?', bind: [memberId] }, outbox('athena_member', memberId, { deleted: 1 }, true)]);
}
/** Swaps two members' positions (Move up / Move down). */
export async function swapMembers(a: { memberId: string; position: number }, b: { memberId: string; position: number }): Promise<void> {
  await db.tx([
    { sql: 'UPDATE athena_member SET position = ? WHERE id = ?', bind: [b.position, a.memberId] }, outbox('athena_member', a.memberId, { position: b.position }),
    { sql: 'UPDATE athena_member SET position = ? WHERE id = ?', bind: [a.position, b.memberId] }, outbox('athena_member', b.memberId, { position: a.position })
  ]);
}

// ---------- quotes ----------

type QuoteMetaRow = { quote_id: string; favourite: number; cockpit: CockpitMode; source_title: string; locator: string; source_item_id: string | null };

export async function listQuoteCollections(): Promise<QuoteCollection[]> {
  return (await db.select<{ id: string; name: string; emoji: string; cockpit: number; position: number }>('SELECT id, name, emoji, cockpit, position FROM quote_collection WHERE deleted = 0 ORDER BY position, name'))
    .map((r) => ({ ...r, cockpit: r.cockpit === 1 }));
}
/** The starter themes, once. Ids are derived, so two windows seeding at once write the same rows. */
export async function seedQuoteCollections(): Promise<void> {
  if (await getMeta('quotes.seeded')) return;
  const now = Date.now();
  const stmts: Stmt[] = STARTER_COLLECTIONS.flatMap((c, i) => {
    const id = derivedId('quote-collection', c.name);
    const f = { name: c.name, emoji: c.emoji, position: i + 1, cockpit: 0, created_at: now, deleted: 0 };
    return [{ sql: 'INSERT OR IGNORE INTO quote_collection (id, name, emoji, position, cockpit, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('quote_collection', id, f)];
  });
  stmts.push({ sql: "INSERT OR IGNORE INTO meta (key, value) VALUES ('quotes.seeded', '1')", bind: [] });
  await db.tx(stmts);
}
function collectionStmts(id: string, name: string, emoji: string, position: number): Stmt[] {
  const f = { name: name.trim(), emoji: emoji.trim(), position, cockpit: 0, created_at: Date.now(), deleted: 0 };
  return [{ sql: 'INSERT OR IGNORE INTO quote_collection (id, name, emoji, position, cockpit, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('quote_collection', id, f)];
}
async function nextCollectionPosition(): Promise<number> {
  return ((await db.select<{ n: number }>('SELECT coalesce(max(position), 0) + 1 AS n FROM quote_collection'))[0]!).n;
}
export async function addQuoteCollection(name: string, emoji: string): Promise<string> {
  const id = newId();
  await db.tx(collectionStmts(id, name, emoji, await nextCollectionPosition()));
  return id;
}
export async function updateQuoteCollection(id: string, f: Partial<{ name: string; emoji: string; cockpit: boolean }>): Promise<void> {
  const v: Record<string, string | number> = {};
  if (f.name !== undefined) v.name = f.name.trim();
  if (f.emoji !== undefined) v.emoji = f.emoji.trim();
  if (f.cockpit !== undefined) v.cockpit = f.cockpit ? 1 : 0;
  await db.tx([{ sql: `UPDATE quote_collection SET ${Object.keys(v).map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, bind: [...Object.values(v), id] }, outbox('quote_collection', id, v)]);
}
/** Removes the collection and its memberships; every quote stays in All quotes. */
export async function deleteQuoteCollection(id: string): Promise<void> {
  const members = await db.select<{ id: string }>('SELECT id FROM quote_member WHERE collection_id = ? AND deleted = 0', [id]);
  await db.tx([
    { sql: 'UPDATE quote_collection SET deleted = 1 WHERE id = ?', bind: [id] }, outbox('quote_collection', id, { deleted: 1 }, true),
    ...members.flatMap((m) => [{ sql: 'UPDATE quote_member SET deleted = 1 WHERE id = ?', bind: [m.id] }, outbox('quote_member', m.id, { deleted: 1 }, true)])
  ]);
}

/** Quotation items and highlights saved to Quotes, with their collections and state. */
export async function listAllQuotes(): Promise<Quote[]> {
  const [items, notes, metas, members] = await Promise.all([
    listItems(), listNotes(),
    db.select<QuoteMetaRow>('SELECT quote_id, favourite, cockpit, source_title, locator, source_item_id FROM quote_meta'),
    db.select<{ collection_id: string; quote_id: string }>('SELECT m.collection_id, m.quote_id FROM quote_member m JOIN quote_collection c ON c.id = m.collection_id AND c.deleted = 0 WHERE m.deleted = 0')
  ]);
  const meta = new Map(metas.map((m) => [m.quote_id, m]));
  const byItem = new Map(items.map((i) => [i.id, i]));
  const cols = (id: string) => members.filter((m) => m.quote_id === id).map((m) => m.collection_id);
  const base = (id: string) => { const m = meta.get(id); return { favourite: m?.favourite === 1, cockpit: m?.cockpit ?? 'follow', sourceItemId: m?.source_item_id ?? null, collections: cols(id) } as const; };
  return [
    ...items.filter((i) => i.type === 'quotation' && i.quoteText.trim()).map((i): Quote => ({ id: i.id, kind: 'item', itemId: i.id, text: i.quoteText, author: i.author, sourceTitle: meta.get(i.id)?.source_title ?? '', locator: meta.get(i.id)?.locator ?? '', url: i.url, createdAt: i.createdAt, ...base(i.id) })),
    ...notes.filter((n) => n.inQuotes && byItem.has(n.itemId)).map((n): Quote => {
      const it = byItem.get(n.itemId)!;
      return { id: n.id, kind: 'note', itemId: it.id, text: n.excerpt, author: it.author, sourceTitle: it.title, locator: n.seconds !== null ? formatTimestamp(n.seconds) : n.locator, url: it.url, createdAt: n.createdAt, ...base(n.id), sourceItemId: it.id };
    })
  ].sort((a, b) => b.createdAt - a.createdAt);
}

function metaStmts(quoteId: string, f: Partial<{ favourite: number; cockpit: CockpitMode; source_title: string; locator: string; source_item_id: string | null }>): Stmt[] {
  const v = { ...f, updated_at: Date.now() };
  const cols = Object.keys(v);
  return [
    { sql: `INSERT INTO quote_meta (quote_id, ${cols.join(', ')}) VALUES (?, ${cols.map(() => '?').join(', ')}) ON CONFLICT (quote_id) DO UPDATE SET ${cols.map((k) => `${k} = excluded.${k}`).join(', ')}`, bind: [quoteId, ...Object.values(v)] as Array<string | number | null> },
    outbox('quote_meta', quoteId, v)
  ];
}
export const setFavourite = (quoteId: string, on: boolean) => db.tx(metaStmts(quoteId, { favourite: on ? 1 : 0 })).then(() => undefined);
export const setQuoteCockpit = (quoteId: string, mode: CockpitMode) => db.tx(metaStmts(quoteId, { cockpit: mode })).then(() => undefined);

function memberStmts(collectionId: string, quoteId: string, on: boolean): Stmt[] {
  const id = derivedId('quote-member', collectionId, quoteId);
  if (!on) return [{ sql: 'UPDATE quote_member SET deleted = 1 WHERE id = ?', bind: [id] }, outbox('quote_member', id, { deleted: 1 }, true)];
  const f = { collection_id: collectionId, quote_id: quoteId, created_at: Date.now(), deleted: 0 };
  return [{ sql: 'INSERT INTO quote_member (id, collection_id, quote_id, created_at, deleted) VALUES (?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET deleted = 0', bind: [id, ...Object.values(f)] }, outbox('quote_member', id, f)];
}
export const setMembership = (collectionId: string, quoteId: string, on: boolean) => db.tx(memberStmts(collectionId, quoteId, on)).then(() => undefined);

export type NewQuote = { title: string; text: string; author: string; sourceTitle: string; url: string; locator: string; sourceItemId: string | null; collections: string[]; favourite: boolean; cockpit?: CockpitMode };
function newQuoteStmts(id: string, q: NewQuote, now: number): Stmt[] {
  const f = { ...itemFields({ type: 'quotation', title: q.title, author: q.author, url: q.url, fileRef: '', status: 'finished', rating: null, progress: { unit: null, value: null, total: null }, tags: [], quoteText: q.text, inCockpit: false }), created_at: now, updated_at: now, deleted: 0 };
  return [
    { sql: `INSERT OR IGNORE INTO athena_item (id, ${Object.keys(f).join(', ')}) VALUES (?, ${Object.keys(f).map(() => '?').join(', ')})`, bind: [id, ...Object.values(f)] as Array<string | number | null> }, outbox('athena_item', id, f),
    ...metaStmts(id, { favourite: q.favourite ? 1 : 0, cockpit: q.cockpit ?? 'follow', source_title: q.sourceTitle.trim(), locator: q.locator.trim(), source_item_id: q.sourceItemId }),
    ...q.collections.flatMap((c) => memberStmts(c, id, true))
  ];
}
/**
 * One-time tidy of quotations imported before the importer stripped a nested "> " marker and
 * wrapping quotation marks (Dan, 2026-12-11). Only the quotation text of imported quotes changes.
 */
export async function cleanImportedQuotes(): Promise<number> {
  if (await getMeta('quotes.cleaned.v1')) return 0;
  const rows = await db.select<{ id: string; quote_text: string; author: string; source_title: string | null }>("SELECT i.id, i.quote_text, i.author, m.source_title FROM athena_item i LEFT JOIN quote_meta m ON m.quote_id = i.id WHERE i.type = 'quotation' AND i.deleted = 0");
  const now = Date.now();
  // Only quotes the Obsidian importer created (their id is derived from the imported text), never
  // text Dan typed or edited himself (review 2026-12).
  const imported = (r: (typeof rows)[number]) => r.id === derivedId('quote-import', normText(r.author), normText(r.quote_text), normText(r.source_title ?? ''));
  const stmts: Stmt[] = rows.filter(imported).flatMap((r) => {
    const text = cleanQuoteText(r.quote_text);
    if (!text || text === r.quote_text) return [];
    return [
      { sql: 'UPDATE athena_item SET quote_text = ?, updated_at = ? WHERE id = ? AND quote_text = ?', bind: [text, now, r.id, r.quote_text] },
      outbox('athena_item', r.id, { quote_text: text, updated_at: now })
    ];
  });
  stmts.push({ sql: "INSERT OR IGNORE INTO meta (key, value) VALUES ('quotes.cleaned.v1', '1')", bind: [] });
  await db.tx(stmts);
  return (stmts.length - 1) / 2;
}
/** Saves a new quote exactly as typed (punctuation and line breaks kept) with its collections, in one transaction. */
export async function addQuote(id: string, q: NewQuote): Promise<void> {
  await db.tx(newQuoteStmts(id, q, Date.now()));
}
export async function addQuoteMemberships(quoteId: string, collections: string[], favourite: boolean): Promise<void> {
  await db.tx([...collections.flatMap((c) => memberStmts(c, quoteId, true)), ...(favourite ? metaStmts(quoteId, { favourite: 1 }) : [])]);
}

/** Apply a reviewed quotes import: create collections, new quotes, and memberships/stars on matches, as one batch. */
export async function applyQuoteImport(newCollections: Array<{ key: string; name: string; emoji: string }>, quotes: Array<{ existingId: string | null; q: NewQuote; keepOutOfCockpit?: boolean }>): Promise<void> {
  const now = Date.now();
  let pos = await nextCollectionPosition();
  const ids = new Map<string, string>();
  const stmts: Stmt[] = [];
  for (const c of newCollections) {
    const id = derivedId('quote-collection', c.name);
    ids.set(c.key, id);
    stmts.push(...collectionStmts(id, c.name, c.emoji, pos++));
    stmts.push({ sql: 'UPDATE quote_collection SET deleted = 0 WHERE id = ?', bind: [id] });
  }
  for (const { existingId, q, keepOutOfCockpit } of quotes) {
    const collections = q.collections.map((k) => ids.get(k) ?? k);
    // Quotes the review showed as joining Cockpit, which Dan chose to keep out, are excluded here in the same batch.
    if (existingId) stmts.push(...collections.flatMap((c) => memberStmts(c, existingId, true)), ...(q.favourite || keepOutOfCockpit ? metaStmts(existingId, { ...(q.favourite ? { favourite: 1 } : {}), ...(keepOutOfCockpit ? { cockpit: 'exclude' as const } : {}) }) : []));
    else stmts.push(...newQuoteStmts(derivedId('quote-import', normText(q.author), normText(q.text), normText(q.sourceTitle)), { ...q, collections, cockpit: keepOutOfCockpit ? 'exclude' : q.cockpit ?? 'follow' }, now));
  }
  await db.tx(stmts);
}

export async function getDailyPick(): Promise<DailyPick | null> {
  const v = await getMeta('quotes.daily');
  return v ? (JSON.parse(v) as DailyPick) : null;
}
export const setDailyPick = (p: DailyPick) => setMeta('quotes.daily', JSON.stringify(p));

// ---------- odyssey ----------

export type OffPeriod = { from: number; to: number | null };
export async function gamePeriods(): Promise<OffPeriod[]> {
  const v = await getMeta('game.off');
  return v ? (JSON.parse(v) as OffPeriod[]) : [];
}
export const gameOn = async () => { const p = await gamePeriods(); return !p.length || p[p.length - 1]!.to !== null; };
export async function setGame(on: boolean): Promise<void> {
  const p = await gamePeriods();
  const now = Date.now();
  const isOn = !p.length || p[p.length - 1]!.to !== null;
  if (on === isOn) return;
  if (on) p[p.length - 1]!.to = now; else p.push({ from: now, to: null });
  await setMeta('game.off', JSON.stringify(p));
  await recomputeXp();
}

export async function ledger(): Promise<LedgerEntry[]> {
  return (await db.select<{ id: string; rule_id: string; rule_version: number; source_id: string; period: string; units: number }>('SELECT * FROM xp_ledger'))
    .map((r) => ({ id: r.id, ruleId: r.rule_id, ruleVersion: r.rule_version, sourceId: r.source_id, period: r.period, units: r.units }));
}
export async function allSessions(): Promise<{ sessions: Session[]; intervals: Interval[] }> {
  const sessions = (await db.select<SessionRow>('SELECT * FROM session ORDER BY started_at')).map(toSession);
  const intervals = (await db.select<IntervalRow>('SELECT * FROM interval ORDER BY start_at')).map(toInterval);
  return { sessions, intervals };
}
/**
 * When each Forge skill was first demonstrated, in every studio including deleted ones (XP and
 * achievements earned in a deleted studio stay: Dan, 2026-12-11). One shared history
 * (demonstrationHistory) also feeds Observatory, so the dates always agree.
 */
export async function demonstrations(): Promise<number[]> {
  const ids = await db.select<{ id: string }>('SELECT id FROM studio');
  const out: number[] = [];
  for (const { id } of ids) out.push(...(await studioDemonstrations(id)).map((d) => d.at));
  return out;
}
export async function studioDemonstrations(studioId: string): Promise<Demonstration[]> {
  const [ev, versions, carries] = await Promise.all([listEvidence(studioId), listDefs(studioId), listCarries(studioId)]);
  return demonstrationHistory(versions, ev, carries);
}

/**
 * Focus records for Observatory: every focus interval (with corrections applied), which of them
 * are settled, and which sessions are still running or awaiting review.
 */
export async function focusFacts(now: number): Promise<{ all: Interval[]; settled: Interval[]; running: Set<string>; awaiting: Set<string>; sessions: Session[] }> {
  const st = await settledState(now);
  const running = new Set(st.sessions.filter((x) => x.endedAt === null).map((x) => x.id));
  return { all: st.focus, settled: st.baseline, running, awaiting: st.pending, sessions: st.sessions };
}

/** Settled focus intervals (finished, reviewed) and off periods: the only facts rewards may use. */
export async function rewardFacts(): Promise<{ settled: Interval[]; off: OffPeriod[] }> {
  const st = await settledState(Date.now());
  return { settled: st.baseline, off: st.off };
}

// ---------- Ascension ----------

/** Attributes, seeding the five starters (stable ids) the first time. */
export async function listAttributes(): Promise<Attribute[]> {
  const now = Date.now();
  const have = await db.select<{ n: number }>('SELECT count(*) AS n FROM asc_attribute');
  if (!have[0]!.n) {
    await db.tx(STARTER_ATTRIBUTES.flatMap((name, i) => {
      const id = attributeId(name);
      const f = { name, position: i, retired: 0, created_at: now, updated_at: now, deleted: 0 };
      return [{ sql: 'INSERT OR IGNORE INTO asc_attribute (id, name, position, retired, created_at, updated_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('asc_attribute', id, f)];
    }));
  }
  return (await db.select<{ id: string; name: string; position: number; retired: number }>('SELECT id, name, position, retired FROM asc_attribute WHERE deleted = 0 ORDER BY position, name'))
    .map((r) => ({ id: r.id, name: r.name, position: r.position, retired: r.retired === 1 }));
}
/** Rename (guarded on the name shown) or create an attribute. An id never changes, so history stays addressable. */
export async function saveAttribute(a: { id?: string; name: string; before?: string }): Promise<boolean> {
  const now = Date.now();
  const name = a.name.trim();
  if (a.id) return db.tx([{ sql: 'UPDATE asc_attribute SET name = ?, updated_at = ? WHERE id = ? AND name = ?', bind: [name, now, a.id, a.before ?? ''] }, outbox('asc_attribute', a.id, { name, updated_at: now })], true);
  const id = newId();
  const pos = (await db.select<{ p: number }>('SELECT coalesce(max(position), -1) + 1 AS p FROM asc_attribute'))[0]!.p;
  const f = { name, position: pos, retired: 0, created_at: now, updated_at: now, deleted: 0 };
  return db.tx([{ sql: 'INSERT INTO asc_attribute (id, name, position, retired, created_at, updated_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('asc_attribute', id, f)], true);
}
/** Retire from new mappings (or bring back). Its history and units stay. */
export async function setAttributeRetired(id: string, retired: boolean): Promise<void> {
  const now = Date.now();
  await db.tx([{ sql: 'UPDATE asc_attribute SET retired = ?, updated_at = ? WHERE id = ?', bind: [retired ? 1 : 0, now, id] }, outbox('asc_attribute', id, { retired: retired ? 1 : 0, updated_at: now })]);
}
export async function listMappings(): Promise<Mapping[]> {
  return (await db.select<{ id: string; family: Family; scope: string | null; shares: string; effective_from: number }>('SELECT id, family, scope, shares, effective_from FROM asc_mapping ORDER BY effective_from'))
    .map((r) => ({ id: r.id, family: r.family, scope: r.scope, shares: JSON.parse(r.shares) as Record<string, number>, effectiveFrom: r.effective_from }));
}
/** Save new mapping versions, effective from now (changes apply going forward). Empty shares unmap a source. */
export async function saveMappings(list: Array<{ family: Family; scope: string | null; shares: Record<string, number> }>): Promise<void> {
  const now = Date.now();
  await db.tx(list.flatMap((m) => {
    const id = newId();
    const f = { family: m.family, scope: m.scope, shares: JSON.stringify(m.shares), effective_from: now, created_at: now };
    return [{ sql: 'INSERT INTO asc_mapping (id, family, scope, shares, effective_from, created_at) VALUES (?, ?, ?, ?, ?, ?)', bind: [id, f.family, f.scope, f.shares, f.effective_from, f.created_at] }, outbox('asc_mapping', id, f)];
  }));
}

/** Every eligible source event for Ascension, from the same settled facts as XP. */
export async function ascensionSources(now: number): Promise<{ events: SourceEvent[]; off: OffPeriod[]; running: boolean; names: Map<string, string> }> {
  const st = await settledState(now);
  const acts = await listActivities(true);
  const names = new Map<string, string>(acts.map((a) => [a.id, a.name]));
  const spans = eligibleSpans(st.baseline, st.off, now);
  const topics = new Map((await listSnapshots()).flatMap((sn) => parseTab(sn.subject, sn.rows).topics).map((t) => [t.id, `${t.ref} ${t.name}`.trim()]));
  const reviews = (await db.select<{ topic_id: string; subject: string; at: number }>('SELECT topic_id, subject, at FROM academy_review')).map((r) => ({ topicId: r.topic_id, subject: r.subject, at: r.at, name: topics.get(r.topic_id) }));
  const studios = await db.select<{ id: string; name: string }>('SELECT id, name FROM studio');
  const demos = (await Promise.all(studios.map(async (s) => (await studioDemonstrations(s.id)).map((d) => ({ studioId: s.id, studioName: s.name, skill: d.skill, name: d.name, at: d.at }))))).flat();
  for (const s of studios) names.set(s.id, s.name);
  const items = await db.select<{ id: string; title: string; type: string }>('SELECT id, title, type FROM athena_item');
  for (const i of items) names.set(i.id, i.title);
  const events = [
    ...sanctuaryEvents(spans, (id) => names.get(id) ?? 'Activity'),
    ...academyEvents(reviews),
    ...forgeEvents(demos),
    ...athenaEvents((await readingHistory()).map((h) => ({ itemId: h.itemId, observedAt: h.observedAt, status: h.status })), new Map(items.map((i) => [i.id, i])))
  ];
  const running = st.sessions.some((x) => x.endedAt === null) || st.pending.size > 0;
  return { events, off: st.off, running, names };
}

// ---------- Chronos ----------

export type BlockSource = { topicId?: string; topicName?: string; subject?: string; skill?: string; skillName?: string; studioId?: string; why?: string };
export type Remote = { calendarId: string; calendarName: string; eventId: string | null; etag: string | null; publishedAt: number | null; state: 'published' | 'unconfirmed' | 'removed'; sent?: { title: string; start: number; end: number } };
export type Block = {
  id: string; activityId: string | null; title: string; source: BlockSource; intentionId: string | null; startAt: number; endAt: number; timing: Timing; note: string;
  remote: Remote | null; version: number; createdAt: number; updatedAt: number;
};
type BlockRow = { id: string; activity_id: string | null; title: string; source: string; intention_id: string | null; start_at: number; end_at: number; timing: string; note: string; remote: string | null; version: number; created_at: number; updated_at: number };
const toBlock = (r: BlockRow): Block => ({ id: r.id, activityId: r.activity_id, title: r.title, source: JSON.parse(r.source), intentionId: r.intention_id, startAt: r.start_at, endAt: r.end_at, timing: JSON.parse(r.timing), note: r.note, remote: r.remote ? JSON.parse(r.remote) : null, version: r.version, createdAt: r.created_at, updatedAt: r.updated_at });

/** Plans overlapping [from, to). */
export async function listBlocks(from: number, to: number): Promise<Block[]> {
  return (await db.select<BlockRow>('SELECT * FROM chronos_block WHERE deleted = 0 AND start_at < ? AND end_at > ? ORDER BY start_at', [to, from])).map(toBlock);
}
export async function getBlock(id: string): Promise<Block | null> {
  const r = (await db.select<BlockRow>('SELECT * FROM chronos_block WHERE id = ? AND deleted = 0', [id]))[0];
  return r ? toBlock(r) : null;
}
export type SaveBlock = Omit<Block, 'remote' | 'version' | 'createdAt' | 'updatedAt'>;
/** Create, or update guarded on the version the editor started from. Returns false if another window changed it. */
export async function saveBlock(b: SaveBlock, baseVersion: number | null): Promise<boolean> {
  const now = Date.now();
  const f = { activity_id: b.activityId, title: b.title.trim(), source: JSON.stringify(b.source), intention_id: b.intentionId, start_at: b.startAt, end_at: b.endAt, timing: JSON.stringify(b.timing), note: b.note, updated_at: now };
  if (baseVersion === null) {
    const all = { ...f, version: 1, created_at: now, deleted: 0 };
    return db.tx([{ sql: `INSERT INTO chronos_block (id, ${Object.keys(all).join(', ')}) VALUES (?${', ?'.repeat(Object.keys(all).length)})`, bind: [b.id, ...Object.values(all)] as Array<string | number | null> }, outbox('chronos_block', b.id, all)], true);
  }
  return db.tx([
    { sql: `UPDATE chronos_block SET ${Object.keys(f).map((k) => `${k} = ?`).join(', ')}, version = version + 1 WHERE id = ? AND version = ? AND deleted = 0`, bind: [...Object.values(f), b.id, baseVersion] as Array<string | number | null> },
    outbox('chronos_block', b.id, { ...f, version: baseVersion + 1 })
  ], true);
}
export async function setBlockRemote(id: string, remote: Remote | null): Promise<void> {
  const now = Date.now();
  await db.tx([{ sql: 'UPDATE chronos_block SET remote = ?, updated_at = ? WHERE id = ?', bind: [remote ? JSON.stringify(remote) : null, now, id] }, outbox('chronos_block', id, { remote: remote ? JSON.stringify(remote) : null, updated_at: now })]);
}
export async function deleteBlock(id: string): Promise<void> {
  const now = Date.now();
  await db.tx([
    { sql: 'UPDATE chronos_block SET deleted = 1, updated_at = ? WHERE id = ?', bind: [now, id] }, outbox('chronos_block', id, { deleted: 1, updated_at: now }, true),
    { sql: 'DELETE FROM chronos_link WHERE block_id = ?', bind: [id] }
  ]);
}
/** session id -> block id */
export async function blockLinks(): Promise<Map<string, string>> {
  return new Map((await db.select<{ session_id: string; block_id: string }>('SELECT session_id, block_id FROM chronos_link')).map((r) => [r.session_id, r.block_id]));
}
/** Link a session to one plan (a session belongs to at most one plan), or unlink it. */
export async function linkSession(sessionId: string, blockId: string | null): Promise<void> {
  const now = Date.now();
  await db.tx(blockId
    ? [{ sql: 'INSERT INTO chronos_link (session_id, block_id, created_at) VALUES (?, ?, ?) ON CONFLICT (session_id) DO UPDATE SET block_id = excluded.block_id', bind: [sessionId, blockId, now] }, outbox('chronos_link', sessionId, { block_id: blockId, created_at: now })]
    : [{ sql: 'DELETE FROM chronos_link WHERE session_id = ?', bind: [sessionId] }, outbox('chronos_link', sessionId, {}, true)]);
}
/** Settled focus facts for planned-against-actual (the same ones XP uses), sessions and which are still settling. */
export async function chronosFacts(now: number): Promise<{ spans: FocusSpan[]; sessions: Session[]; awaiting: Set<string> }> {
  const st = await settledState(now);
  const spans = focusSpans(st.baseline.filter((i) => i.phase === 'focus'), 0, now + 1, now);
  const awaiting = new Set([...st.sessions.filter((x) => x.endedAt === null).map((x) => x.id), ...st.pending]);
  return { spans, sessions: st.sessions, awaiting };
}

// ---------- Mission Control ----------

type GoalRow = { id: string; title: string; horizon: string; outcome: string; position: number };
export async function listGoals(): Promise<Goal[]> {
  return db.select<GoalRow>('SELECT id, title, horizon, outcome, position FROM mc_goal WHERE deleted = 0 ORDER BY position, created_at');
}
export async function saveGoal(g: { id: string; title: string; horizon: string; outcome: string }, isNew: boolean): Promise<void> {
  const now = Date.now();
  if (isNew) {
    const [{ n }] = (await db.select<{ n: number }>('SELECT coalesce(max(position), 0) AS n FROM mc_goal')) as [{ n: number }];
    const f = { title: g.title.trim(), horizon: g.horizon.trim(), outcome: g.outcome.trim(), position: n + 1, created_at: now, updated_at: now, deleted: 0 };
    await db.tx([{ sql: `INSERT INTO mc_goal (id, ${Object.keys(f).join(', ')}) VALUES (?, ${Object.keys(f).map(() => '?').join(', ')})`, bind: [g.id, ...Object.values(f)] }, outbox('mc_goal', g.id, f)]);
  } else {
    const f = { title: g.title.trim(), horizon: g.horizon.trim(), outcome: g.outcome.trim(), updated_at: now };
    await db.tx([{ sql: 'UPDATE mc_goal SET title = ?, horizon = ?, outcome = ?, updated_at = ? WHERE id = ?', bind: [...Object.values(f), g.id] }, outbox('mc_goal', g.id, f)]);
  }
}
/** Delete a goal with its milestones; plan items that pointed at them keep their text. */
export async function deleteGoal(id: string): Promise<void> {
  const now = Date.now();
  const ms = await db.select<{ id: string }>('SELECT id FROM mc_milestone WHERE goal_id = ? AND deleted = 0', [id]);
  await db.tx([
    { sql: 'UPDATE mc_goal SET deleted = 1, updated_at = ? WHERE id = ?', bind: [now, id] }, outbox('mc_goal', id, { deleted: 1, updated_at: now }, true),
    ...ms.flatMap((m) => [{ sql: 'UPDATE mc_milestone SET deleted = 1, updated_at = ? WHERE id = ?', bind: [now, m.id] }, outbox('mc_milestone', m.id, { deleted: 1, updated_at: now }, true)])
  ]);
}

export async function listMilestones(): Promise<Milestone[]> {
  return (await db.select<{ id: string; goal_id: string; position: number; title: string; source: string }>('SELECT id, goal_id, position, title, source FROM mc_milestone WHERE deleted = 0 ORDER BY position, created_at'))
    .map((r) => ({ id: r.id, goalId: r.goal_id, position: r.position, title: r.title, source: JSON.parse(r.source) as MilestoneSource }));
}
export async function saveMilestone(m: { id: string; goalId: string; title: string; source: MilestoneSource }, isNew: boolean): Promise<void> {
  const now = Date.now();
  if (isNew) {
    const [{ n }] = (await db.select<{ n: number }>('SELECT coalesce(max(position), 0) AS n FROM mc_milestone WHERE goal_id = ?', [m.goalId])) as [{ n: number }];
    const f = { goal_id: m.goalId, position: n + 1, title: m.title.trim(), source: JSON.stringify(m.source), created_at: now, updated_at: now, deleted: 0 };
    await db.tx([{ sql: `INSERT INTO mc_milestone (id, ${Object.keys(f).join(', ')}) VALUES (?, ${Object.keys(f).map(() => '?').join(', ')})`, bind: [m.id, ...Object.values(f)] }, outbox('mc_milestone', m.id, f)]);
  } else {
    const f = { title: m.title.trim(), source: JSON.stringify(m.source), updated_at: now };
    await db.tx([{ sql: 'UPDATE mc_milestone SET title = ?, source = ?, updated_at = ? WHERE id = ?', bind: [...Object.values(f), m.id] }, outbox('mc_milestone', m.id, f)]);
  }
}
export async function deleteMilestone(id: string): Promise<void> {
  const now = Date.now();
  await db.tx([{ sql: 'UPDATE mc_milestone SET deleted = 1, updated_at = ? WHERE id = ?', bind: [now, id] }, outbox('mc_milestone', id, { deleted: 1, updated_at: now }, true)]);
}
/** Write new positions (reordering is presentation only). */
export async function reposition(table: 'mc_goal' | 'mc_milestone' | 'mc_priority', moves: Array<{ id: string; position: number }>): Promise<void> {
  const now = Date.now();
  await db.tx(moves.flatMap((m) => [{ sql: `UPDATE ${table} SET position = ?, updated_at = ? WHERE id = ?`, bind: [m.position, now, m.id] }, outbox(table, m.id, { position: m.position, updated_at: now })]));
}

export type Intention = { id: string; week: string; milestoneId: string | null; title: string };
export async function listIntentions(week: string): Promise<Intention[]> {
  return (await db.select<{ id: string; week: string; milestone_id: string | null; title: string }>('SELECT id, week, milestone_id, title FROM mc_intention WHERE week = ? AND deleted = 0 ORDER BY created_at', [week]))
    .map((r) => ({ id: r.id, week: r.week, milestoneId: r.milestone_id, title: r.title }));
}
export async function addIntention(id: string, week: string, title: string, milestoneId: string | null): Promise<void> {
  const now = Date.now();
  const f = { week, milestone_id: milestoneId, title: title.trim(), created_at: now, updated_at: now, deleted: 0 };
  await db.tx([{ sql: 'INSERT OR IGNORE INTO mc_intention (id, week, milestone_id, title, created_at, updated_at, deleted) VALUES (?, ?, ?, ?, ?, ?, ?)', bind: [id, ...Object.values(f)] }, outbox('mc_intention', id, f)]);
}
export async function deleteIntention(id: string): Promise<void> {
  const now = Date.now();
  await db.tx([{ sql: 'UPDATE mc_intention SET deleted = 1, updated_at = ? WHERE id = ?', bind: [now, id] }, outbox('mc_intention', id, { deleted: 1, updated_at: now }, true)]);
}

/** Priorities from `since` (a learning-day key) on, so today's list and earlier open items can be shown. */
export async function listPriorities(since: string): Promise<Priority[]> {
  return (await db.select<{ id: string; day: string; position: number; title: string; origin: string; status: PriorityStatus; deferred_to: string | null }>(
    'SELECT id, day, position, title, origin, status, deferred_to FROM mc_priority WHERE day >= ? AND deleted = 0 ORDER BY day, position', [since]
  )).map((r) => ({ id: r.id, day: r.day, position: r.position, title: r.title, origin: JSON.parse(r.origin) as PriorityOrigin, status: r.status, deferredTo: r.deferred_to }));
}
/**
 * Put an action on a day's list. With three already, `replace` names the one it takes the place
 * of (removed from the list). The guard keeps two windows from making a fourth.
 */
export async function addPriority(id: string, day: string, title: string, origin: PriorityOrigin, replace: string | null): Promise<boolean> {
  const now = Date.now();
  const stmts: Stmt[] = [];
  if (replace) stmts.push({ sql: 'UPDATE mc_priority SET deleted = 1, updated_at = ? WHERE id = ? AND deleted = 0', bind: [now, replace], must: true }, outbox('mc_priority', replace, { deleted: 1, updated_at: now }, true));
  const f = { day, title: title.trim(), origin: JSON.stringify(origin), status: 'open', deferred_to: null, created_at: now, updated_at: now, deleted: 0 };
  stmts.push(
    {
      sql: `INSERT INTO mc_priority (id, day, position, title, origin, status, deferred_to, created_at, updated_at, deleted)
            SELECT ?, ?, coalesce((SELECT max(position) FROM mc_priority WHERE day = ? AND deleted = 0 AND status <> 'deferred'), 0) + 1, ?, ?, ?, ?, ?, ?, ?
            WHERE (SELECT count(*) FROM mc_priority WHERE day = ? AND deleted = 0 AND status <> 'deferred') < ${TOP}`,
      bind: [id, day, day, f.title, f.origin, f.status, f.deferred_to, now, now, 0, day], must: true
    },
    outbox('mc_priority', id, f)
  );
  return db.tx(stmts);
}
/**
 * Move an open priority to another day in one transaction (review of PRs 29-34): the copy on the
 * target day and closing the original happen together or not at all. The copy's id is derived
 * from the original and the day, so a retry or a second window can never add it twice, and the
 * target day's limit of three still holds. Returns false when nothing changed.
 */
export async function transferPriority(p: Priority, to: string): Promise<boolean> {
  const now = Date.now();
  const id = derivedId('mc-transfer', p.id, to);
  const f = { day: to, title: p.title, origin: JSON.stringify(p.origin), status: 'open', deferred_to: null, created_at: now, updated_at: now, deleted: 0 };
  return db.tx([
    { sql: "UPDATE mc_priority SET status = 'deferred', deferred_to = ?, updated_at = ? WHERE id = ? AND status = 'open' AND deleted = 0", bind: [to, now, p.id], must: true },
    outbox('mc_priority', p.id, { status: 'deferred', deferred_to: to, updated_at: now }),
    {
      sql: `INSERT INTO mc_priority (id, day, position, title, origin, status, deferred_to, created_at, updated_at, deleted)
            SELECT ?, ?, coalesce((SELECT max(position) FROM mc_priority WHERE day = ? AND deleted = 0 AND status <> 'deferred'), 0) + 1, ?, ?, 'open', NULL, ?, ?, 0
            WHERE (SELECT count(*) FROM mc_priority WHERE day = ? AND deleted = 0 AND status <> 'deferred') < ${TOP} AND NOT EXISTS (SELECT 1 FROM mc_priority WHERE id = ?)`,
      bind: [id, to, to, f.title, f.origin, now, now, to, id], must: true
    },
    outbox('mc_priority', id, f)
  ]);
}
export async function setPriorityStatus(p: Priority, status: PriorityStatus, deferredTo: string | null = null): Promise<void> {
  const now = Date.now();
  const stmts: Stmt[] = [{ sql: 'UPDATE mc_priority SET status = ?, deferred_to = ?, updated_at = ? WHERE id = ?', bind: [status, deferredTo, now, p.id] }, outbox('mc_priority', p.id, { status, deferred_to: deferredTo, updated_at: now })];
  await db.tx(stmts);
}
export async function removePriority(id: string): Promise<void> {
  const now = Date.now();
  await db.tx([{ sql: 'UPDATE mc_priority SET deleted = 1, updated_at = ? WHERE id = ?', bind: [now, id] }, outbox('mc_priority', id, { deleted: 1, updated_at: now }, true)]);
}

// ---------- Rhythm ----------

type PlanRow = { routine_id: string; effective_from: string; name: string; part: RoutinePart; weekdays: string; steps: string; retired: number };
export async function listPlans(): Promise<RoutinePlan[]> {
  return (await db.select<PlanRow>('SELECT routine_id, effective_from, name, part, weekdays, steps, retired FROM rhythm_plan ORDER BY effective_from'))
    .map((r) => ({ routineId: r.routine_id, effectiveFrom: r.effective_from, name: r.name, part: r.part, weekdays: JSON.parse(r.weekdays) as number[], steps: JSON.parse(r.steps) as RoutineStep[], retired: r.retired === 1 }));
}
/** Save a routine's plan from `effectiveFrom` forward; earlier days keep the plan they had. */
export async function savePlan(p: RoutinePlan): Promise<void> {
  const id = derivedId('rhythm-plan', p.routineId, p.effectiveFrom);
  const f = { routine_id: p.routineId, effective_from: p.effectiveFrom, name: p.name.trim(), part: p.part, weekdays: JSON.stringify([...p.weekdays].sort()), steps: JSON.stringify(p.steps), retired: p.retired ? 1 : 0, created_at: Date.now() };
  await db.tx([
    { sql: `INSERT INTO rhythm_plan (id, ${Object.keys(f).join(', ')}) VALUES (?, ${Object.keys(f).map(() => '?').join(', ')}) ON CONFLICT (id) DO UPDATE SET name = excluded.name, part = excluded.part, weekdays = excluded.weekdays, steps = excluded.steps, retired = excluded.retired`, bind: [id, ...Object.values(f)] },
    outbox('rhythm_plan', id, f)
  ]);
}
/** Dan's check-ins on a day: one record per step and day, however often it is saved. */
export async function rhythmChecks(day: string): Promise<Set<string>> {
  return new Set((await db.select<{ routine_id: string; step_key: string }>('SELECT routine_id, step_key FROM rhythm_check WHERE day = ? AND deleted = 0', [day])).map((r) => `${r.routine_id}/${r.step_key}`));
}
export async function setCheck(routineId: string, stepKey: string, day: string, done: boolean): Promise<void> {
  const id = derivedId('rhythm-check', routineId, stepKey, day);
  const now = Date.now();
  const f = { routine_id: routineId, step_key: stepKey, day, created_at: now, deleted: done ? 0 : 1 };
  await db.tx([
    { sql: 'INSERT INTO rhythm_check (id, routine_id, step_key, day, created_at, deleted) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET deleted = excluded.deleted', bind: [id, ...Object.values(f)] },
    outbox('rhythm_check', id, f, !done)
  ]);
}
export async function listSleep(): Promise<SleepEntry[]> {
  return db.select<SleepEntry>('SELECT id, kind, at FROM rhythm_sleep WHERE deleted = 0 ORDER BY at');
}
export async function saveSleep(e: SleepEntry): Promise<void> {
  const now = Date.now();
  const f = { kind: e.kind, at: e.at, created_at: now, updated_at: now, deleted: 0 };
  await db.tx([
    { sql: 'INSERT INTO rhythm_sleep (id, kind, at, created_at, updated_at, deleted) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET kind = excluded.kind, at = excluded.at, updated_at = excluded.updated_at, deleted = 0', bind: [e.id, ...Object.values(f)] },
    outbox('rhythm_sleep', e.id, f)
  ]);
}
export async function deleteSleep(id: string): Promise<void> {
  const now = Date.now();
  await db.tx([{ sql: 'UPDATE rhythm_sleep SET deleted = 1, updated_at = ? WHERE id = ?', bind: [now, id] }, outbox('rhythm_sleep', id, { deleted: 1, updated_at: now }, true)]);
}
export async function restDays(): Promise<Set<string>> {
  return new Set((await db.select<{ day: string }>('SELECT day FROM rhythm_rest WHERE rest = 1')).map((r) => r.day));
}
export async function setRest(day: string, rest: boolean): Promise<void> {
  const now = Date.now();
  await db.tx([
    { sql: 'INSERT INTO rhythm_rest (day, rest, updated_at) VALUES (?, ?, ?) ON CONFLICT (day) DO UPDATE SET rest = excluded.rest, updated_at = excluded.updated_at', bind: [day, rest ? 1 : 0, now] },
    outbox('rhythm_rest', day, { rest: rest ? 1 : 0, updated_at: now })
  ]);
}
/** Settled, allocated credited focus spans (as Sanctuary credits them) and the running timer's activity. */
export async function rhythmFacts(now: number): Promise<{ spans: FocusSpan[]; running: string | null }> {
  const st = await settledState(now);
  const spans = allocate(focusSpans(st.baseline.filter((i) => i.phase === 'focus'), 0, now + 1, now));
  const open = await openSession();
  const cur = open.intervals.filter((i) => i.endAt === null).pop();
  return { spans, running: open.session ? (cur?.activityId ?? null) : null };
}
/** Every check-in day, for Recent days. */
export async function checkDays(from: string): Promise<Map<string, Set<string>>> {
  const out = new Map<string, Set<string>>();
  for (const r of await db.select<{ day: string; routine_id: string; step_key: string }>('SELECT day, routine_id, step_key FROM rhythm_check WHERE day >= ? AND deleted = 0', [from])) {
    out.set(r.day, (out.get(r.day) ?? new Set()).add(`${r.routine_id}/${r.step_key}`));
  }
  return out;
}

// ---------- Bushido ----------
// Nothing here calls recomputeXp: Bushido earns no XP, quest, streak or attribute growth.

export async function listPrinciples(): Promise<Principle[]> {
  return (await db.select<{ id: string; name: string; sentence: string; archived: number }>('SELECT id, name, sentence, archived FROM bushido_principle ORDER BY created_at'))
    .map((r) => ({ id: r.id, name: r.name, sentence: r.sentence, archived: r.archived === 1 }));
}
export async function savePrinciple(p: Principle): Promise<void> {
  const now = Date.now();
  const f = { name: p.name.trim(), sentence: p.sentence.trim(), archived: p.archived ? 1 : 0, created_at: now, updated_at: now };
  await db.tx([
    { sql: 'INSERT INTO bushido_principle (id, name, sentence, archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET name = excluded.name, sentence = excluded.sentence, archived = excluded.archived, updated_at = excluded.updated_at', bind: [p.id, ...Object.values(f)] },
    outbox('bushido_principle', p.id, { name: f.name, sentence: f.sentence, archived: f.archived, updated_at: now })
  ]);
}

type CommitmentRow = { id: string; action: string; principle_id: string | null; review_on: string | null; ref: string | null; status: CommitmentStatus; history: string; version: number; created_at: number };
export async function listCommitments(): Promise<Commitment[]> {
  return (await db.select<CommitmentRow>('SELECT id, action, principle_id, review_on, ref, status, history, version, created_at FROM bushido_commitment WHERE deleted = 0 ORDER BY created_at DESC'))
    .map((r) => ({ id: r.id, action: r.action, principleId: r.principle_id, reviewOn: r.review_on, ref: r.ref ? (JSON.parse(r.ref) as RecordRef) : null, status: r.status, history: JSON.parse(r.history) as CommitmentEvent[], version: r.version, createdAt: r.created_at }));
}
export async function createCommitment(c: { id: string; action: string; principleId: string | null; reviewOn: string | null; ref: RecordRef | null }): Promise<void> {
  const now = Date.now();
  const f = { action: c.action.trim(), principle_id: c.principleId, review_on: c.reviewOn, ref: c.ref ? JSON.stringify(c.ref) : null, status: 'open', history: JSON.stringify([{ at: now, what: 'created', action: c.action.trim(), reviewOn: c.reviewOn }]), version: 1, created_at: now, updated_at: now, deleted: 0 };
  // The id is made when the form opens, so a retried save creates one commitment.
  await db.tx([{ sql: `INSERT OR IGNORE INTO bushido_commitment (id, ${Object.keys(f).join(', ')}) VALUES (?, ${Object.keys(f).map(() => '?').join(', ')})`, bind: [c.id, ...Object.values(f)] }, outbox('bushido_commitment', c.id, f)]);
}
/**
 * Change a commitment, guarded on the version Dan saw: a retry or a second window applies once.
 * Every change appends to its history, so earlier wording and dates stay visible.
 */
export async function updateCommitment(c: Commitment, change: { action?: string; principleId?: string | null; reviewOn?: string | null; ref?: RecordRef | null; status?: CommitmentStatus }, event: CommitmentEvent): Promise<boolean> {
  const now = Date.now();
  const f: Record<string, string | number | null> = { updated_at: now, version: c.version + 1, history: JSON.stringify([...c.history, event]) };
  if (change.action !== undefined) f.action = change.action.trim();
  if (change.principleId !== undefined) f.principle_id = change.principleId;
  if (change.reviewOn !== undefined) f.review_on = change.reviewOn;
  if (change.ref !== undefined) f.ref = change.ref ? JSON.stringify(change.ref) : null;
  if (change.status !== undefined) f.status = change.status;
  return db.tx([
    { sql: `UPDATE bushido_commitment SET ${Object.keys(f).map((k) => `${k} = ?`).join(', ')} WHERE id = ? AND version = ? AND deleted = 0`, bind: [...Object.values(f), c.id, c.version], must: true },
    outbox('bushido_commitment', c.id, f)
  ]);
}
export async function deleteCommitment(id: string): Promise<void> {
  const now = Date.now();
  await db.tx([{ sql: 'UPDATE bushido_commitment SET deleted = 1, updated_at = ? WHERE id = ?', bind: [now, id] }, outbox('bushido_commitment', id, { deleted: 1, updated_at: now }, true)]);
}

type ReflectionRow = { id: string; title: string; body: string; written_on: string; commitment_id: string | null; principle_id: string | null; version: number; updated_at: number };
const toReflection = (r: ReflectionRow): Reflection => ({ id: r.id, title: r.title, body: r.body, writtenOn: r.written_on, commitmentId: r.commitment_id, principleId: r.principle_id, version: r.version, updatedAt: r.updated_at });
export async function listReflections(): Promise<Reflection[]> {
  return (await db.select<ReflectionRow>('SELECT id, title, body, written_on, commitment_id, principle_id, version, updated_at FROM bushido_reflection WHERE deleted = 0 ORDER BY written_on DESC, created_at DESC')).map(toReflection);
}
export async function getReflection(id: string): Promise<Reflection | null> {
  const r = (await db.select<ReflectionRow>('SELECT id, title, body, written_on, commitment_id, principle_id, version, updated_at FROM bushido_reflection WHERE id = ? AND deleted = 0', [id]))[0];
  return r ? toReflection(r) : null;
}
/**
 * Save a reflection. A new one is created once (its id is made when the editor opens); an edit is
 * guarded on the version it started from. Returns the newer saved text when another window saved
 * first, so both can be compared before either replaces the other.
 */
export async function saveReflection(r: Omit<Reflection, 'version' | 'updatedAt'>, baseVersion: number | null): Promise<{ ok: true } | { ok: false; newer: Reflection }> {
  const now = Date.now();
  const f = { title: r.title.trim(), body: r.body, written_on: r.writtenOn, commitment_id: r.commitmentId, principle_id: r.principleId };
  const ok = baseVersion === null
    ? await db.tx([{ sql: `INSERT INTO bushido_reflection (id, title, body, written_on, commitment_id, principle_id, version, created_at, updated_at, deleted) SELECT ?, ?, ?, ?, ?, ?, 1, ?, ?, 0 WHERE NOT EXISTS (SELECT 1 FROM bushido_reflection WHERE id = ?)`, bind: [r.id, ...Object.values(f), now, now, r.id], must: true }, outbox('bushido_reflection', r.id, { ...f, version: 1, created_at: now, updated_at: now, deleted: 0 })])
    : await db.tx([{ sql: 'UPDATE bushido_reflection SET title = ?, body = ?, written_on = ?, commitment_id = ?, principle_id = ?, version = ?, updated_at = ? WHERE id = ? AND version = ? AND deleted = 0', bind: [...Object.values(f), baseVersion + 1, now, r.id, baseVersion], must: true }, outbox('bushido_reflection', r.id, { ...f, version: baseVersion + 1, updated_at: now })]);
  if (ok) return { ok: true };
  const newer = await getReflection(r.id);
  // A create retried after it landed: same text, nothing to compare.
  if (newer && baseVersion === null && newer.body === r.body && newer.title === f.title) return { ok: true };
  return newer ? { ok: false, newer } : { ok: true };
}
export async function deleteReflection(id: string): Promise<void> {
  const now = Date.now();
  await db.tx([{ sql: 'UPDATE bushido_reflection SET deleted = 1, updated_at = ? WHERE id = ?', bind: [now, id] }, outbox('bushido_reflection', id, { deleted: 1, updated_at: now }, true)]);
}
/** Forge pages Dan can link to, and whether a linked one still exists. */
export async function linkablePages(): Promise<Array<{ id: string; title: string; studioId: string; studioName: string }>> {
  return db.select<{ id: string; title: string; studioId: string; studioName: string }>(
    'SELECT p.id, p.title, p.studio_id AS studioId, s.name AS studioName FROM forge_page p JOIN studio s ON s.id = p.studio_id WHERE p.retired = 0 AND s.deleted = 0 ORDER BY s.name, p.title'
  );
}

// ---------- media (images in studio pages) ----------

export type MediaMeta = { id: string; name: string; mime: string; size: number; createdAt: number };

async function sha256(bytes: Uint8Array): Promise<string> {
  const d = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource));
  return Array.from(d, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Store an image and return the name pages should embed. The same bytes under the same name are
 * stored once; a different image whose name is taken gets a free name ("x 1.png") unless
 * `keepExisting` is set (imports), in which case the existing image wins and its name is returned.
 */
export async function saveMedia(name: string, mime: string, bytes: Uint8Array, opts: { keepExisting?: boolean } = {}): Promise<{ name: string; added: boolean }> {
  const hash = await sha256(bytes);
  const same = await db.select<{ name: string; sha256: string }>('SELECT name, sha256 FROM media WHERE name = ? COLLATE NOCASE', [name]);
  if (same[0] && (same[0].sha256 === hash || opts.keepExisting)) return { name: same[0].name, added: false };
  const taken = (await db.select<{ name: string }>('SELECT name FROM media')).map((r) => r.name);
  const finalName = freeName(name, taken);
  await db.tx([{ sql: 'INSERT INTO media (id, name, mime, size, sha256, bytes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', bind: [newId(), finalName, mime, bytes.byteLength, hash, bytes, Date.now()], must: true }]);
  return { name: finalName, added: true };
}

export async function getMedia(name: string): Promise<{ mime: string; bytes: Uint8Array } | null> {
  const r = await db.select<{ mime: string; bytes: Uint8Array }>('SELECT mime, bytes FROM media WHERE name = ? COLLATE NOCASE', [name]);
  return r[0] ?? null;
}

export async function listMedia(): Promise<MediaMeta[]> {
  return (await db.select<{ id: string; name: string; mime: string; size: number; created_at: number }>('SELECT id, name, mime, size, created_at FROM media ORDER BY created_at'))
    .map((r) => ({ id: r.id, name: r.name, mime: r.mime, size: r.size, createdAt: r.created_at }));
}

/** Images no studio page embeds, including retired pages. */
export async function unusedMedia(): Promise<MediaMeta[]> {
  // Retired pages count too: an Undo can bring them back.
  const bodies = (await db.select<{ body: string }>('SELECT body FROM forge_page')).map((r) => r.body);
  const used = usedImages(bodies);
  return (await listMedia()).filter((m) => !used.has(m.name.toLowerCase()));
}

/** Delete images by id, re-checking each is still unused at the moment of deletion. */
export async function deleteUnusedMedia(ids: string[]): Promise<number> {
  const still = new Set((await unusedMedia()).map((m) => m.id));
  const go = ids.filter((id) => still.has(id));
  if (go.length) await db.tx(go.map((id) => ({ sql: 'DELETE FROM media WHERE id = ?', bind: [id] })));
  return go.length;
}

// ---------- athlete ----------

type TestRow = { id: string; name: string; kind: TestKind; unit: string; out_of: number | null; better: 'higher' | 'lower'; protocol: string; archived: number; created_at: number };
const toTest = (r: TestRow): AthleteTest => ({ id: r.id, name: r.name, kind: r.kind, unit: r.unit, outOf: r.out_of, better: r.better, protocol: r.protocol, archived: r.archived === 1, createdAt: r.created_at });

export async function listTests(): Promise<AthleteTest[]> {
  return (await db.select<TestRow>('SELECT * FROM athlete_test ORDER BY archived, created_at')).map(toTest);
}
export async function saveTest(t: Omit<AthleteTest, 'id' | 'createdAt' | 'archived'> & { id?: string }): Promise<string> {
  const name = t.name.trim();
  if (!name) throw new Error('Give the test a name.');
  if (t.id) {
    // Kind, unit and scale are fixed once results exist, so records never mix incompatible results.
    const [{ n }] = (await db.select<{ n: number }>('SELECT count(*) AS n FROM athlete_result WHERE test_id = ? AND deleted = 0', [t.id])) as [{ n: number }];
    const [cur] = await db.select<TestRow>('SELECT * FROM athlete_test WHERE id = ?', [t.id]);
    if (n && cur && (cur.kind !== t.kind || cur.unit !== t.unit || cur.out_of !== t.outOf || cur.better !== t.better)) throw new Error('This test already has results, so its kind, unit and scale stay as they are. Add a new test for a different measure.');
    await db.tx([{ sql: 'UPDATE athlete_test SET name = ?, kind = ?, unit = ?, out_of = ?, better = ?, protocol = ? WHERE id = ?', bind: [name, t.kind, t.unit, t.outOf, t.better, t.protocol, t.id], must: true }]);
    return t.id;
  }
  const id = newId();
  await db.tx([{ sql: 'INSERT INTO athlete_test (id, name, kind, unit, out_of, better, protocol, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', bind: [id, name, t.kind, t.unit, t.outOf, t.better, t.protocol, Date.now()] }]);
  return id;
}
export async function archiveTest(id: string, archived: boolean): Promise<void> {
  await db.tx([{ sql: 'UPDATE athlete_test SET archived = ? WHERE id = ?', bind: [archived ? 1 : 0, id], must: true }]);
}
/** Delete a test only when it has no results; otherwise archive it. */
export async function deleteTest(id: string): Promise<boolean> {
  return db.tx([
    { sql: 'DELETE FROM athlete_result WHERE test_id = ? AND deleted = 1', bind: [id] },
    { sql: 'DELETE FROM athlete_test WHERE id = ? AND NOT EXISTS (SELECT 1 FROM athlete_result WHERE test_id = ?)', bind: [id, id], must: true }
  ], true).catch(() => false);
}

export async function listResults(): Promise<AthleteResult[]> {
  return (await db.select<{ id: string; test_id: string; on_date: string; value: number; context: string; created_at: number }>('SELECT * FROM athlete_result WHERE deleted = 0 ORDER BY on_date, created_at'))
    .map((r) => ({ id: r.id, testId: r.test_id, on: r.on_date, value: r.value, context: r.context, createdAt: r.created_at }));
}
export async function saveResult(r: { id?: string; testId: string; on: string; value: number; context: string }): Promise<void> {
  if (r.id) await db.tx([{ sql: 'UPDATE athlete_result SET on_date = ?, value = ?, context = ? WHERE id = ? AND deleted = 0', bind: [r.on, r.value, r.context.trim(), r.id], must: true }]);
  else await db.tx([{ sql: 'INSERT INTO athlete_result (id, test_id, on_date, value, context, created_at) VALUES (?, ?, ?, ?, ?, ?)', bind: [newId(), r.testId, r.on, r.value, r.context.trim(), Date.now()] }]);
}
export async function deleteResult(id: string): Promise<void> {
  await db.tx([{ sql: 'UPDATE athlete_result SET deleted = 1 WHERE id = ?', bind: [id], must: true }]);
}

export async function listRecovery(): Promise<RecoveryEntry[]> {
  return (await db.select<{ id: string; on_date: string; kind: RecoveryKind; text: string; created_at: number }>('SELECT * FROM athlete_recovery WHERE deleted = 0 ORDER BY on_date DESC, created_at DESC'))
    .map((r) => ({ id: r.id, on: r.on_date, kind: r.kind, text: r.text, createdAt: r.created_at }));
}
export async function saveRecovery(e: { on: string; kind: RecoveryKind; text: string }): Promise<void> {
  if (!e.text.trim()) throw new Error('Write what you noticed.');
  await db.tx([{ sql: 'INSERT INTO athlete_recovery (id, on_date, kind, text, created_at) VALUES (?, ?, ?, ?, ?)', bind: [newId(), e.on, e.kind, e.text.trim(), Date.now()] }]);
}
export async function deleteRecovery(id: string): Promise<void> {
  await db.tx([{ sql: 'UPDATE athlete_recovery SET deleted = 1 WHERE id = ?', bind: [id], must: true }]);
}

// ---------- cortex ----------

type CortexRow = { id: string; title: string; body: string; aliases: string; version: number; created_at: number; updated_at: number };
const toCortex = (r: CortexRow): CortexNote => ({ id: r.id, title: r.title, body: r.body, aliases: JSON.parse(r.aliases) as string[], version: r.version, createdAt: r.created_at, updatedAt: r.updated_at });

export async function listCortexNotes(): Promise<CortexNote[]> {
  return (await db.select<CortexRow>('SELECT * FROM cortex_note WHERE retired = 0 ORDER BY lower(title)')).map(toCortex);
}

export type CortexWrite = { ok: true; id: string } | { ok: false; reason: string; current?: CortexNote };

/** New note; from a capture, the capture is marked triaged in the same transaction. */
export async function createCortexNote(title: string, body: string, opts: { aliases?: string[]; fromCapture?: string } = {}): Promise<CortexWrite> {
  const t = title.trim();
  if (!t) return { ok: false, reason: 'Give the note a title.' };
  const taken = titleTaken(t, noteRefs(await listCortexNotes()));
  if (taken) return { ok: false, reason: `“${taken.title}” already uses that name.` };
  const id = newId(), now = Date.now();
  const stmts: Stmt[] = [{ sql: 'INSERT INTO cortex_note (id, title, body, aliases, from_capture, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)', bind: [id, t, body, JSON.stringify(opts.aliases ?? []), opts.fromCapture ?? null, now, now] }];
  if (opts.fromCapture) stmts.push({ sql: 'UPDATE capture SET triaged_at = ?, deleted = 1 WHERE id = ?', bind: [now, opts.fromCapture] }, outbox('capture', opts.fromCapture, { deleted: 1 }, true));
  await db.tx(stmts);
  return { ok: true, id };
}

/**
 * Save a note against the version it was opened at. If another window saved since, nothing is
 * written and the current note comes back so the editor can offer a choice. A rename rewrites links
 * to the old title in every other note, keeping deliberate aliases.
 */
export async function saveCortexNote(base: CortexNote, after: { title: string; body: string }): Promise<CortexWrite> {
  const t = after.title.trim();
  if (!t) return { ok: false, reason: 'Give the note a title.' };
  const all = await listCortexNotes();
  const taken = titleTaken(t, noteRefs(all), base.id);
  if (taken) return { ok: false, reason: `“${taken.title}” already uses that name.` };
  const now = Date.now();
  const stmts: Stmt[] = [{ sql: 'UPDATE cortex_note SET title = ?, body = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ? AND retired = 0', bind: [t, after.body, now, base.id, base.version], must: true }];
  if (t !== base.title) {
    for (const n of all) {
      if (n.id === base.id) continue;
      const body = retarget(n.body, base.title, t);
      if (body !== n.body) stmts.push({ sql: 'UPDATE cortex_note SET body = ?, version = version + 1, updated_at = ? WHERE id = ? AND version = ?', bind: [body, now, n.id, n.version], must: true });
    }
  }
  if (await db.tx(stmts)) return { ok: true, id: base.id };
  const [cur] = await db.select<CortexRow>('SELECT * FROM cortex_note WHERE id = ?', [base.id]);
  return { ok: false, reason: 'This note changed in another window since you opened it.', current: cur ? toCortex(cur) : undefined };
}

/** Remove a note from the vault (kept in the database as retired; links to it show as missing). */
export async function retireCortexNote(id: string): Promise<void> {
  await db.tx([{ sql: 'UPDATE cortex_note SET retired = 1, updated_at = ? WHERE id = ?', bind: [Date.now(), id], must: true }]);
}
export async function restoreCortexNote(id: string): Promise<boolean> {
  const [r] = await db.select<CortexRow>('SELECT * FROM cortex_note WHERE id = ?', [id]);
  if (!r || titleTaken(r.title, noteRefs(await listCortexNotes()))) return false;
  return db.tx([{ sql: 'UPDATE cortex_note SET retired = 0, updated_at = ? WHERE id = ?', bind: [Date.now(), id], must: true }]);
}

/** Add imported notes in one transaction; titles are re-checked so nothing is overwritten. */
export async function importCortexNotes(create: Array<{ title: string; body: string; aliases: string[] }>): Promise<number> {
  const refs = noteRefs(await listCortexNotes());
  const now = Date.now();
  const fresh = create.filter((c) => !titleTaken(c.title, refs));
  if (fresh.length) await db.tx(fresh.map((c) => ({ sql: 'INSERT INTO cortex_note (id, title, body, aliases, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)', bind: [newId(), c.title.trim(), c.body, JSON.stringify(c.aliases), now, now] })));
  return fresh.length;
}
