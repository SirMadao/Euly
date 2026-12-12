// Observatory charts: pure calculations behind the five reference views (ChatGPT, 2026-12-12).
// Every figure comes from recorded facts: credited focus spans, Rhythm sleep, saved calendar
// events. Overlapping focus is counted once per instant (allocate), learning days run 04:00 to
// 04:00 Europe/London, and a clock-change week has its real length (167 or 169 hours).
import { learningDaysBetween, londonInstant, londonParts } from './day';
import { allocate, type FocusSpan } from './session';
import type { SleepNight } from './rhythm';

export type Seg = { start: number; end: number };
export type DayRow = { key: string; start: number; end: number; segments: Array<FocusSpan & { from: number; to: number }>; total: number };

/** One row per learning day in [from, to): credited focus clipped to the day, as 0..1 offsets. */
export function dayRows(spans: FocusSpan[], from: number, to: number): DayRow[] {
  const flat = allocate(spans);
  return learningDaysBetween(from, to).map((d) => {
    const len = d.end - d.start;
    const segments = flat
      .filter((s) => s.end > d.start && s.start < d.end)
      .map((s) => { const a = Math.max(s.start, d.start), b = Math.min(s.end, d.end); return { ...s, start: a, end: b, from: (a - d.start) / len, to: (b - d.start) / len }; });
    return { ...d, segments, total: segments.reduce((t, s) => t + (s.end - s.start), 0) };
  });
}

export type Share = { key: string; ms: number; share: number };
/** Credited focus in [from, to) grouped by `group`, largest first; shares sum to 1 when anything was recorded. */
export function shareBy(spans: FocusSpan[], from: number, to: number, group: (s: FocusSpan) => string): Share[] {
  const by = new Map<string, number>();
  for (const s of allocate(spans)) {
    const a = Math.max(s.start, from), b = Math.min(s.end, to);
    if (b > a) by.set(group(s), (by.get(group(s)) ?? 0) + (b - a));
  }
  const total = [...by.values()].reduce((t, v) => t + v, 0);
  return [...by].map(([key, ms]) => ({ key, ms, share: total ? ms / total : 0 })).sort((x, y) => y.ms - x.ms || x.key.localeCompare(y.key));
}

export type HeatCell = { key: string; ms: number; level: 0 | 1 | 2 | 3 | 4; week: number; weekday: number };
/**
 * Every learning day of a calendar year with its credited focus. Columns are Monday-start weeks;
 * level 0 is no focus, 1-4 spread by rank among the days that had any, so one long day can't flatten the rest.
 */
export function yearHeatmap(spans: FocusSpan[], year: number): { cells: HeatCell[]; activeDays: number; total: number } {
  const from = londonInstant(year, 1, 1, 4), to = londonInstant(year + 1, 1, 1, 4);
  const rows = dayRows(spans, from, to);
  const sorted = rows.map((r) => r.total).filter((v) => v > 0).sort((a, b) => a - b);
  // Rank among active days (ties take the highest rank): the busiest day is always level 4.
  const rank = (v: number) => { let i = sorted.length - 1; while (i > 0 && sorted[i]! > v) i--; return i; };
  const levelOf = (v: number) => (v <= 0 ? 0 : sorted.length === 1 ? 4 : 1 + Math.round((3 * rank(v)) / (sorted.length - 1))) as HeatCell['level'];
  const jan1 = (new Date(Date.UTC(year, 0, 1)).getUTCDay() + 6) % 7;
  const cells = rows.map((r, i) => {
    return { key: r.key, ms: r.total, level: levelOf(r.total), week: Math.floor((i + jan1) / 7), weekday: (i + jan1) % 7 };
  });
  return { cells, activeDays: sorted.length, total: sorted.reduce((t, v) => t + v, 0) };
}

export type Allocation = { key: string; ms: number }[];
/**
 * Where the hours of [from, to) went: credited focus by group, then Rhythm sleep where it doesn't
 * overlap focus, then Untracked for the rest. Sums to the window's real length.
 */
export function allocation(spans: FocusSpan[], nights: SleepNight[], from: number, to: number, group: (s: FocusSpan) => string): { parts: Allocation; total: number; sleepNights: number } {
  const focus = allocate(spans).map((s) => ({ start: Math.max(s.start, from), end: Math.min(s.end, to), key: group(s) })).filter((s) => s.end > s.start);
  const sleep = nights.filter((n) => n.bed && n.wake && n.wake.at > n.bed.at).map((n) => ({ start: Math.max(n.bed!.at, from), end: Math.min(n.wake!.at, to) })).filter((s) => s.end > s.start);
  const by = new Map<string, number>();
  for (const f of focus) by.set(f.key, (by.get(f.key) ?? 0) + (f.end - f.start));
  let sleepMs = 0;
  for (const s of union(sleep)) sleepMs += (s.end - s.start) - overlap(s, focus);
  const parts: Allocation = [...by].map(([key, ms]) => ({ key, ms })).sort((a, b) => b.ms - a.ms);
  if (sleepMs > 0) parts.push({ key: 'Sleep', ms: sleepMs });
  const total = to - from;
  const used = parts.reduce((t, p) => t + p.ms, 0);
  parts.push({ key: 'Untracked', ms: Math.max(0, total - used) });
  return { parts, total, sleepNights: sleep.length };
}

function union(segs: Seg[]): Seg[] {
  const out: Seg[] = [];
  for (const s of [...segs].sort((a, b) => a.start - b.start)) {
    const last = out[out.length - 1];
    if (last && s.start <= last.end) last.end = Math.max(last.end, s.end); else out.push({ ...s });
  }
  return out;
}
const overlap = (s: Seg, others: Seg[]) => others.reduce((t, o) => t + Math.max(0, Math.min(s.end, o.end) - Math.max(s.start, o.start)), 0);

export type MonthPoint = { key: string; label: string; start: number; end: number; values: Record<string, number> };
/** Credited focus per calendar month (London, from 04:00 on the 1st) for the `count` months ending with the one containing `now`. */
export function monthlySeries(spans: FocusSpan[], now: number, count: number, group: (s: FocusSpan) => string): { months: MonthPoint[]; keys: string[] } {
  const p = londonParts(now);
  const months: MonthPoint[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const m0 = p.mo - 1 - i, y = p.y + Math.floor(m0 / 12), m = ((m0 % 12) + 12) % 12 + 1;
    const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
    const start = londonInstant(y, m, 1, 4), end = londonInstant(ny, nm, 1, 4);
    months.push({ key: `${y}-${String(m).padStart(2, '0')}`, label: new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString('en-GB', { month: 'short', ...(y !== p.y ? { year: '2-digit' } : {}) }), start, end, values: {} });
  }
  const keys = new Set<string>();
  for (const s of allocate(spans)) {
    for (const mo of months) {
      const a = Math.max(s.start, mo.start), b = Math.min(s.end, Math.min(mo.end, now));
      if (b > a) { const k = group(s); keys.add(k); mo.values[k] = (mo.values[k] ?? 0) + (b - a); }
    }
  }
  return { months, keys: [...keys].sort() };
}

/** Clip items with start/end to [from, to) as 0..1 offsets; for day lanes. */
export function clipTo<T extends Seg>(items: T[], from: number, to: number): Array<T & { from: number; to: number }> {
  const len = to - from;
  return items.filter((x) => x.end > from && x.start < to).map((x) => ({ ...x, from: (Math.max(x.start, from) - from) / len, to: (Math.min(x.end, to) - from) / len }));
}
