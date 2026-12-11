// Rhythm (design/screens/rhythm.md): sleep and wake entries and repeatable routines in one daily
// view. Every record says how Euly knows it happened: Dan's own check-in or entry, or credited
// Sanctuary time. A blank or rest day is never a failed day, and there is no streak.
import { learningDayKey } from './day';
import { dayBounds } from './chronos';
import type { FocusSpan } from './session';

export type RoutinePart = 'morning' | 'evening';
export type RoutineStep =
  | { key: string; text: string; kind: 'check' }
  | { key: string; text: string; kind: 'activity'; activityId: string; minutes: number };
/** One saved plan of a routine, in force from `effectiveFrom` (a learning day) until the next. */
export type RoutinePlan = { routineId: string; effectiveFrom: string; name: string; part: RoutinePart; weekdays: number[]; steps: RoutineStep[]; retired: boolean };
export type SleepEntry = { id: string; kind: 'bed' | 'wake'; at: number };

/** ISO weekday of a learning day, 1 = Monday … 7 = Sunday. */
export const weekdayOf = (day: string) => ((new Date(`${day}T12:00:00Z`).getUTCDay() + 6) % 7) + 1;
export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;

/** The plan in force on `day` for each routine (later edits never rewrite earlier days). */
export function plansOn(plans: RoutinePlan[], day: string): RoutinePlan[] {
  const best = new Map<string, RoutinePlan>();
  for (const p of plans) {
    if (p.effectiveFrom > day) continue;
    const b = best.get(p.routineId);
    if (!b || p.effectiveFrom > b.effectiveFrom) best.set(p.routineId, p);
  }
  return [...best.values()].filter((p) => !p.retired && p.weekdays.includes(weekdayOf(day)));
}

/** The rule shown before Save, e.g. "At least 10 credited minutes of Piano on this learning day". */
export const stepRule = (s: RoutineStep, activityName: string) =>
  s.kind === 'check' ? 'Done when you mark it done' : `At least ${s.minutes} credited minute${s.minutes === 1 ? '' : 's'} of ${activityName} on this learning day`;

/** Credited focus of one activity inside a learning day (04:00 to 04:00 London), split at the boundary. */
export function creditedIn(spans: FocusSpan[], activityId: string, day: string): { ms: number; sessions: string[] } {
  const { start, end } = dayBounds(day);
  let ms = 0;
  const sessions = new Set<string>();
  for (const p of spans) {
    if (p.activityId !== activityId) continue;
    const a = Math.max(p.start, start), b = Math.min(p.end, end);
    if (b > a) { ms += b - a; sessions.add(p.sessionId); }
  }
  return { ms, sessions: [...sessions] };
}

export type SleepNight = { day: string; bed: SleepEntry | null; wake: SleepEntry | null; betweenMs: number | null };

/**
 * Overnight pairs grouped under the learning day of waking (a 03:30 wake belongs to the previous
 * learning day). A bedtime pairs with the next wake within 24 hours; an unpaired bedtime stays
 * pending under its own learning day until a wake is entered.
 */
export function nights(entries: SleepEntry[]): SleepNight[] {
  const sorted = [...entries].sort((a, b) => a.at - b.at);
  const out: SleepNight[] = [];
  let bed: SleepEntry | null = null;
  for (const e of sorted) {
    if (e.kind === 'bed') {
      if (bed) out.push({ day: learningDayKey(bed.at), bed, wake: null, betweenMs: null });
      bed = e;
      continue;
    }
    const paired = bed && e.at - bed.at <= 24 * 3600_000 ? bed : null;
    if (bed && !paired) out.push({ day: learningDayKey(bed.at), bed, wake: null, betweenMs: null });
    out.push({ day: learningDayKey(e.at), bed: paired, wake: e, betweenMs: paired ? e.at - paired.at : null });
    bed = null;
  }
  if (bed) out.push({ day: learningDayKey(bed.at), bed, wake: null, betweenMs: null });
  return out;
}

/** A wake earlier than its bedtime needs a date correction. */
export const wakeBeforeBed = (bed: number | null, wake: number | null) => bed !== null && wake !== null && wake <= bed;

export type StepState =
  | { kind: 'done'; how: 'check' | 'sanctuary'; ms?: number; sessions?: string[] }
  | { kind: 'partial'; ms: number; sessions: string[] }
  | { kind: 'running' }
  | { kind: 'open' };

/** A step's state on a day, from Dan's check-ins and settled credited Sanctuary time only. */
export function stepState(step: RoutineStep, day: string, checked: boolean, settled: FocusSpan[], runningActivity: string | null): StepState {
  if (step.kind === 'check') return checked ? { kind: 'done', how: 'check' } : { kind: 'open' };
  const c = creditedIn(settled, step.activityId, day);
  if (c.ms >= step.minutes * 60_000) return { kind: 'done', how: 'sanctuary', ms: c.ms, sessions: c.sessions };
  if (runningActivity === step.activityId) return { kind: 'running' };
  return c.ms > 0 ? { kind: 'partial', ms: c.ms, sessions: c.sessions } : { kind: 'open' };
}

/** "Morning routine, 2 of 3 steps recorded" style summary for Recent days; rest and blank days are plain. */
export function daySummary(rest: boolean, parts: Array<{ name: string; done: number; of: number }>, hasEntries: boolean): string {
  if (rest) return 'Rest day';
  const planned = parts.filter((p) => p.of > 0);
  if (!planned.length) return hasEntries ? 'Entries recorded' : 'Nothing planned';
  if (!planned.some((p) => p.done) && !hasEntries) return 'No entries';
  return planned.map((p) => `${p.name}, ${p.done} of ${p.of} step${p.of === 1 ? '' : 's'} recorded`).join(' · ');
}
