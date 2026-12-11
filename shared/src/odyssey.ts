// Odyssey: explanations and milestones derived from the XP ledger and facts.
// Nothing here awards XP on its own: XP comes only from the focus-time rule.
import { DAILY_FULL_MIN, DAILY_HALF_MIN, FOCUS_RULE, dailyFocusXp, levelFor, type LedgerEntry } from './xp';
import { allocate, focusSpans, type Interval } from './session';
import { learningDayKey, learningDayStart, londonParts, nextLearningDayStart } from './day';

export type CapLabel = 'None applied' | 'Reduced rate' | 'Daily limit reached';
export type Award = {
  entry: LedgerEntry; at: number; xp: number;
  minutesBefore: number; minutesAfter: number; fullMin: number; halfMin: number; noneMin: number; cap: CapLabel;
};

/**
 * Splits each day's capped XP across its entries: an entry earns the difference between
 * the rounded daily totals before and after it (ordered by effective time, then id), so
 * the rows always add up to the day's XP.
 */
export function explainLedger(ledger: LedgerEntry[], startOf: (sourceId: string) => number): Map<string, Award[]> {
  const byDay = new Map<string, LedgerEntry[]>();
  for (const e of new Map(ledger.map((x) => [x.id, x])).values()) {
    if (e.ruleId !== FOCUS_RULE.id || e.ruleVersion !== FOCUS_RULE.version) continue;
    byDay.set(e.period, [...(byDay.get(e.period) ?? []), e]);
  }
  const out = new Map<string, Award[]>();
  for (const [day, entries] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) {
    entries.sort((a, b) => startOf(a.sourceId) - startOf(b.sourceId) || a.id.localeCompare(b.id));
    let cum = 0;
    out.set(day, entries.map((entry) => {
      const before = Math.floor(cum / 60000);
      cum += entry.units;
      const after = Math.floor(cum / 60000);
      const seg = (lo: number, hi: number) => Math.max(0, Math.min(after, hi) - Math.max(before, lo));
      const fullMin = seg(0, DAILY_FULL_MIN), halfMin = seg(DAILY_FULL_MIN, DAILY_HALF_MIN), noneMin = seg(DAILY_HALF_MIN, Infinity);
      const cap: CapLabel = after > before && fullMin === 0 && halfMin === 0 ? 'Daily limit reached' : halfMin > 0 || noneMin > 0 ? 'Reduced rate' : 'None applied';
      return { entry, at: startOf(entry.sourceId), xp: dailyFocusXp(after) - dailyFocusXp(before), minutesBefore: before, minutesAfter: after, fullMin, halfMin, noneMin, cap };
    }));
  }
  return out;
}

/** Removes the parts of intervals that fall inside periods when gamification was off. */
export function clipOff(intervals: Interval[], off: Array<{ from: number; to: number | null }>, now: number): Interval[] {
  if (!off.length) return intervals;
  const out: Interval[] = [];
  for (const iv of intervals) {
    const end = iv.endAt ?? (iv.deadlineAt !== null ? Math.min(now, iv.deadlineAt) : now);
    let pieces: Array<[number, number]> = [[iv.startAt, end]];
    for (const p of off) {
      const pe = p.to ?? Infinity;
      pieces = pieces.flatMap(([s, e]): Array<[number, number]> => (pe <= s || p.from >= e ? [[s, e]] : [...(p.from > s ? [[s, p.from] as [number, number]] : []), ...(pe < e ? [[pe, e] as [number, number]] : [])]));
    }
    pieces.forEach(([s, e], i) => e > s && out.push({ ...iv, id: pieces.length === 1 && s === iv.startAt && e === end ? iv.id : `${iv.id}#${i}`, startAt: s, endAt: e, deadlineAt: null }));
  }
  return out;
}

/** Dates (learning-day keys) when each level was first reached. */
export function levelMilestones(ledger: LedgerEntry[]): Array<{ level: number; day: string }> {
  const perDay = new Map<string, number>();
  for (const e of new Map(ledger.map((x) => [x.id, x])).values()) {
    if (e.ruleId === FOCUS_RULE.id && e.ruleVersion === FOCUS_RULE.version) perDay.set(e.period, (perDay.get(e.period) ?? 0) + e.units);
  }
  let xp = 0, level = 1;
  const out: Array<{ level: number; day: string }> = [];
  for (const [day, ms] of [...perDay].sort(([a], [b]) => a.localeCompare(b))) {
    xp += dailyFocusXp(Math.floor(ms / 60000));
    const l = levelFor(xp).level;
    for (let k = level + 1; k <= l; k++) out.push({ level: k, day });
    level = l;
  }
  return out;
}

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type Achievement = { key: string; name: string; rarity: Rarity; criterion: string; unlockedOn: string | null };

/** Achievements from recorded facts. Time thresholds use the same overlap-free allocation as totals. */
export function achievements(intervals: Interval[], demonstratedOn: string[], now: number): Achievement[] {
  const spans = intervals.length ? allocate(focusSpans(intervals.filter((i) => i.phase === 'focus'), Math.min(...intervals.map((i) => i.startAt)), now + 1, now)).sort((a, b) => a.start - b.start) : [];
  const crossing = (ms: number, kind?: 'study' | 'practice') => {
    let cum = 0;
    for (const s of spans) {
      if (kind && s.kind !== kind) continue;
      const len = s.end - s.start;
      if (cum + len >= ms) return learningDayKey(s.start + (ms - cum));
      cum += len;
    }
    return null;
  };
  const demo = [...demonstratedOn].sort();
  const H = 3600000;
  return [
    { key: 'first-session', name: 'First step', rarity: 'common', criterion: 'Record your first minute of focus.', unlockedOn: crossing(60000) },
    { key: 'ten-hours', name: 'Ten hours in', rarity: 'uncommon', criterion: 'Record 10 hours of focus (study and practice).', unlockedOn: crossing(10 * H) },
    { key: 'first-skill', name: 'Shown, not told', rarity: 'rare', criterion: 'Demonstrate your first Forge skill with evidence.', unlockedOn: demo[0] ?? null },
    { key: 'scholar', name: 'The Scholar', rarity: 'epic', criterion: 'Complete 100 hours of focused study.', unlockedOn: crossing(100 * H, 'study') },
    { key: 'polymath', name: 'The Polymath', rarity: 'legendary', criterion: 'Demonstrate five Forge skills.', unlockedOn: demo[4] ?? null }
  ];
}

/** Monday 04:00 that starts the week containing `ms`. */
export function weekStart(ms: number): number {
  let d = learningDayStart(ms);
  const dow = (ms: number) => { const p = londonParts(ms); return new Date(Date.UTC(p.y, p.mo - 1, p.d)).getUTCDay(); };
  while (dow(d) !== 1) d = learningDayStart(d - 1);
  return d;
}
export const weekEnd = (start: number) => { let e = start; for (let i = 0; i < 7; i++) e = nextLearningDayStart(e); return e; };
