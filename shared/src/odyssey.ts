// Odyssey: explanations and milestones derived from the XP ledger and facts.
// Nothing here awards XP on its own: XP comes only from the focus-time rule.
import { DAILY_FULL_MIN, DAILY_HALF_MIN, FOCUS_RULE, dailyFocusXp, levelFor, subtractOff, type LedgerEntry, type OffPeriod } from './xp';
import { allocate, focusSpans, type FocusSpan, type Interval } from './session';
import { learningDayKey, learningDayStart, learningDaysBetween, londonParts, nextLearningDayStart } from './day';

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

export type SpanAward = {
  key: string; day: string; sessionId: string; activityId: string; at: number; ms: number; xp: number;
  minutesBefore: number; minutesAfter: number; fullMin: number; halfMin: number; noneMin: number; cap: CapLabel;
};

/**
 * XP explained from chronological credited spans (module review: cap explanation). The daily
 * cap applies in time order to the minutes actually credited, so a resumed session doesn't get
 * first claim on the full-rate band, moved minutes stay with their activity, and an award after
 * 04:00 shows its own start. Rows are grouped per session and activity per learning day and
 * always add up to the day's XP.
 */
export function explainSpans(spans: FocusSpan[]): Map<string, SpanAward[]> {
  const pieces = spans.flatMap((p) => learningDaysBetween(p.start, p.end).map((d) => ({ ...p, start: Math.max(p.start, d.start), end: Math.min(p.end, d.end), day: d.key }))).filter((p) => p.end > p.start);
  const byDay = new Map<string, typeof pieces>();
  for (const p of pieces) byDay.set(p.day, [...(byDay.get(p.day) ?? []), p]);
  const out = new Map<string, SpanAward[]>();
  for (const [day, ps] of [...byDay].sort(([a], [b]) => a.localeCompare(b))) {
    ps.sort((a, b) => a.start - b.start || a.intervalId.localeCompare(b.intervalId));
    let cum = 0;
    const groups = new Map<string, SpanAward>();
    for (const p of ps) {
      const before = Math.floor(cum / 60000);
      cum += p.end - p.start;
      const after = Math.floor(cum / 60000);
      const seg = (lo: number, hi: number) => Math.max(0, Math.min(after, hi) - Math.max(before, lo));
      const key = `${day}|${p.sessionId}|${p.activityId}`;
      const g = groups.get(key) ?? { key, day, sessionId: p.sessionId, activityId: p.activityId, at: p.start, ms: 0, xp: 0, minutesBefore: before, minutesAfter: after, fullMin: 0, halfMin: 0, noneMin: 0, cap: 'None applied' as CapLabel };
      g.ms += p.end - p.start;
      g.xp += dailyFocusXp(after) - dailyFocusXp(before);
      g.minutesAfter = after;
      g.fullMin += seg(0, DAILY_FULL_MIN);
      g.halfMin += seg(DAILY_FULL_MIN, DAILY_HALF_MIN);
      g.noneMin += seg(DAILY_HALF_MIN, Infinity);
      groups.set(key, g);
    }
    for (const g of groups.values()) g.cap = g.fullMin + g.halfMin + g.noneMin > 0 && g.fullMin === 0 && g.halfMin === 0 ? 'Daily limit reached' : g.halfMin > 0 || g.noneMin > 0 ? 'Reduced rate' : 'None applied';
    out.set(day, [...groups.values()]);
  }
  return out;
}

/** Dates (learning-day keys) when each level was first reached. */
export function levelMilestones(ledger: LedgerEntry[]): Array<{ level: number; day: string }> {
  const perDay = new Map<string, number>();
  for (const e of new Map(ledger.map((x) => [x.id, x])).values()) {
    if (e.ruleId === FOCUS_RULE.id && e.ruleVersion === FOCUS_RULE.version) perDay.set(e.period, (perDay.get(e.period) ?? 0) + e.units);
  }
  const quests = new Map<string, number>();
  for (const e of new Map(ledger.map((x) => [x.id, x])).values()) if (e.ruleId === 'quest' && e.ruleVersion === 1) { quests.set(e.period, (quests.get(e.period) ?? 0) + e.units); if (!perDay.has(e.period)) perDay.set(e.period, 0); }
  let xp = 0, level = 1;
  const out: Array<{ level: number; day: string }> = [];
  for (const [day, ms] of [...perDay].sort(([a], [b]) => a.localeCompare(b))) {
    xp += dailyFocusXp(Math.floor(ms / 60000)) + (quests.get(day) ?? 0);
    const l = levelFor(xp).level;
    for (let k = level + 1; k <= l; k++) out.push({ level: k, day });
    level = l;
  }
  return out;
}

export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type Achievement = { key: string; name: string; rarity: Rarity; criterion: string; unlockedOn: string | null };

/** Settled focus, allocated once across all sessions, less time with gamification off. Rewards use only this. */
export function eligibleSpans(settled: Interval[], off: OffPeriod[], now: number): FocusSpan[] {
  const focus = settled.filter((i) => i.phase === 'focus');
  if (!focus.length) return [];
  return subtractOff(allocate(focusSpans(focus, Math.min(...focus.map((i) => i.startAt)), now + 1, now)), off).sort((a, b) => a.start - b.start);
}

/**
 * Achievements from settled, eligible facts only (module review H5): a running or unreviewed
 * session, time with gamification off and evidence recorded while off unlock nothing.
 * `demonstrations` are the instants each skill was first demonstrated, as recorded.
 */
export function achievements(settled: Interval[], demonstrations: number[], now: number, off: OffPeriod[] = []): Achievement[] {
  const spans = eligibleSpans(settled, off, now);
  const isOff = (t: number) => off.some((p) => t >= p.from && (p.to === null || t < p.to));
  const demo = demonstrations.filter((t) => !isOff(t)).sort((a, b) => a - b).map(learningDayKey);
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
