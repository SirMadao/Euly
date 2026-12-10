// Sanctuary's session engine. Pure functions: every clock and total is derived
// from persisted timestamps, so closing the app, sleep or a second window never
// loses or double-counts time.
import { derivedId, newId } from './ids';
import { clip, totalMs, union, type Span } from './intervals';

export type Mode = 'stopwatch' | 'timer' | 'pomodoro';
export type Phase = 'focus' | 'break';
export type Kind = 'study' | 'practice';

export interface Session {
  id: string;
  activityId: string;
  mode: Mode;
  /** Focus length per block for timer and Pomodoro. */
  focusMs: number | null;
  /** Scheduled break length for Pomodoro. */
  breakMs: number | null;
  startedAt: number;
  endedAt: number | null;
}

export interface Interval {
  id: string;
  sessionId: string;
  /** Credited activity and its kind at the time, kept per interval (review H9). */
  activityId: string;
  kind: Kind;
  phase: Phase;
  /** Pomodoro block number (1-based). Timer and stopwatch use block 1. */
  block: number;
  /** True for a Pomodoro's scheduled break, false for a manual pause. */
  scheduled: boolean;
  startAt: number;
  endAt: number | null;
  deadlineAt: number | null;
}

export type Op =
  | { type: 'insertSession'; session: Session }
  | { type: 'insertInterval'; interval: Interval }
  | { type: 'closeInterval'; id: string; at: number }
  | { type: 'endSession'; id: string; at: number };

export type State =
  | { kind: 'idle' }
  | { kind: 'focusing'; session: Session; block: number; deadlineAt: number | null }
  | { kind: 'paused'; session: Session; block: number; breakStartAt: number }
  | { kind: 'scheduledBreak'; session: Session; block: number; deadlineAt: number }
  | { kind: 'waiting'; session: Session; block: number }
  | { kind: 'complete'; session: Session };

const open = (ivs: Interval[]) => ivs.find((i) => i.endAt === null) ?? null;
const sorted = (ivs: Interval[]) => [...ivs].sort((a, b) => a.startAt - b.startAt);
const lastBlock = (ivs: Interval[]) => ivs.reduce((n, i) => Math.max(n, i.block), 1);

/** Effective end of an interval at time `now`, never past its deadline. */
export function effectiveEnd(i: Interval, now: number): number {
  const end = i.endAt ?? now;
  return i.deadlineAt !== null ? Math.min(end, i.deadlineAt) : end;
}

/**
 * Apply every deadline that has passed by `now`. Returns the ops to persist.
 * Ids are deterministic, so two windows reconciling at once produce the same rows.
 */
export function reconcile(session: Session, intervals: Interval[], now: number): Op[] {
  const ops: Op[] = [];
  if (session.endedAt !== null) return ops;
  let ivs = sorted(intervals);
  for (let guard = 0; guard < 4; guard++) {
    const cur = open(ivs);
    if (!cur || cur.deadlineAt === null || now < cur.deadlineAt) break;
    const at = cur.deadlineAt;
    ops.push({ type: 'closeInterval', id: cur.id, at });
    ivs = ivs.map((i) => (i.id === cur.id ? { ...i, endAt: at } : i));
    if (cur.phase === 'focus' && session.mode === 'timer') {
      ops.push({ type: 'endSession', id: session.id, at });
      break;
    }
    if (cur.phase === 'focus' && session.mode === 'pomodoro' && session.breakMs) {
      const brk: Interval = {
        id: derivedId('scheduled-break', session.id, cur.block),
        sessionId: session.id,
        activityId: cur.activityId,
        kind: cur.kind,
        phase: 'break',
        block: cur.block,
        scheduled: true,
        startAt: at,
        endAt: null,
        deadlineAt: at + session.breakMs
      };
      ops.push({ type: 'insertInterval', interval: brk });
      ivs = [...ivs, brk];
    }
    // A scheduled break that ends leaves the session waiting for "Start next block".
  }
  return ops;
}

/** Apply ops to in-memory rows (used by tests and optimistic UI). */
export function applyOps(session: Session, intervals: Interval[], ops: Op[]): { session: Session; intervals: Interval[] } {
  let s = session;
  let ivs = [...intervals];
  for (const op of ops) {
    if (op.type === 'insertSession') s = op.session;
    else if (op.type === 'insertInterval') ivs = ivs.some((i) => i.id === op.interval.id) ? ivs : [...ivs, op.interval];
    else if (op.type === 'closeInterval') ivs = ivs.map((i) => (i.id === op.id && i.endAt === null ? { ...i, endAt: op.at } : i));
    else if (op.type === 'endSession' && s.id === op.id && s.endedAt === null) s = { ...s, endedAt: op.at };
  }
  return { session: s, intervals: ivs };
}

/** Current state, assuming reconcile() ops have been applied. */
export function stateOf(session: Session | null, intervals: Interval[]): State {
  if (!session) return { kind: 'idle' };
  if (session.endedAt !== null) return { kind: 'complete', session };
  const cur = open(intervals);
  const block = lastBlock(intervals);
  if (!cur) return { kind: 'waiting', session, block };
  if (cur.phase === 'focus') return { kind: 'focusing', session, block: cur.block, deadlineAt: cur.deadlineAt };
  if (cur.scheduled && cur.deadlineAt !== null) return { kind: 'scheduledBreak', session, block: cur.block, deadlineAt: cur.deadlineAt };
  return { kind: 'paused', session, block: cur.block, breakStartAt: cur.startAt };
}

/** Focus time in a block up to `now`. */
export function focusInBlock(intervals: Interval[], block: number, now: number): number {
  return intervals
    .filter((i) => i.phase === 'focus' && i.block === block)
    .reduce((n, i) => n + Math.max(0, effectiveEnd(i, now) - i.startAt), 0);
}

/** Focus time in the whole session up to `now`. */
export function sessionFocusMs(intervals: Interval[], now: number): number {
  return totalMs(intervals.filter((i) => i.phase === 'focus').map((i) => ({ start: i.startAt, end: effectiveEnd(i, now) })));
}

// ---------- user actions ----------

export function start(activityId: string, kind: Kind, mode: Mode, now: number, focusMin?: number, breakMin?: number): Op[] {
  if (mode !== 'stopwatch' && !(focusMin && focusMin > 0 && Number.isInteger(focusMin))) throw new Error('Focus minutes must be a positive whole number.');
  if (mode === 'pomodoro' && !(breakMin && breakMin > 0 && Number.isInteger(breakMin))) throw new Error('Break minutes must be a positive whole number.');
  const session: Session = {
    id: newId(),
    activityId,
    mode,
    focusMs: mode === 'stopwatch' ? null : focusMin! * 60000,
    breakMs: mode === 'pomodoro' ? breakMin! * 60000 : null,
    startedAt: now,
    endedAt: null
  };
  return [
    { type: 'insertSession', session },
    {
      type: 'insertInterval',
      interval: {
        id: newId(),
        sessionId: session.id,
        activityId,
        kind,
        phase: 'focus',
        block: 1,
        scheduled: false,
        startAt: now,
        endAt: null,
        deadlineAt: session.focusMs !== null ? now + session.focusMs : null
      }
    }
  ];
}

export function pause(session: Session, intervals: Interval[], now: number): Op[] {
  const cur = open(intervals);
  if (!cur || cur.phase !== 'focus') throw new Error('Nothing is focusing.');
  return [
    { type: 'closeInterval', id: cur.id, at: now },
    {
      type: 'insertInterval',
      interval: { id: newId(), sessionId: session.id, activityId: cur.activityId, kind: cur.kind, phase: 'break', block: cur.block, scheduled: false, startAt: now, endAt: null, deadlineAt: null }
    }
  ];
}

export function resume(session: Session, intervals: Interval[], now: number): Op[] {
  const cur = open(intervals);
  if (!cur || cur.phase !== 'break' || cur.scheduled) throw new Error('Not paused.');
  const remaining = session.focusMs !== null ? session.focusMs - focusInBlock(intervals, cur.block, now) : null;
  return [
    { type: 'closeInterval', id: cur.id, at: now },
    {
      type: 'insertInterval',
      interval: {
        id: newId(),
        sessionId: session.id,
        activityId: cur.activityId,
        kind: cur.kind,
        phase: 'focus',
        block: cur.block,
        scheduled: false,
        startAt: now,
        endAt: null,
        deadlineAt: remaining !== null ? now + Math.max(0, remaining) : null
      }
    }
  ];
}

/** Pomodoro: start the next block from a scheduled break (ending it early) or from waiting. */
export function startNextBlock(session: Session, intervals: Interval[], now: number): Op[] {
  if (session.mode !== 'pomodoro' || session.focusMs === null) throw new Error('Only Pomodoro has blocks.');
  const cur = open(intervals);
  if (cur && !(cur.phase === 'break' && cur.scheduled)) throw new Error('Finish the current block first.');
  const block = lastBlock(intervals) + 1;
  const prev = sorted(intervals).at(-1);
  if (!prev) throw new Error('Session has no intervals.');
  const ops: Op[] = cur ? [{ type: 'closeInterval', id: cur.id, at: now }] : [];
  ops.push({
    type: 'insertInterval',
    interval: { id: newId(), sessionId: session.id, activityId: prev.activityId, kind: prev.kind, phase: 'focus', block, scheduled: false, startAt: now, endAt: null, deadlineAt: now + session.focusMs }
  });
  return ops;
}

export function finish(session: Session, intervals: Interval[], now: number): Op[] {
  const ops: Op[] = [];
  const cur = open(intervals);
  if (cur) ops.push({ type: 'closeInterval', id: cur.id, at: cur.deadlineAt !== null ? Math.min(now, cur.deadlineAt) : now });
  ops.push({ type: 'endSession', id: session.id, at: now });
  return ops;
}

// ---------- totals ----------

export interface FocusSpan extends Span {
  activityId: string;
  sessionId: string;
  kind: Kind;
  intervalId: string;
  /** Original start of the interval, used to decide overlaps. */
  intervalStart: number;
}

/** Focus spans for a set of intervals, clipped to [from, to). */
export function focusSpans(intervals: Interval[], from: number, to: number, now: number): FocusSpan[] {
  const out: FocusSpan[] = [];
  for (const i of intervals) {
    if (i.phase !== 'focus') continue;
    for (const c of clip([{ start: i.startAt, end: effectiveEnd(i, now) }], from, to)) {
      out.push({ ...c, activityId: i.activityId, sessionId: i.sessionId, kind: i.kind, intervalId: i.id, intervalStart: i.startAt });
    }
  }
  return out;
}

/**
 * Credit every instant at most once (review H8). Where focus spans overlap,
 * the span that started most recently wins (ties: larger interval id), so the
 * result is the same whatever order the spans arrive in. Totals and XP must
 * both use this allocation.
 */
export function allocate(spans: FocusSpan[]): FocusSpan[] {
  const cuts = [...new Set(spans.flatMap((s) => [s.start, s.end]))].sort((a, b) => a - b);
  const out: FocusSpan[] = [];
  for (let k = 0; k + 1 < cuts.length; k++) {
    const a = cuts[k]!;
    const b = cuts[k + 1]!;
    let win: FocusSpan | null = null;
    for (const s of spans) {
      if (s.start <= a && s.end >= b) {
        if (!win || s.intervalStart > win.intervalStart || (s.intervalStart === win.intervalStart && s.intervalId > win.intervalId)) win = s;
      }
    }
    if (!win) continue;
    const last = out[out.length - 1];
    if (last && last.intervalId === win.intervalId && last.end === a) last.end = b;
    else out.push({ ...win, start: a, end: b });
  }
  return out;
}

export interface Totals {
  total: number;
  byActivity: Record<string, number>;
  byKind: Record<Kind, number>;
}

/** Totals from one allocation, so overall, per-activity and per-kind always agree. */
export function focusTotals(spans: FocusSpan[]): Totals {
  const t: Totals = { total: 0, byActivity: {}, byKind: { study: 0, practice: 0 } };
  for (const p of allocate(spans)) {
    const d = p.end - p.start;
    t.total += d;
    t.byActivity[p.activityId] = (t.byActivity[p.activityId] ?? 0) + d;
    t.byKind[p.kind] += d;
  }
  return t;
}

