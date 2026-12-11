// Odyssey XP. The ledger is derived data: each device recomputes it from
// facts, using the same credited-time allocation as the totals (review H8),
// with deterministic ids; caps apply over the merged ledger.
import { derivedId } from './ids';
import { learningDaysBetween } from './day';
import { allocate, focusSpans, type Interval } from './session';

export interface LedgerEntry {
  id: string;
  ruleId: string;
  ruleVersion: number;
  sourceId: string;
  /** Learning day key, 'YYYY-MM-DD'. */
  period: string;
  /** Credited focus in milliseconds. Rounded to minutes only per day. */
  units: number;
}

export const FOCUS_RULE = { id: 'focus-time', version: 2 } as const;

/** A period with gamification off: [from, to), open-ended while still off. */
export type OffPeriod = { from: number; to: number | null };

/**
 * Remove off periods from already-allocated spans. Allocation runs first, on the original
 * intervals, so switching rewards off and on never changes which overlapping activity owns
 * the remaining time (module review: off/on ownership).
 */
export function subtractOff<T extends { start: number; end: number }>(spans: T[], off: OffPeriod[]): T[] {
  if (!off.length) return spans;
  let out = spans;
  for (const p of off) {
    const pe = p.to ?? Infinity;
    out = out.flatMap((s) => (pe <= s.start || p.from >= s.end ? [s] : [...(p.from > s.start ? [{ ...s, end: p.from }] : []), ...(pe < s.end ? [{ ...s, start: pe }] : [])]));
  }
  return out;
}

/** One entry per session per learning day, from the shared allocation, less any time with gamification off. */
export function focusLedger(intervals: Interval[], now: number, off: OffPeriod[] = []): LedgerEntry[] {
  const focus = intervals.filter((i) => i.phase === 'focus');
  if (!focus.length) return [];
  const from = Math.min(...focus.map((i) => i.startAt));
  const to = Math.max(...focus.map((i) => i.endAt ?? now));
  const out: LedgerEntry[] = [];
  for (const day of learningDaysBetween(from, Math.max(to, from + 1))) {
    const perSession = new Map<string, number>();
    for (const p of subtractOff(allocate(focusSpans(focus, day.start, day.end, now)), off)) {
      perSession.set(p.sessionId, (perSession.get(p.sessionId) ?? 0) + (p.end - p.start));
    }
    for (const [sessionId, ms] of perSession) {
      if (ms > 0) out.push({ id: derivedId(FOCUS_RULE.id, FOCUS_RULE.version, sessionId, day.key), ruleId: FOCUS_RULE.id, ruleVersion: FOCUS_RULE.version, sourceId: sessionId, period: day.key, units: ms });
    }
  }
  return out;
}

/** Diminishing returns per day: first 4 h full XP, next 4 h half, beyond that none. */
export const DAILY_FULL_MIN = 240;
export const DAILY_HALF_MIN = 480;

export function dailyFocusXp(minutes: number): number {
  const full = Math.min(minutes, DAILY_FULL_MIN);
  const half = Math.max(0, Math.min(minutes, DAILY_HALF_MIN) - DAILY_FULL_MIN);
  return Math.round(full + half * 0.5);
}

/** Total XP from the merged ledger. Duplicate ids count once; only the current rule version counts. */
export function totalXp(ledger: LedgerEntry[]): number {
  const unique = new Map(ledger.map((e) => [e.id, e]));
  const perDay = new Map<string, number>();
  for (const e of unique.values()) {
    if (e.ruleId === FOCUS_RULE.id && e.ruleVersion === FOCUS_RULE.version) perDay.set(e.period, (perDay.get(e.period) ?? 0) + e.units);
  }
  let xp = 0;
  for (const ms of perDay.values()) xp += dailyFocusXp(Math.floor(ms / 60000));
  return xp + questXp(unique.values());
}

/** Quest rewards in the ledger (current rule version), counted once per id. Units are XP. */
export function questXp(entries: Iterable<LedgerEntry>): number {
  let xp = 0;
  for (const e of entries) if (e.ruleId === 'quest' && e.ruleVersion === 1) xp += e.units;
  return xp;
}

/** XP needed to go from level L to L+1. */
export const xpToAdvance = (level: number): number => Math.round(120 * Math.pow(level, 1.35));

export function levelFor(xp: number): { level: number; intoLevel: number; needed: number } {
  if (!Number.isFinite(xp) || xp < 0) throw new RangeError(`Invalid XP total: ${xp}`);
  let level = 1;
  let rest = xp;
  while (rest >= xpToAdvance(level)) {
    rest -= xpToAdvance(level);
    level++;
  }
  return { level, intoLevel: rest, needed: xpToAdvance(level) };
}

/**
 * Which focus time is settled and may earn XP (progression review H2): a stopwatch only
 * after Finish; a countdown up to its deadline; Pomodoro focus blocks once they end.
 * Open stopwatch time stays provisional, so an unattended timer can't fill daily caps.
 * A finished session awaiting review stays provisional until Dan keeps or trims it.
 */
export function settledIntervals(sessions: Array<{ id: string; mode: string; endedAt: number | null }>, intervals: Interval[], now: number, pendingReview: ReadonlySet<string> = new Set()): Interval[] {
  const open = new Set(sessions.filter((s) => (s.endedAt === null && s.mode === 'stopwatch') || pendingReview.has(s.id)).map((s) => s.id));
  return intervals.flatMap((i) => {
    if (open.has(i.sessionId)) return [];
    if (i.endAt !== null) return [i];
    if (i.deadlineAt !== null && i.deadlineAt <= now) return [{ ...i, endAt: i.deadlineAt }];
    return [];
  });
}
