import { describe, expect, it } from 'vitest';
import { comparison, comparisonText, findSlots, londonTimeOf, occupiedEnd, plannedByDay, plannedFocusMs, segments, timingProblem, wallTime, weekDays, type Timing } from '../src/chronos';

const pomo: Timing = { mode: 'pomodoro', focusMin: 25, rounds: 2, shortBreak: 5, longBreak: 0, longAfter: null };
const at = (s: string) => Date.parse(s);

describe('Chronos (design/screens/chronos.md)', () => {
  it('10:15, two 25-minute rounds with one 5-minute break: 50 min focus, 55 occupied, ends 11:10', () => {
    const w = wallTime('2027-01-13', '10:15');
    expect(w.kind).toBe('ok');
    const segs = segments((w as { at: number }).at, pomo);
    expect(segs.map((s) => s.kind)).toEqual(['focus', 'break', 'focus']);
    expect(plannedFocusMs(segs)).toBe(50 * 60_000);
    expect(londonTimeOf(occupiedEnd(segs))).toBe('11:10');
  });
  it('clock changes: 01:30 on 28 March 2027 never happens; 01:30 on 31 October 2027 happens twice', () => {
    expect(wallTime('2027-03-28', '01:30').kind).toBe('missing');
    const amb = wallTime('2027-10-31', '01:30');
    expect(amb.kind).toBe('ambiguous');
    expect((amb as { options: Array<{ zone: string }> }).options.map((o) => o.zone)).toEqual(['BST', 'GMT']);
    expect(wallTime('2027-07-01', '25:00').kind).toBe('invalid');
  });
  it('timing rules', () => {
    expect(timingProblem(pomo)).toBeNull();
    expect(timingProblem({ ...pomo, focusMin: 0 })).toMatch(/Focus length/);
    expect(timingProblem({ ...pomo, longAfter: 2, longBreak: 15 })).toMatch(/before the last/);
    expect(timingProblem({ ...pomo, shortBreak: 0 })).toBeNull();
  });
  it('a block crossing 04:00 splits its planned focus between learning days', () => {
    const segs = segments(at('2027-01-14T03:30:00Z'), { mode: 'block', focusMin: 60, rounds: 1, shortBreak: 0, longBreak: 0, longAfter: null });
    expect([...plannedByDay(segs)]).toEqual([['2027-01-13', 30 * 60_000], ['2027-01-14', 30 * 60_000]]);
  });
  it('find a slot: the whole elapsed block must fit between commitments and inside the window', () => {
    const busy = [{ start: at('2027-01-13T09:00:00Z'), end: at('2027-01-13T10:00:00Z'), title: 'School', kind: 'calendar' as const }];
    const slots = findSlots('2027-01-13', { from: '09:00', to: '11:30' }, busy, 55 * 60_000, 0);
    expect(slots.map(londonTimeOf)).toEqual(['10:00']);
  });
  it('planned against actual: 41 inside, 6 outside', () => {
    const s = at('2027-01-13T10:15:00Z'), e = at('2027-01-13T11:10:00Z');
    const span = (a: string, b: string, sessionId = 'x') => ({ start: at(a), end: at(b), sessionId, activityId: 'm', kind: 'study' as const, intervalId: a, intervalStart: at(a) });
    const c = comparison(s, e, [span('2027-01-13T10:20:00Z', '2027-01-13T11:01:00Z'), span('2027-01-13T11:10:00Z', '2027-01-13T11:16:00Z'), span('2027-01-13T10:30:00Z', '2027-01-13T10:50:00Z', 'other')], new Set(['x']));
    expect(comparisonText(50 * 60_000, c, 1, false)).toBe('41 of 50 planned minutes · 6 additional minutes');
    expect(comparisonText(50 * 60_000, c, 0, false)).toBe('No linked session');
  });
  it('the working week runs Monday to Sunday learning days', () => {
    expect(weekDays(at('2027-01-13T12:00:00Z'))).toEqual(['2027-01-11', '2027-01-12', '2027-01-13', '2027-01-14', '2027-01-15', '2027-01-16', '2027-01-17']);
  });
});
