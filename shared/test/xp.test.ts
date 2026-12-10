import { describe, expect, it } from 'vitest';
import { dailyFocusXp, focusLedger, levelFor, totalXp, xpToAdvance, type Interval, type Session } from '../src';

const MIN = 60000;
const t0 = new Date(2026, 11, 10, 9, 0, 0).getTime();
const session = (id: string): Session => ({ id, activityId: 'maths', mode: 'stopwatch', focusMs: null, breakMs: null, startedAt: t0, endedAt: t0 + 90 * MIN });
const focus = (id: string, sid: string, a: number, b: number): Interval => ({ id, sessionId: sid, phase: 'focus', block: 1, scheduled: false, startAt: a, endAt: b, deadlineAt: null });

describe('XP', () => {
  it('derives identical ledger ids on two devices', () => {
    const s = session('s1');
    const ivs = [focus('i1', 's1', t0, t0 + 90 * MIN)];
    const deviceA = focusLedger([s], ivs, t0 + 100 * MIN);
    const deviceB = focusLedger([s], ivs, t0 + 200 * MIN);
    expect(deviceA).toEqual(deviceB);
    expect(totalXp([...deviceA, ...deviceB])).toBe(90);
  });

  it('applies the daily cap over the merged ledger, not per device', () => {
    // Two offline devices each log 300 minutes on the same day.
    const a = focusLedger([session('a')], [focus('x', 'a', t0, t0 + 300 * MIN)], t0 + 999 * MIN);
    const b = focusLedger([session('b')], [focus('y', 'b', t0 + 300 * MIN, t0 + 600 * MIN)], t0 + 999 * MIN);
    expect(totalXp([...a, ...b])).toBe(dailyFocusXp(600));
    expect(dailyFocusXp(600)).toBe(240 + 120);
  });

  it('levels follow 120 * L^1.35', () => {
    expect(xpToAdvance(1)).toBe(120);
    expect(levelFor(0)).toEqual({ level: 1, intoLevel: 0, needed: 120 });
    expect(levelFor(130).level).toBe(2);
  });
});
