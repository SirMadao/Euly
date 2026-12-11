// Session review (progression review T4 and the session-review design). A stopwatch that ran
// long or across 04:00 is saved on Finish but its XP waits until Dan keeps or trims it.
// Contradictory clock readings are kept as observed and never turned into credit.
import { learningDayKey, learningDaysBetween } from './day';
import { dailyFocusXp, focusLedger, type OffPeriod } from './xp';
import type { Interval, Session } from './session';

export const REVIEW_LONG_MS = 3 * 3600000;
export type ReviewReason = 'long' | 'crosses-4am' | 'clock' | 'restored';
export const REASON_TEXT: Record<ReviewReason, string> = {
  long: 'this session ran for more than three hours',
  'crosses-4am': 'this session crossed 04:00',
  clock: 'the recorded times contradict each other',
  restored: 'this session was still running in a restored backup'
};

/** Why a finished session needs review. Exactly three hours alone does not trigger it. */
export function reviewReasons(session: Pick<Session, 'mode' | 'startedAt'>, finishAt: number): ReviewReason[] {
  if (session.mode !== 'stopwatch' || finishAt <= session.startedAt) return [];
  const out: ReviewReason[] = [];
  if (finishAt - session.startedAt > REVIEW_LONG_MS) out.push('long');
  // A finish exactly at 04:00 belongs to the day before; a start exactly at 04:00 to the new day.
  if (learningDayKey(session.startedAt) !== learningDayKey(finishAt - 1)) out.push('crosses-4am');
  return out;
}

/**
 * The latest instant the session already recorded. A Finish earlier than this means the
 * device clock went backwards (or was wrong before): the finish can't be trusted.
 */
export function lastObserved(session: Session, intervals: Interval[]): number {
  return Math.max(session.startedAt, ...intervals.map((i) => Math.max(i.startAt, i.endAt ?? i.startAt)));
}

export type ClockIssue = { intervalId: string | null; message: string };
export type Observed = { finishAt: number; intervals: Interval[]; startedAt: number; endedAt: number | null };

/** Contradictions in what was recorded, judged against the current time. */
export function clockIssues(observed: Observed, now: number, fmt: (ms: number) => string, reasons: ReviewReason[] = ['clock']): ClockIssue[] {
  const out: ClockIssue[] = [];
  if (reasons.includes('restored')) {
    const open = observed.intervals.find((i) => i.endAt === null) ?? null;
    out.push({ intervalId: open?.id ?? null, message: `It was still running when the backup was made, and the backup doesn't record when that was; the last recorded time is ${fmt(observed.finishAt)}` });
    return out;
  }
  const last = Math.max(observed.startedAt, ...observed.intervals.map((i) => Math.max(i.startAt, i.endAt ?? i.startAt)));
  if (observed.finishAt < last) {
    const open = observed.intervals.find((i) => i.endAt === null) ?? null;
    out.push({ intervalId: open?.id ?? null, message: `Finish ${fmt(observed.finishAt)} is earlier than start ${fmt(last)}` });
  }
  for (const i of observed.intervals) {
    if (i.startAt > now) out.push({ intervalId: i.id, message: `Recorded start ${fmt(i.startAt)} is later than the current time, ${fmt(now)}` });
    else if (i.endAt !== null && i.endAt > now) out.push({ intervalId: i.id, message: `Recorded finish ${fmt(i.endAt)} is later than the current time, ${fmt(now)}` });
  }
  if (observed.finishAt > now && !out.length) out.push({ intervalId: null, message: `Recorded finish ${fmt(observed.finishAt)} is later than the current time, ${fmt(now)}` });
  return out;
}

export type DayImpact = { key: string; sessionMs: number; settledXp: number; afterXp: number };

const perDay = (ledger: ReturnType<typeof focusLedger>) => {
  const m = new Map<string, number>();
  for (const e of ledger) m.set(e.period, (m.get(e.period) ?? 0) + e.units);
  return m;
};
const dayXp = (ms: number | undefined) => dailyFocusXp(Math.floor((ms ?? 0) / 60000));

/**
 * Day-by-day effect of adding one session's focus intervals to the settled ledger.
 * `baseline` is every other session's settled focus time; time with gamification off is removed
 * after allocation. XP is the difference between whole-day awards before and after, so caps,
 * overlap and rounding are handled exactly as in the real ledger.
 */
export function dayImpact(sessionId: string, baseline: Interval[], candidate: Interval[], from: number, to: number, now: number, off: OffPeriod[] = []): DayImpact[] {
  const before = perDay(focusLedger(baseline, now, off));
  const afterLedger = focusLedger([...baseline, ...candidate], now, off);
  const after = perDay(afterLedger);
  const mine = new Map<string, number>();
  for (const e of afterLedger) if (e.sourceId === sessionId) mine.set(e.period, (mine.get(e.period) ?? 0) + e.units);
  return learningDaysBetween(from, Math.max(to, from + 1)).map((d) => ({ key: d.key, sessionMs: mine.get(d.key) ?? 0, settledXp: dayXp(before.get(d.key)), afterXp: dayXp(after.get(d.key)) }));
}

export const addedXp = (days: DayImpact[]) => days.reduce((n, d) => n + d.afterXp - d.settledXp, 0);

/** Session intervals clipped to [from, to). Intervals left empty are removed (they become an untracked gap). */
export function trimIntervals(intervals: Interval[], from: number, to: number): { kept: Interval[]; removed: string[] } {
  const kept: Interval[] = [];
  const removed: string[] = [];
  for (const i of intervals) {
    const end = i.endAt ?? to;
    const s = Math.max(i.startAt, from), e = Math.min(end, to);
    if (e > s) kept.push({ ...i, startAt: s, endAt: e, deadlineAt: i.deadlineAt === null ? null : Math.min(i.deadlineAt, e) });
    else removed.push(i.id);
  }
  return { kept, removed };
}

/** A trim may only move either end inward. */
export function trimError(session: Pick<Session, 'startedAt' | 'endedAt'>, from: number, to: number): string | null {
  if (!Number.isFinite(from) || !Number.isFinite(to)) return 'Enter a start and a finish.';
  if (from < session.startedAt) return 'The start can only move later than the recorded start.';
  if (session.endedAt !== null && to > session.endedAt) return 'The finish can only move earlier than the recorded finish.';
  if (to <= from) return 'The finish must be after the start.';
  return null;
}

/** Corrected times for a disputed interval: ordered, not in the future, no overlap with the rest of the session. */
export function correctionError(intervals: Interval[], id: string, start: number, end: number, now: number): string | null {
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'Enter both dated times.';
  if (end <= start) return 'The finish must be after the start.';
  if (end > now) return 'The finish cannot be in the future.';
  for (const o of intervals) {
    if (o.id === id) continue;
    const oe = o.endAt ?? o.startAt;
    if (start < oe && o.startAt < end) return 'These times overlap another part of the session.';
  }
  return null;
}

/**
 * How a session still running in a backup is closed on restore: one plan used for the restore
 * preview and for the saved session, intervals and review (review 2026-12). With the export
 * instant, each open interval ends there, or at its timer deadline if earlier, and the session
 * ends when its last interval does. Without it (an older backup) the finish is unknown.
 */
export function restoreClosure(s: Pick<Session, 'mode' | 'startedAt'>, ivs: Interval[], exportedAt: number | null) {
  const last = Math.max(s.startedAt, ...ivs.map((i) => Math.max(i.startAt, i.endAt ?? i.startAt)));
  const known = exportedAt !== null && exportedAt >= last;
  const cut = known ? exportedAt : last;
  const ends = new Map(ivs.filter((i) => i.endAt === null).map((i) => [i.id, Math.max(i.startAt, Math.min(i.deadlineAt ?? cut, cut))]));
  const endOf = (i: Interval) => i.endAt ?? ends.get(i.id)!;
  const sessionEnd = Math.max(s.startedAt, ...ivs.map(endOf));
  const focusMs = ivs.filter((i) => i.phase === 'focus').reduce((t, i) => t + Math.max(0, endOf(i) - i.startAt), 0);
  return { known, ends, sessionEnd, focusMs, finishAt: known ? sessionEnd : last, reasons: known ? reviewReasons(s, sessionEnd) : (['restored'] as ReviewReason[]) };
}
