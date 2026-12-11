/**
 * Observatory: reporting periods, focus-time buckets and dated observations
 * (design/screens/observatory.md). Pure functions; the app supplies records.
 */
import { learningDayKey, learningDayStart, londonInstant, nextLearningDayStart, DAY_START_HOUR } from './day';
import { weekEnd, weekStart } from './odyssey';
import { allocate, focusSpans, type FocusSpan, type Interval } from './session';
import { statusOf, type Topic } from './academy';
import type { Progress, ItemStatus } from './athena';

// ---------- periods ----------

export type PeriodKind = 'day' | 'week' | 'term';
/** A term Dan defines: inclusive first and last learning dates (YYYY-MM-DD). */
export type Term = { name: string; first: string; last: string };
export type Period = { kind: PeriodKind; start: number; end: number; first: string; last: string; label: string; term?: Term };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const parts = (key: string) => key.split('-').map(Number) as [number, number, number];
/** 04:00 London on a calendar date. */
export const dayStartOf = (key: string) => { const [y, m, d] = parts(key); return londonInstant(y, m, d, DAY_START_HOUR); };
export function addDays(key: string, n: number): string {
  const [y, m, d] = parts(key);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
const validDate = (s: string) => DATE.test(s) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const weekday = (key: string) => WEEKDAYS[new Date(`${key}T12:00:00Z`).getUTCDay()]!;
export function dateLabel(key: string, withYear = true): string {
  const [y, m, d] = parts(key);
  return `${d} ${MONTHS[m - 1]}${withYear ? ` ${y}` : ''}`;
}
/** "2–8 November 2026", "30 November – 6 December 2026", "29 December 2026 – 4 January 2027". */
export function rangeLabel(first: string, last: string): string {
  if (first === last) return `${weekday(first)} ${dateLabel(first)}`;
  const [y1, m1, d1] = parts(first);
  const [y2, m2] = parts(last);
  if (y1 !== y2) return `${dateLabel(first)} – ${dateLabel(last)}`;
  if (m1 !== m2) return `${dateLabel(first, false)} – ${dateLabel(last)}`;
  return `${d1}–${dateLabel(last)}`;
}

export function termError(t: Term, others: Term[] = []): string | null {
  if (!t.name.trim()) return 'Give the term a name.';
  if (!validDate(t.first) || !validDate(t.last)) return 'Enter the first and last dates.';
  if (t.last < t.first) return 'The last date must be on or after the first date.';
  if (others.some((o) => o.name.trim().toLowerCase() === t.name.trim().toLowerCase())) return 'Another term already has this name.';
  return null;
}

export function periodFor(kind: PeriodKind, anchor: number, term?: Term): Period {
  if (kind === 'term') {
    if (!term) throw new Error('A term period needs a term');
    return { kind, start: dayStartOf(term.first), end: dayStartOf(addDays(term.last, 1)), first: term.first, last: term.last, label: `${term.name} · ${rangeLabel(term.first, term.last)}`, term };
  }
  const start = kind === 'day' ? learningDayStart(anchor) : weekStart(anchor);
  const end = kind === 'day' ? nextLearningDayStart(start) : weekEnd(start);
  const first = learningDayKey(start), last = learningDayKey(end - 1);
  return { kind, start, end, first, last, label: rangeLabel(first, last) };
}

/** The neighbouring day or week; for terms, the neighbouring term by first date (null if none). */
export function shiftPeriod(p: Period, dir: -1 | 1, terms: Term[] = []): Period | null {
  if (p.kind === 'day') return periodFor('day', dayStartOf(addDays(p.first, dir)));
  if (p.kind === 'week') return periodFor('week', dayStartOf(addDays(p.first, 7 * dir)));
  const sorted = [...terms].sort((a, b) => a.first.localeCompare(b.first));
  const i = sorted.findIndex((t) => t.name === p.term?.name);
  const next = sorted[i + dir];
  return next ? periodFor('term', 0, next) : null;
}

/** "So far" while the period is still running. */
export const isCurrent = (p: Period, now: number) => now >= p.start && now < p.end;

// ---------- focus time ----------

export type KindTotals = { study: number; practice: number };
export type Bucket = {
  key: string; label: string; start: number; end: number;
  study: number; practice: number;
  byActivity: Record<string, KindTotals>;
  sessions: string[];
};

/** Buckets for a period: activities for a day, days for a week, weeks (clipped to the term) for a term. */
export function bucketBounds(p: Period): Array<{ key: string; label: string; start: number; end: number }> {
  if (p.kind === 'day') return [{ key: p.first, label: `${weekday(p.first)} ${dateLabel(p.first, false)}`, start: p.start, end: p.end }];
  const out: Array<{ key: string; label: string; start: number; end: number }> = [];
  if (p.kind === 'week') {
    for (let s = p.start; s < p.end; s = nextLearningDayStart(s)) {
      const k = learningDayKey(s);
      out.push({ key: k, label: `${weekday(k)} ${parts(k)[2]}`, start: s, end: nextLearningDayStart(s) });
    }
    return out;
  }
  for (let w = weekStart(p.start); w < p.end; w = weekEnd(w)) {
    const s = Math.max(w, p.start), e = Math.min(weekEnd(w), p.end);
    const a = learningDayKey(s), b = learningDayKey(e - 1);
    out.push({ key: a, label: a === b ? dateLabel(a, false) : `${parts(a)[2]} ${MONTHS[parts(a)[1] - 1]!.slice(0, 3)} – ${parts(b)[2]} ${MONTHS[parts(b)[1] - 1]!.slice(0, 3)}`, start: s, end: e });
  }
  return out;
}

/**
 * Credited focus time per bucket. One allocation for the whole period (each instant counted
 * once, break time excluded), then split at bucket boundaries, so buckets, activities and kinds
 * all partition the same total. A session across 04:00 counts on both learning days.
 */
export function timeBuckets(intervals: Interval[], p: Period, now: number): Bucket[] {
  const spans = allocate(focusSpans(intervals, p.start, p.end, now));
  return bucketBounds(p).map((b) => {
    const out: Bucket = { ...b, study: 0, practice: 0, byActivity: {}, sessions: [] };
    const seen = new Set<string>();
    for (const s of spans) {
      const d = Math.min(s.end, b.end) - Math.max(s.start, b.start);
      if (d <= 0) continue;
      out[s.kind] += d;
      const a = (out.byActivity[s.activityId] ??= { study: 0, practice: 0 });
      a[s.kind] += d;
      if (!seen.has(s.sessionId)) { seen.add(s.sessionId); out.sessions.push(s.sessionId); }
    }
    return out;
  });
}

export const sumBuckets = (bs: Bucket[]): KindTotals => bs.reduce((t, b) => ({ study: t.study + b.study, practice: t.practice + b.practice }), { study: 0, practice: 0 });

/** Focus time in the period that is not settled yet: still running, or finished and awaiting review. */
export function unsettled(intervals: Interval[], running: ReadonlySet<string>, awaiting: ReadonlySet<string>, p: Period, now: number): { running: number; awaiting: number } {
  const total = (ids: ReadonlySet<string>) => allocate(focusSpans(intervals.filter((i) => ids.has(i.sessionId)), p.start, p.end, now)).reduce((n, s: FocusSpan) => n + s.end - s.start, 0);
  return { running: total(running), awaiting: total(awaiting) };
}

// ---------- Academy history ----------

/** One topic as observed on a date: id, last reviewed, # of reviews, and whether the record needs checking. */
export type TopicObs = [id: string, lastReviewed: string | null, reviews: number | null, check: 0 | 1];
export type AcademyObservation = { subject: string; observedOn: string; fetchedAt: number; topics: TopicObs[] };

export function observeTopics(topics: Topic[], today: string): TopicObs[] {
  return topics.filter((t) => !t.duplicateOf).map((t) => [t.id, t.lastReviewed, t.reviews, statusOf(t, today) === 'check' ? 1 : 0]);
}
const reviewedObs = (o: TopicObs) => o[3] === 0 && (o[1] !== null || (o[2] ?? 0) > 0);

export type CoveragePoint = { observedOn: string; reviewed: number; roster: number; unresolved: number; rosterChanged: boolean };
/** Coverage at each observation: distinct topics ever reviewed over the roster seen that day. */
export function coverageSeries(obs: AcademyObservation[]): CoveragePoint[] {
  const sorted = [...obs].sort((a, b) => a.observedOn.localeCompare(b.observedOn));
  let prevRoster: string | null = null;
  return sorted.map((o) => {
    const roster = o.topics.map((t) => t[0]).sort().join('|');
    const point = { observedOn: o.observedOn, reviewed: o.topics.filter(reviewedObs).length, roster: o.topics.length, unresolved: o.topics.filter((t) => t[3] === 1).length, rosterChanged: prevRoster !== null && prevRoster !== roster };
    prevRoster = roster;
    return point;
  });
}

/**
 * Topics whose first recorded review falls between two observations: never reviewed in the
 * earlier one, reviewed in the later one. Dated by the Sheet's review date when it lies in that
 * window, otherwise by the later observation's date. A topic first seen after a roster change
 * has no earlier observation, so it is not counted.
 */
export function firstReviews(obs: AcademyObservation[]): Array<{ subject: string; topicId: string; on: string }> {
  const out: Array<{ subject: string; topicId: string; on: string }> = [];
  const bySubject = new Map<string, AcademyObservation[]>();
  for (const o of obs) bySubject.set(o.subject, [...(bySubject.get(o.subject) ?? []), o]);
  for (const [subject, list] of bySubject) {
    list.sort((a, b) => a.observedOn.localeCompare(b.observedOn));
    for (let i = 1; i < list.length; i++) {
      const before = new Map(list[i - 1]!.topics.map((t) => [t[0], t]));
      for (const t of list[i]!.topics) {
        const b = before.get(t[0]);
        if (!b || b[3] === 1 || reviewedObs(b) || !reviewedObs(t)) continue;
        const on = t[1] && t[1] >= list[i - 1]!.observedOn && t[1] <= list[i]!.observedOn ? t[1] : list[i]!.observedOn;
        out.push({ subject, topicId: t[0], on });
      }
    }
  }
  return out;
}

/** Current-state cadence: how many topics were last reviewed on each date in [first, last]. */
export function lastReviewedByDate(topics: Topic[], first: string, last: string): Array<{ date: string; topics: Topic[] }> {
  const m = new Map<string, Topic[]>();
  for (const t of topics) if (!t.duplicateOf && t.lastReviewed && t.lastReviewed >= first && t.lastReviewed <= last) m.set(t.lastReviewed, [...(m.get(t.lastReviewed) ?? []), t]);
  return [...m.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, ts]) => ({ date, topics: ts }));
}

// ---------- Forge ----------

export type MeasureObs = { id: string; measureKey: string; context: string; value: number; observedOn: string; createdAt: number; unit?: string };
/** Comparable series: same measure, same context and same unit (as recorded) only. */
export function measureSeries(ms: MeasureObs[]): Map<string, MeasureObs[]> {
  const out = new Map<string, MeasureObs[]>();
  for (const m of [...ms].sort((a, b) => a.observedOn.localeCompare(b.observedOn) || a.createdAt - b.createdAt)) {
    const k = `${m.measureKey}\u0000${m.context.trim().toLowerCase()}\u0000${(m.unit ?? '').trim().toLowerCase()}`;
    out.set(k, [...(out.get(k) ?? []), m]);
  }
  return out;
}
/** First and last observation of one series within [first, last], if there are two on different records. */
export function seriesChange(series: MeasureObs[], first: string, last: string): { from: MeasureObs; to: MeasureObs } | null {
  const inside = series.filter((m) => m.observedOn >= first && m.observedOn <= last);
  return inside.length >= 2 ? { from: inside[0]!, to: inside[inside.length - 1]! } : null;
}

// ---------- Athena ----------

export type ReadingObs = { id: string; itemId: string; observedAt: number; status: ItemStatus; progress: Progress };
/** A dated transition to Finished, never inferred from a progress value. */
export function finishedIn(obs: ReadingObs[], p: Pick<Period, 'start' | 'end'>): ReadingObs[] {
  const byItem = new Map<string, ReadingObs[]>();
  for (const o of [...obs].sort((a, b) => a.observedAt - b.observedAt)) byItem.set(o.itemId, [...(byItem.get(o.itemId) ?? []), o]);
  const out: ReadingObs[] = [];
  for (const list of byItem.values()) {
    list.forEach((o, i) => {
      if (o.status === 'finished' && (i === 0 ? false : list[i - 1]!.status !== 'finished') && o.observedAt >= p.start && o.observedAt < p.end) out.push(o);
    });
  }
  return out;
}

/** Should a change to an item be recorded as a new observation? Only progress or status changes. */
export function readingChanged(before: { status: ItemStatus; progress: Progress } | null, after: { status: ItemStatus; progress: Progress }): boolean {
  if (!before) return after.progress.value !== null || after.status !== 'want';
  const a = before.progress, b = after.progress;
  return before.status !== after.status || a.unit !== b.unit || a.value !== b.value || a.total !== b.total;
}
