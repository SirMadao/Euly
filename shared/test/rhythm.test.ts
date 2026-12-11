import { describe, expect, it } from 'vitest';
import { creditedIn, daySummary, nights, plansOn, stepState, wakeBeforeBed, weekdayOf, type RoutinePlan } from '../src';

const T = (s: string) => Date.parse(`${s}Z`); // December: London is GMT
const span = (sessionId: string, a: string, b: string, activityId = 'piano') => ({ sessionId, activityId, start: T(a), end: T(b) }) as never;

describe('rhythm', () => {
  it('a plan applies from its effective day forward and only on its weekdays', () => {
    const plans: RoutinePlan[] = [
      { routineId: 'r', effectiveFrom: '2026-12-01', name: 'Morning', part: 'morning', weekdays: [1, 2, 3, 4, 5], steps: [], retired: false },
      { routineId: 'r', effectiveFrom: '2026-12-10', name: 'Morning v2', part: 'morning', weekdays: [5], steps: [], retired: false }
    ];
    expect(weekdayOf('2026-12-11')).toBe(5);
    expect(plansOn(plans, '2026-12-09').map((p) => p.name)).toEqual(['Morning']);
    expect(plansOn(plans, '2026-12-10')).toEqual([]); // Thursday, v2 is Fridays only
    expect(plansOn(plans, '2026-12-11').map((p) => p.name)).toEqual(['Morning v2']);
  });
  it('credited time is counted inside the 04:00 learning day and split at the boundary', () => {
    const spans = [span('a', '2026-12-11T03:50:00', '2026-12-11T04:10:00'), span('b', '2026-12-11T09:00:00', '2026-12-11T09:02:00'), span('c', '2026-12-11T10:00:00', '2026-12-11T11:00:00', 'maths')];
    expect(creditedIn(spans, 'piano', '2026-12-11')).toEqual({ ms: 12 * 60_000, sessions: ['a', 'b'] });
    expect(creditedIn(spans, 'piano', '2026-12-10').ms).toBe(10 * 60_000);
  });
  it('a step is done from settled credited time; a running timer shows running; a check needs Dan', () => {
    const step = { key: 's', text: 'Piano', kind: 'activity' as const, activityId: 'piano', minutes: 10 };
    expect(stepState(step, '2026-12-11', false, [span('a', '2026-12-11T09:00:00', '2026-12-11T09:12:00')], null)).toMatchObject({ kind: 'done', how: 'sanctuary', ms: 12 * 60_000 });
    expect(stepState(step, '2026-12-11', false, [span('a', '2026-12-11T09:00:00', '2026-12-11T09:08:00')], null)).toMatchObject({ kind: 'partial', ms: 8 * 60_000 });
    expect(stepState(step, '2026-12-11', false, [], 'piano')).toEqual({ kind: 'running' });
    expect(stepState({ key: 'b', text: 'Breakfast', kind: 'check' }, '2026-12-11', true, [], null)).toEqual({ kind: 'done', how: 'check' });
  });
  it('sleep pairs group under the learning day of waking; 03:30 belongs to the day before', () => {
    const n = nights([{ id: 'b1', kind: 'bed', at: T('2026-12-10T23:15:00') }, { id: 'w1', kind: 'wake', at: T('2026-12-11T07:05:00') }, { id: 'b2', kind: 'bed', at: T('2026-12-11T23:00:00') }, { id: 'w2', kind: 'wake', at: T('2026-12-12T03:30:00') }, { id: 'b3', kind: 'bed', at: T('2026-12-12T23:00:00') }]);
    expect(n.map((x) => [x.day, x.bed?.id ?? null, x.wake?.id ?? null, x.betweenMs])).toEqual([
      ['2026-12-11', 'b1', 'w1', (7 * 60 + 50) * 60_000],
      ['2026-12-11', 'b2', 'w2', 4.5 * 3600_000],
      ['2026-12-12', 'b3', null, null]
    ]);
    expect(wakeBeforeBed(T('2026-12-11T23:00:00'), T('2026-12-11T07:00:00'))).toBe(true);
  });
  it('a rest or blank day is never a failure', () => {
    expect(daySummary(true, [{ name: 'Morning routine', done: 0, of: 3 }], false)).toBe('Rest day');
    expect(daySummary(false, [{ name: 'Morning routine', done: 0, of: 3 }], false)).toBe('No entries');
    expect(daySummary(false, [{ name: 'Morning routine', done: 2, of: 3 }], false)).toBe('Morning routine, 2 of 3 steps recorded');
    expect(daySummary(false, [], false)).toBe('Nothing planned');
  });
});
