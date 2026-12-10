import { describe, expect, it } from 'vitest';
import {
  allocate, applyOps, finish, focusSpans, focusTotals, learningDayKey, learningDayStart, nextLearningDayStart,
  pause, reconcile, resume, sessionFocusMs, start, startNextBlock, stateOf, type Interval, type Session
} from '../src';

const MIN = 60000;
const t0 = new Date(2026, 11, 10, 9, 0, 0).getTime(); // 09:00 local

function run(opsList: ReturnType<typeof start>) {
  return applyOps({} as Session, [], opsList);
}

describe('learning day', () => {
  it('starts at 04:00 and belongs to the previous date before 04:00', () => {
    expect(learningDayKey(new Date(2026, 11, 10, 3, 59).getTime())).toBe('2026-12-09');
    expect(learningDayKey(new Date(2026, 11, 10, 4, 0).getTime())).toBe('2026-12-10');
    expect(learningDayKey(new Date(2026, 11, 11, 0, 30).getTime())).toBe('2026-12-10');
  });
  it('spans exactly to the next 04:00', () => {
    const s = learningDayStart(t0);
    expect(new Date(s).getHours()).toBe(4);
    expect(new Date(nextLearningDayStart(s)).getDate()).toBe(11);
  });
});

describe('stopwatch', () => {
  it('derives elapsed time from timestamps, through pause and resume', () => {
    let { session, intervals } = run(start('maths', 'study', 'stopwatch', t0));
    expect(stateOf(session, intervals).kind).toBe('focusing');
    ({ session, intervals } = applyOps(session, intervals, pause(session, intervals, t0 + 30 * MIN)));
    expect(stateOf(session, intervals).kind).toBe('paused');
    ({ session, intervals } = applyOps(session, intervals, resume(session, intervals, t0 + 40 * MIN)));
    expect(sessionFocusMs(intervals, t0 + 50 * MIN)).toBe(40 * MIN);
    ({ session, intervals } = applyOps(session, intervals, finish(session, intervals, t0 + 60 * MIN)));
    expect(stateOf(session, intervals).kind).toBe('complete');
    expect(sessionFocusMs(intervals, t0 + 999 * MIN)).toBe(50 * MIN);
  });

  it('keeps counting through sleep (Dan decided sleep time counts)', () => {
    const { session, intervals } = run(start('maths', 'study', 'stopwatch', t0));
    expect(reconcile(session, intervals, t0 + 8 * 60 * MIN)).toEqual([]);
    expect(sessionFocusMs(intervals, t0 + 8 * 60 * MIN)).toBe(8 * 60 * MIN);
  });

  it('splits a session across the 04:00 boundary without changing its length', () => {
    const begin = new Date(2026, 11, 11, 3, 50).getTime();
    let { session, intervals } = run(start('maths', 'study', 'stopwatch', begin));
    ({ session, intervals } = applyOps(session, intervals, finish(session, intervals, begin + 20 * MIN)));
    const day1 = learningDayStart(begin);
    const day2 = nextLearningDayStart(day1);
    const d1 = focusTotals(focusSpans(intervals, day1, day2, begin + 20 * MIN));
    const d2 = focusTotals(focusSpans(intervals, day2, nextLearningDayStart(day2), begin + 20 * MIN));
    expect(d1.total).toBe(10 * MIN);
    expect(d2.total).toBe(10 * MIN);
    expect(sessionFocusMs(intervals, begin + 20 * MIN)).toBe(20 * MIN);
  });
});

describe('timer', () => {
  it('ends at its deadline even if reconciled much later, crediting only the target', () => {
    const { session, intervals } = run(start('maths', 'study', 'timer', t0, 25));
    const ops = reconcile(session, intervals, t0 + 300 * MIN);
    const after = applyOps(session, intervals, ops);
    expect(stateOf(after.session, after.intervals).kind).toBe('complete');
    expect(after.session.endedAt).toBe(t0 + 25 * MIN);
    expect(sessionFocusMs(after.intervals, t0 + 300 * MIN)).toBe(25 * MIN);
  });

  it('freezes the countdown while paused', () => {
    let { session, intervals } = run(start('maths', 'study', 'timer', t0, 25));
    ({ session, intervals } = applyOps(session, intervals, pause(session, intervals, t0 + 10 * MIN)));
    ({ session, intervals } = applyOps(session, intervals, resume(session, intervals, t0 + 60 * MIN)));
    const st = stateOf(session, intervals);
    expect(st.kind === 'focusing' && st.deadlineAt).toBe(t0 + 75 * MIN);
  });

  it('rejects invalid minutes', () => {
    expect(() => start('maths', 'study', 'timer', t0, 0)).toThrow();
    expect(() => start('maths', 'study', 'timer', t0, 2.5)).toThrow();
  });
});

describe('pomodoro', () => {
  it('runs focus, scheduled break, then waits for the next block', () => {
    let { session, intervals } = run(start('maths', 'study', 'pomodoro', t0, 25, 5));
    ({ session, intervals } = applyOps(session, intervals, reconcile(session, intervals, t0 + 27 * MIN)));
    expect(stateOf(session, intervals).kind).toBe('scheduledBreak');
    ({ session, intervals } = applyOps(session, intervals, reconcile(session, intervals, t0 + 90 * MIN)));
    expect(stateOf(session, intervals).kind).toBe('waiting');
    expect(sessionFocusMs(intervals, t0 + 90 * MIN)).toBe(25 * MIN);
    ({ session, intervals } = applyOps(session, intervals, startNextBlock(session, intervals, t0 + 100 * MIN)));
    const st = stateOf(session, intervals);
    expect(st.kind === 'focusing' && st.block).toBe(2);
  });

  it('reconciling twice (two windows) produces the same rows', () => {
    const { session, intervals } = run(start('maths', 'study', 'pomodoro', t0, 25, 5));
    const a = reconcile(session, intervals, t0 + 27 * MIN);
    const b = reconcile(session, intervals, t0 + 28 * MIN);
    expect(a).toEqual(b);
    const once = applyOps(session, intervals, a);
    const twice = applyOps(once.session, once.intervals, b);
    expect(twice.intervals).toHaveLength(once.intervals.length);
  });
});

describe('totals', () => {
  it('never counts overlapping minutes twice', () => {
    const s1: Session = { id: 's1', activityId: 'maths', mode: 'stopwatch', focusMs: null, breakMs: null, startedAt: t0, endedAt: t0 + 60 * MIN };
    const s2: Session = { ...s1, id: 's2', activityId: 'maths' };
    const iv = (id: string, sid: string, a: number, b: number): Interval => ({ id, sessionId: sid, activityId: 'maths', kind: 'study', phase: 'focus', block: 1, scheduled: false, startAt: a, endAt: b, deadlineAt: null });
    const ivs = [iv('a', 's1', t0, t0 + 60 * MIN), iv('b', 's2', t0 + 30 * MIN, t0 + 90 * MIN)];
    const day = learningDayStart(t0);
    const r = focusTotals(focusSpans(ivs, day, nextLearningDayStart(day), t0 + 100 * MIN));
    expect(r.total).toBe(90 * MIN);
    expect(r.byActivity.maths).toBe(90 * MIN);
  });
});

describe('credited-time allocation (review H8)', () => {
  const mk = (id: string, sid: string, activityId: string, kind: 'study' | 'practice', a: number, b: number): Interval => ({ id, sessionId: sid, activityId, kind, phase: 'focus', block: 1, scheduled: false, startAt: a, endAt: b, deadlineAt: null });
  const day = learningDayStart(t0);
  const end = nextLearningDayStart(day);

  it('credits overlapping activities once, so total equals the sum of parts', () => {
    const ivs = [mk('a', 's1', 'maths', 'study', t0, t0 + 30 * MIN), mk('b', 's2', 'piano', 'practice', t0, t0 + 30 * MIN)];
    const t = focusTotals(focusSpans(ivs, day, end, t0 + 60 * MIN));
    expect(t.total).toBe(30 * MIN);
    expect(Object.values(t.byActivity).reduce((x, y) => x + y, 0)).toBe(30 * MIN);
    expect(t.byKind.study + t.byKind.practice).toBe(30 * MIN);
  });

  it('gives the same result in any input order', () => {
    const ivs = [mk('a', 's1', 'maths', 'study', t0, t0 + 40 * MIN), mk('b', 's2', 'piano', 'practice', t0 + 20 * MIN, t0 + 60 * MIN), mk('c', 's3', 'maths', 'study', t0 + 50 * MIN, t0 + 70 * MIN)];
    const a = focusTotals(focusSpans(ivs, day, end, t0));
    const b = focusTotals(focusSpans([...ivs].reverse(), day, end, t0));
    expect(a).toEqual(b);
    expect(a.total).toBe(70 * MIN);
    expect(allocate(focusSpans(ivs, day, end, t0)).every((p, i, arr) => i === 0 || arr[i - 1]!.end <= p.start)).toBe(true);
  });

  it('handles an overlap that straddles 04:00', () => {
    const s = new Date(2026, 11, 11, 3, 40).getTime();
    const ivs = [mk('a', 's1', 'maths', 'study', s, s + 40 * MIN), mk('b', 's2', 'piano', 'practice', s + 10 * MIN, s + 30 * MIN)];
    const d1 = learningDayStart(s);
    const d2 = nextLearningDayStart(d1);
    const t1 = focusTotals(focusSpans(ivs, d1, d2, s + 60 * MIN));
    const t2 = focusTotals(focusSpans(ivs, d2, nextLearningDayStart(d2), s + 60 * MIN));
    expect(t1.total + t2.total).toBe(40 * MIN);
    expect(t1.total).toBe(20 * MIN);
  });

  it('keeps the kind recorded on each interval, whatever the activity is now (review H9)', () => {
    const ivs = [mk('a', 's1', 'piano', 'study', t0, t0 + 30 * MIN)];
    // Piano later becomes "practice": the historical interval still says study.
    expect(focusTotals(focusSpans(ivs, day, end, t0)).byKind.study).toBe(30 * MIN);
  });
});
