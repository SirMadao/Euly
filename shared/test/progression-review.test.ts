// Regression cases from docs/reviews/2026-12-progression-review.md (IDs match the review).
import { describe, expect, it } from 'vitest';
import {
  FOCUS_RULE, clipOff, dailyFocusXp, explainLedger, focusLedger, learningDayKey, learningDayStart, levelFor, nextLearningDayStart,
  achievements, eligibleSpans, explainSpans, settledIntervals, totalXp, type Interval, type LedgerEntry
} from '../src';

const MIN = 60000;
const Z = (s: string) => Date.parse(s); // explicit instants, independent of the host time zone
const iv = (id: string, a: number, b: number | null, extra: Partial<Interval> = {}): Interval =>
  ({ id, sessionId: 's-' + id, activityId: 'maths', kind: 'study', phase: 'focus', block: 1, scheduled: false, startAt: a, endAt: b, deadlineAt: null, ...extra });
const xpOf = (ivs: Interval[], now = Z('2028-01-01T00:00:00Z')) => totalXp(focusLedger(ivs, now));

describe('progression review regressions', () => {
  it('X1 daily cap and half-up rounding', () => {
    expect([0, 239, 240, 241, 242, 479, 480, 481].map(dailyFocusXp)).toEqual([0, 239, 240, 241, 241, 360, 360, 360]);
  });

  it('X2 per-block awards after 230 minutes, and after removing a block', () => {
    const e = (id: string, m: number): LedgerEntry => ({ id, ruleId: FOCUS_RULE.id, ruleVersion: FOCUS_RULE.version, sourceId: id, period: 'd', units: m * MIN });
    const order: Record<string, number> = { p: 0, a: 1, b: 2, c: 3 };
    const at = (s: string) => order[s]!;
    expect(explainLedger([e('p', 230), e('a', 10), e('b', 10), e('c', 10)], at).get('d')!.map((r) => r.xp)).toEqual([230, 10, 5, 5]);
    const after = explainLedger([e('p', 230), e('b', 10), e('c', 10)], at).get('d')!;
    expect(after.map((r) => r.xp)).toEqual([230, 10, 5]);
    expect(after.reduce((s, r) => s + r.xp, 0)).toBe(245);
  });

  it('X3 two 30-second sessions: same day 1 XP, either side of 04:00 0 XP', () => {
    const t = Z('2026-12-10T12:00:00Z');
    expect(xpOf([iv('a', t, t + 30000), iv('b', t + MIN, t + MIN + 30000)])).toBe(1);
    const four = Z('2026-12-11T04:00:00Z'); // 04:00 GMT = 04:00 London in December
    expect(xpOf([iv('a', four - 30000, four), iv('b', four, four + 30000)])).toBe(0);
  });

  it('X5 an open stopwatch earns nothing before Finish; a countdown credits only to its deadline', () => {
    const t = Z('2026-12-10T21:00:00Z');
    const sw = [{ id: 's-sw', mode: 'stopwatch', endedAt: null }];
    expect(settledIntervals(sw, [iv('sw', t, null)], t + 90 * MIN)).toEqual([]);
    const done = [{ id: 's-sw', mode: 'stopwatch', endedAt: t + 120 * MIN }];
    expect(xpOf(settledIntervals(done, [iv('sw', t, t + 120 * MIN)], t + 120 * MIN))).toBe(120);
    const timer = [{ id: 's-cd', mode: 'timer', endedAt: null }];
    const cd = settledIntervals(timer, [iv('cd', t, null, { deadlineAt: t + 25 * MIN })], t + 120 * MIN);
    expect(xpOf(cd, t + 120 * MIN)).toBe(25);
  });

  it('X6 off 10:20-10:50 during a 10:00-11:00 session credits 30 XP', () => {
    const t = Z('2026-12-10T10:00:00Z');
    expect(xpOf(clipOff([iv('a', t, t + 60 * MIN)], [{ from: t + 20 * MIN, to: t + 50 * MIN }], t + 2 * 60 * MIN))).toBe(30);
  });

  it('X8 level boundaries and invalid input', () => {
    expect([0, 119, 120, 425, 426].map((x) => { const l = levelFor(x); return [l.level, l.intoLevel]; })).toEqual([[1, 0], [1, 119], [2, 0], [2, 305], [3, 0]]);
    expect(() => levelFor(-1)).toThrow();
    expect(() => levelFor(NaN)).toThrow();
  });

  it('T1 midnight stays on the old day; 04:00 splits', () => {
    expect(focusLedger([iv('a', Z('2026-12-10T23:50:00Z'), Z('2026-12-11T00:10:00Z'))], Z('2027-01-01T00:00:00Z')).map((e) => [e.period, e.units / MIN])).toEqual([['2026-12-10', 20]]);
    expect(focusLedger([iv('a', Z('2026-12-11T03:50:00Z'), Z('2026-12-11T04:10:00Z'))], Z('2027-01-01T00:00:00Z')).map((e) => [e.period, e.units / MIN])).toEqual([['2026-12-10', 10], ['2026-12-11', 10]]);
  });

  it('T2 clock changes: 23- and 25-hour learning days, intervals credited to the right day', () => {
    expect(focusLedger([iv('a', Z('2027-03-28T00:30:00Z'), Z('2027-03-28T01:30:00Z'))], Z('2028-01-01T00:00:00Z')).map((e) => [e.period, e.units / MIN])).toEqual([['2027-03-27', 60]]);
    expect(focusLedger([iv('a', Z('2027-10-31T00:30:00Z'), Z('2027-10-31T01:30:00Z'))], Z('2028-01-01T00:00:00Z')).map((e) => [e.period, e.units / MIN])).toEqual([['2027-10-30', 60]]);
    const spring = learningDayStart(Z('2027-03-28T02:00:00Z'));
    expect((nextLearningDayStart(spring) - spring) / 3600000).toBe(23);
    const autumn = learningDayStart(Z('2027-10-31T02:00:00Z'));
    expect((nextLearningDayStart(autumn) - autumn) / 3600000).toBe(25);
  });

  it('T3 summer: 04:00 BST is 03:00Z, whatever the host time zone', () => {
    const prior = iv('p', Z('2027-06-30T08:00:00Z'), Z('2027-06-30T12:00:00Z'));
    const late = iv('l', Z('2027-07-01T02:50:00Z'), Z('2027-07-01T03:10:00Z'));
    const l = focusLedger([prior, late], Z('2028-01-01T00:00:00Z'));
    expect(l.filter((e) => e.sourceId === 's-l').map((e) => [e.period, e.units / MIN])).toEqual([['2027-06-30', 10], ['2027-07-01', 10]]);
    expect(totalXp(l)).toBe(255);
    expect(learningDayKey(Z('2027-07-01T02:59:00Z'))).toBe('2027-06-30');
    expect(learningDayKey(Z('2027-07-01T03:00:00Z'))).toBe('2027-07-01');
  });
});

// Module review (docs/reviews/2026-12-modules-review.md) reward and ownership cases.
describe('module review: rewards follow settled, eligible time', () => {
  it('off/on keeps overlap ownership: A (09:30) keeps 10:00-11:00 when off 09:45-10:00', () => {
    const d = (h: number, m = 0) => Z(`2026-12-10T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
    const z = iv('z', d(9), d(11)), a = iv('a', d(9, 30), d(11));
    const l = focusLedger([z, a], d(12), [{ from: d(9, 45), to: d(10) }]);
    expect(Object.fromEntries(l.map((e) => [e.sourceId, e.units / MIN]))).toEqual({ 's-z': 30, 's-a': 75 });
  });
  it('farm resistance: practice and a demonstration while off unlock nothing after switching on', () => {
    const t = Z('2026-12-10T10:00:00Z');
    const off = [{ from: t - MIN, to: t + 70 * MIN }];
    const a = achievements([iv('p', t, t + 65 * MIN)], [t + 66 * MIN], t + 2 * 60 * MIN, off);
    expect(a.find((x) => x.key === 'first-session')!.unlockedOn).toBeNull();
    expect(a.find((x) => x.key === 'first-skill')!.unlockedOn).toBeNull();
  });
  it('a running stopwatch cannot unlock First step before Finish', () => {
    const t = Z('2026-12-10T10:00:00Z');
    const settled = settledIntervals([{ id: 's-r', mode: 'stopwatch', endedAt: null }], [iv('r', t, null)], t + 5 * MIN);
    expect(achievements(settled, [], t + 5 * MIN).find((x) => x.key === 'first-session')!.unlockedOn).toBeNull();
  });
});

describe('module review: cap explanation in time order', () => {
  it('230 settled, A 10:00-10:05, B 10:30-10:40, A 11:00-11:15: A 12 XP, B 8 XP, day 250', () => {
    const d = (h: number, m = 0) => Z(`2026-12-10T${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`);
    const ivs = [
      iv('p', d(5), d(5) + 230 * MIN),
      iv('a1', d(10), d(10, 5), { sessionId: 'A' }), iv('b', d(10, 30), d(10, 40), { sessionId: 'B' }), iv('a2', d(11), d(11, 15), { sessionId: 'A' })
    ];
    const day = explainSpans(eligibleSpans(ivs, [], d(12))).get('2026-12-10')!;
    const by = Object.fromEntries(day.map((r) => [r.sessionId, r.xp]));
    expect([by.A, by.B]).toEqual([12, 8]);
    expect(day.reduce((n, r) => n + r.xp, 0)).toBe(250);
  });
});
