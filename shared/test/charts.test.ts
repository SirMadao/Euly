import { describe, expect, it } from 'vitest';
import { allocation, clipTo, dayRows, monthlySeries, shareBy, yearHeatmap, type FocusSpan, type SleepNight } from '../src';

const T = (s: string) => Date.parse(`${s}Z`);
const H = 3600_000;
let n = 0;
const span = (a: string, b: string, activityId = 'maths', kind: 'study' | 'practice' = 'study'): FocusSpan =>
  ({ start: T(a), end: T(b), activityId, kind, sessionId: `s${++n}`, intervalId: `i${n}`, intervalStart: T(a) }) as FocusSpan;
const night = (bed: string, wake: string): SleepNight => ({ day: wake.slice(0, 10), bed: { id: 'b', kind: 'bed', at: T(bed) }, wake: { id: 'w', kind: 'wake', at: T(wake) }, betweenMs: T(wake) - T(bed) });

describe('observatory charts', () => {
  it('day rows split at 04:00 London and count overlapping focus once', () => {
    const rows = dayRows([span('2026-12-07T03:00', '2026-12-07T05:00'), span('2026-12-07T10:00', '2026-12-07T11:00'), span('2026-12-07T10:30', '2026-12-07T11:30', 'cs')], T('2026-12-06T04:00'), T('2026-12-08T04:00'));
    expect(rows.map((r) => r.key)).toEqual(['2026-12-06', '2026-12-07']);
    expect(rows[0]!.total).toBe(1 * H); // 03:00-04:00 belongs to the 6th
    expect(rows[1]!.total).toBe(1 * H + 1.5 * H); // 04:00-05:00 plus 10:00-11:30 once
    expect(rows[1]!.segments[0]!.from).toBe(0);
  });

  it('a clock-change day is 25 hours long', () => {
    const [d] = dayRows([], T('2026-10-25T03:00'), T('2026-10-25T05:00'));
    expect(d!.end - d!.start).toBe(25 * H);
  });

  it('shares by group sum to one and sort largest first', () => {
    const s = shareBy([span('2026-12-07T10:00', '2026-12-07T13:00'), span('2026-12-07T14:00', '2026-12-07T15:00', 'piano', 'practice')], T('2026-12-01T04:00'), T('2026-12-31T04:00'), (x) => x.activityId);
    expect(s.map((x) => x.key)).toEqual(['maths', 'piano']);
    expect(s[0]!.share).toBeCloseTo(0.75);
    expect(shareBy([], 0, 1, () => 'x')).toEqual([]);
  });

  it('year heatmap covers every day, Monday-start weeks, quartile levels', () => {
    const h = yearHeatmap([span('2026-01-05T10:00', '2026-01-05T11:00'), span('2026-03-02T10:00', '2026-03-02T14:00')], 2026);
    expect(h.cells).toHaveLength(365);
    expect(h.cells[0]).toMatchObject({ key: '2026-01-01', weekday: 3, week: 0 }); // Thu 1 Jan 2026
    expect(h.cells.find((c) => c.key === '2026-01-05')).toMatchObject({ weekday: 0, week: 1, level: 1 });
    expect(h.cells.find((c) => c.key === '2026-03-02')!.level).toBe(4);
    expect(h.activeDays).toBe(2);
    expect(h.total).toBe(5 * H);
  });

  it('allocation fills the real week: focus, sleep not under focus, then untracked', () => {
    const from = T('2026-12-07T04:00'), to = T('2026-12-14T04:00');
    const a = allocation([span('2026-12-07T23:00', '2026-12-08T00:00')], [night('2026-12-07T23:30', '2026-12-08T07:30')], from, to, (s) => s.kind);
    expect(a.total).toBe(168 * H);
    expect(a.parts).toEqual([{ key: 'study', ms: 1 * H }, { key: 'Sleep', ms: 7.5 * H }, { key: 'Untracked', ms: 159.5 * H }]);
    expect(allocation([], [], T('2026-03-23T04:00'), T('2026-03-30T03:00'), () => 'x').total).toBe(167 * H);
  });

  it('monthly series groups by month and never counts the future', () => {
    const now = T('2026-12-10T12:00');
    const m = monthlySeries([span('2026-11-30T10:00', '2026-11-30T12:00'), span('2026-12-10T11:00', '2026-12-10T13:00', 'piano', 'practice')], now, 3, (s) => s.kind);
    expect(m.months.map((x) => x.key)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(m.months[1]!.values).toEqual({ study: 2 * H });
    expect(m.months[2]!.values).toEqual({ practice: 1 * H });
    expect(m.keys).toEqual(['practice', 'study']);
    expect(monthlySeries([], T('2027-01-15T12:00'), 2, () => 'x').months.map((x) => x.key)).toEqual(['2026-12', '2027-01']);
  });

  it('clipTo gives 0..1 offsets inside the window', () => {
    expect(clipTo([{ start: 0, end: 50 }, { start: 150, end: 200 }], 25, 125)).toEqual([{ start: 0, end: 50, from: 0, to: 0.25 }]);
  });
});
