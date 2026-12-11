import { describe, expect, it } from 'vitest';
import {
  addDays, bucketBounds, coverageSeries, dayStartOf, finishedIn, firstReviews, measureSeries, periodFor, rangeLabel, readingChanged,
  seriesChange, shiftPeriod, sumBuckets, termError, timeBuckets, unsettled, type AcademyObservation, type ReadingObs
} from '../src/observatory';
import type { Interval } from '../src/session';

const MIN = 60000;
const iv = (id: string, sid: string, act: string, kind: 'study' | 'practice', a: number, b: number | null, phase: 'focus' | 'break' = 'focus'): Interval =>
  ({ id, sessionId: sid, activityId: act, kind, phase, block: 1, scheduled: false, startAt: a, endAt: b, deadlineAt: null });
const at = (s: string) => Date.parse(s); // ISO with zone

describe('periods', () => {
  it('a day runs 04:00 to 04:00 London, including 25-hour days', () => {
    // Clocks go back at 02:00 on Sunday 25 October, inside the learning day that began Saturday 04:00.
    const p = periodFor('day', at('2026-10-24T12:00:00Z'));
    expect(p.first).toBe('2026-10-24');
    expect((p.end - p.start) / 3600000).toBe(25);
    expect(p.start).toBe(at('2026-10-24T03:00:00Z')); // 04:00 BST
    expect(p.end).toBe(at('2026-10-25T04:00:00Z')); // 04:00 GMT
  });
  it('before 04:00 belongs to the previous day', () => {
    expect(periodFor('day', at('2026-12-08T03:59:00Z')).first).toBe('2026-12-07');
  });
  it('a week starts Monday 04:00 and labels its dates', () => {
    const p = periodFor('week', at('2026-11-05T10:00:00Z'));
    expect([p.first, p.last]).toEqual(['2026-11-02', '2026-11-08']);
    expect(p.label).toBe('2–8 November 2026');
    expect(shiftPeriod(p, 1)!.first).toBe('2026-11-09');
    expect(rangeLabel('2026-11-30', '2026-12-06')).toBe('30 November – 6 December 2026');
    expect(rangeLabel('2026-12-28', '2027-01-03')).toBe('28 December 2026 – 3 January 2027');
  });
  it('a term ends at 04:00 after its last date, and weekly buckets are clipped to it', () => {
    const t = { name: 'Spring', first: '2027-01-06', last: '2027-01-20' };
    const p = periodFor('term', 0, t);
    expect(p.end).toBe(dayStartOf('2027-01-21'));
    const b = bucketBounds(p);
    expect(b[0]!.start).toBe(p.start);
    expect(b[b.length - 1]!.end).toBe(p.end);
    expect(b).toHaveLength(3);
    expect(shiftPeriod(p, 1, [t, { name: 'Summer', first: '2027-04-19', last: '2027-05-28' }])!.term!.name).toBe('Summer');
    expect(shiftPeriod(p, -1, [t])).toBeNull();
  });
  it('checks term dates', () => {
    expect(termError({ name: '', first: '2027-01-01', last: '2027-01-02' })).toMatch(/name/);
    expect(termError({ name: 'A', first: '2027-02-30', last: '2027-03-01' })).toMatch(/dates/);
    expect(termError({ name: 'A', first: '2027-03-01', last: '2027-02-01' })).toMatch(/on or after/);
    expect(termError({ name: 'A', first: '2027-01-01', last: '2027-01-01' }, [{ name: 'a', first: '', last: '' }])).toMatch(/already/);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
});

describe('focus time', () => {
  it('splits a session at 04:00: ten minutes on each learning day, one session in both', () => {
    // Sunday 03:50 to 04:10 London (GMT in December).
    const ivs = [iv('a', 's1', 'piano', 'practice', at('2026-12-06T03:50:00Z'), at('2026-12-06T04:10:00Z'))];
    const week = periodFor('week', at('2026-12-02T12:00:00Z'));
    const b = timeBuckets(ivs, week, Date.now());
    const sat = b.find((x) => x.key === '2026-12-05')!, sun = b.find((x) => x.key === '2026-12-06')!;
    expect(sat.practice).toBe(10 * MIN);
    expect(sun.practice).toBe(10 * MIN);
    expect(sat.sessions).toEqual(['s1']);
    expect(sun.sessions).toEqual(['s1']);
  });
  it('counts overlapping time once, excludes breaks, and activities partition the total', () => {
    const t = at('2026-12-09T10:00:00Z');
    const ivs = [
      iv('a', 's1', 'maths', 'study', t, t + 60 * MIN),
      iv('b', 's2', 'piano', 'practice', t + 30 * MIN, t + 90 * MIN),
      iv('c', 's1', 'maths', 'study', t + 90 * MIN, t + 100 * MIN, 'break')
    ];
    const [d] = timeBuckets(ivs, periodFor('day', t), t + 200 * MIN);
    expect(d!.study + d!.practice).toBe(90 * MIN);
    expect(d!.byActivity.maths!.study + d!.byActivity.piano!.practice).toBe(90 * MIN);
    expect(sumBuckets([d!, d!]).study).toBe(60 * MIN);
  });
  it('reports a day with no sessions as zero, and separates running and awaiting-review time', () => {
    const t = at('2026-12-09T10:00:00Z');
    expect(timeBuckets([], periodFor('day', t), t)[0]).toMatchObject({ study: 0, practice: 0, sessions: [] });
    const ivs = [iv('a', 'run', 'maths', 'study', t, null), iv('b', 'rev', 'cs', 'study', t - 60 * MIN, t - 30 * MIN)];
    expect(unsettled(ivs, new Set(['run']), new Set(['rev']), periodFor('day', t), t + 15 * MIN)).toEqual({ running: 15 * MIN, awaiting: 30 * MIN });
  });
});

describe('Academy history', () => {
  const obs = (on: string, topics: AcademyObservation['topics']): AcademyObservation => ({ subject: 'maths', observedOn: on, fetchedAt: 0, topics });
  const h = [
    obs('2026-12-01', [['a', null, 0, 0], ['b', '2026-11-20', 1, 0], ['c', null, null, 0]]),
    obs('2026-12-08', [['a', '2026-12-05', 1, 0], ['b', '2026-12-07', 2, 0], ['c', null, null, 1], ['d', '2026-12-08', 1, 0]])
  ];
  it('gives coverage at each observation and marks roster changes', () => {
    expect(coverageSeries(h)).toEqual([
      { observedOn: '2026-12-01', reviewed: 1, roster: 3, unresolved: 0, rosterChanged: false },
      { observedOn: '2026-12-08', reviewed: 3, roster: 4, unresolved: 1, rosterChanged: true }
    ]);
  });
  it('finds first reviews only for topics seen unreviewed before, dated by the Sheet when it fits', () => {
    expect(firstReviews(h)).toEqual([{ subject: 'maths', topicId: 'a', on: '2026-12-05' }]);
  });
});

describe('Forge and Athena', () => {
  it('compares only the same measure in the same context', () => {
    const m = (id: string, key: string, ctx: string, v: number, on: string) => ({ id, measureKey: key, context: ctx, value: v, observedOn: on, createdAt: 0 });
    const s = measureSeries([m('1', 'tempo', 'C major, both hands', 72, '2026-11-03'), m('2', 'tempo', 'C major, right hand', 90, '2026-11-04'), m('3', 'tempo', 'C major, Both hands', 80, '2026-11-06')]);
    expect(s.size).toBe(2);
    const both = [...s.values()].find((x) => x.length === 2)!;
    expect(seriesChange(both, '2026-11-02', '2026-11-08')).toMatchObject({ from: { value: 72 }, to: { value: 80 } });
    expect(seriesChange(both, '2026-11-05', '2026-11-08')).toBeNull();
  });
  it('counts a finish only for a dated change to Finished', () => {
    const o = (id: string, item: string, t: number, status: ReadingObs['status']): ReadingObs => ({ id, itemId: item, observedAt: t, status, progress: { unit: null, value: null, total: null } });
    const list = [o('1', 'x', 10, 'in-progress'), o('2', 'x', 20, 'finished'), o('3', 'y', 15, 'finished'), o('4', 'x', 30, 'finished')];
    expect(finishedIn(list, { start: 0, end: 100 }).map((r) => r.id)).toEqual(['2']);
    expect(readingChanged(null, { status: 'want', progress: { unit: 'pages', value: null, total: 240 } })).toBe(false);
    expect(readingChanged({ status: 'in-progress', progress: { unit: 'pages', value: 80, total: 240 } }, { status: 'in-progress', progress: { unit: 'pages', value: 83, total: 240 } })).toBe(true);
  });
});
