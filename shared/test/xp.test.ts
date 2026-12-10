import { describe, expect, it } from 'vitest';
import { dailyFocusXp, derivedId, focusLedger, focusSpans, focusTotals, Hlc, learningDayStart, levelFor, nextLearningDayStart, totalXp, xpToAdvance, type Interval } from '../src';

const MIN = 60000;
const t0 = new Date(2026, 11, 10, 9, 0, 0).getTime();
const focus = (id: string, sid: string, a: number, b: number, activityId = 'maths'): Interval => ({ id, sessionId: sid, activityId, kind: 'study', phase: 'focus', block: 1, scheduled: false, startAt: a, endAt: b, deadlineAt: null });

describe('XP', () => {
  it('derives identical ledger ids on two devices', () => {
    const ivs = [focus('i1', 's1', t0, t0 + 90 * MIN)];
    const deviceA = focusLedger(ivs, t0 + 100 * MIN);
    const deviceB = focusLedger(ivs, t0 + 200 * MIN);
    expect(deviceA).toEqual(deviceB);
    expect(totalXp([...deviceA, ...deviceB])).toBe(90);
  });

  it('applies the daily cap over the merged ledger, not per device', () => {
    // Two offline devices each log 300 minutes on the same day.
    const a = focusLedger([focus('x', 'a', t0, t0 + 300 * MIN)], t0 + 999 * MIN);
    const b = focusLedger([focus('y', 'b', t0 + 300 * MIN, t0 + 600 * MIN)], t0 + 999 * MIN);
    expect(totalXp([...a, ...b])).toBe(dailyFocusXp(600));
    expect(dailyFocusXp(600)).toBe(240 + 120);
  });

  it('levels follow 120 * L^1.35', () => {
    expect(xpToAdvance(1)).toBe(120);
    expect(levelFor(0)).toEqual({ level: 1, intoLevel: 0, needed: 120 });
    expect(levelFor(130).level).toBe(2);
  });
});

describe('XP agrees with totals (review H8)', () => {
  it('does not double-award overlapping sessions', () => {
    const ivs = [focus('a', 's1', t0, t0 + 30 * MIN), focus('b', 's2', t0, t0 + 30 * MIN, 'piano')];
    expect(totalXp(focusLedger(ivs, t0 + 60 * MIN))).toBe(30);
    const day = learningDayStart(t0);
    expect(focusTotals(focusSpans(ivs, day, nextLearningDayStart(day), t0)).total).toBe(30 * MIN);
  });

  it('rounds per day, so splitting time into sessions changes nothing', () => {
    const one = focusLedger([focus('a', 's1', t0, t0 + 60000)], t0 + 10 * MIN);
    const two = focusLedger([focus('a', 's1', t0, t0 + 30000), focus('b', 's2', t0 + 30000, t0 + 60000)], t0 + 10 * MIN);
    expect(totalXp(one)).toBe(1);
    expect(totalXp(two)).toBe(1);
  });
});

describe('ids and clocks (review M5)', () => {
  it('never collides tuples that join to the same string', () => {
    expect(derivedId('a|b', 'c')).not.toBe(derivedId('a', 'b|c'));
  });
  it('stays ordered past 9,999 events in one millisecond and across restarts', () => {
    const h = new Hlc('dev', () => 1000);
    let prev = '';
    for (let i = 0; i < 12000; i++) {
      const v = h.now();
      expect(v > prev).toBe(true);
      prev = v;
    }
    const restarted = new Hlc('dev', () => 500, prev);
    expect(restarted.now() > prev).toBe(true);
  });
});
