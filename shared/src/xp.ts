// Odyssey XP. The ledger is derived data: each device recomputes it from synced
// facts with deterministic ids, and caps apply to the merged ledger, so devices
// always agree and nothing is awarded twice.
import { derivedId } from './ids';
import { learningDaysBetween } from './day';
import { effectiveEnd, type Interval, type Session } from './session';
import { totalMs } from './intervals';

export interface LedgerEntry {
  id: string;
  ruleId: string;
  ruleVersion: number;
  sourceId: string;
  /** Learning day key, 'YYYY-MM-DD'. */
  period: string;
  /** Raw units for the rule (focus: whole minutes). */
  units: number;
}

export const FOCUS_RULE = { id: 'focus-minutes', version: 1 } as const;

/** One entry per session per learning day: whole minutes of focus. */
export function focusLedger(sessions: Session[], intervals: Interval[], now: number): LedgerEntry[] {
  const out: LedgerEntry[] = [];
  for (const s of sessions) {
    const focus = intervals
      .filter((i) => i.sessionId === s.id && i.phase === 'focus')
      .map((i) => ({ start: i.startAt, end: effectiveEnd(i, now) }))
      .filter((x) => x.end > x.start);
    if (!focus.length) continue;
    const from = Math.min(...focus.map((f) => f.start));
    const to = Math.max(...focus.map((f) => f.end));
    for (const day of learningDaysBetween(from, to)) {
      const ms = totalMs(focus.map((f) => ({ start: Math.max(f.start, day.start), end: Math.min(f.end, day.end) })));
      const units = Math.floor(ms / 60000);
      if (units > 0) {
        out.push({ id: derivedId(FOCUS_RULE.id, FOCUS_RULE.version, s.id, day.key), ruleId: FOCUS_RULE.id, ruleVersion: FOCUS_RULE.version, sourceId: s.id, period: day.key, units });
      }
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

/** Total XP from the merged ledger. Duplicate ids count once. */
export function totalXp(ledger: LedgerEntry[]): number {
  const unique = new Map(ledger.map((e) => [e.id, e]));
  const perDay = new Map<string, number>();
  for (const e of unique.values()) if (e.ruleId === FOCUS_RULE.id) perDay.set(e.period, (perDay.get(e.period) ?? 0) + e.units);
  let xp = 0;
  for (const m of perDay.values()) xp += dailyFocusXp(m);
  return xp;
}

/** XP needed to go from level L to L+1. */
export const xpToAdvance = (level: number): number => Math.round(120 * Math.pow(level, 1.35));

export function levelFor(xp: number): { level: number; intoLevel: number; needed: number } {
  let level = 1;
  let rest = xp;
  while (rest >= xpToAdvance(level)) {
    rest -= xpToAdvance(level);
    level++;
  }
  return { level, intoLevel: rest, needed: xpToAdvance(level) };
}
