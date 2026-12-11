import { describe, expect, it } from 'vitest';
import { FOCUS_RULE, achievements, clipOff, dailyFocusXp, explainLedger, levelMilestones, weekStart, type Interval, type LedgerEntry } from '../src';

const MIN = 60000;
const e = (id: string, minutes: number, period = '2026-12-10'): LedgerEntry => ({ id, ruleId: FOCUS_RULE.id, ruleVersion: FOCUS_RULE.version, sourceId: id, period, units: minutes * MIN });
const iv = (id: string, start: number, end: number | null, kind: 'study' | 'practice' = 'study'): Interval =>
  ({ id, sessionId: 's-' + id, activityId: 'a', kind, phase: 'focus', block: 0, scheduled: false, startAt: start, endAt: end, deadlineAt: null });

describe('odyssey', () => {
  it('rows add up to the capped day and explain the cap (design example)', () => {
    const start: Record<string, number> = { a: 1, b: 2, c: 3 };
    const day = explainLedger([e('a', 230), e('b', 20), e('c', 300)], (s) => start[s]!).get('2026-12-10')!;
    expect(day.map((r) => r.xp)).toEqual([230, 15, 115]);
    expect(day[1]).toMatchObject({ fullMin: 10, halfMin: 10, cap: 'Reduced rate' });
    expect(day.reduce((a, r) => a + r.xp, 0)).toBe(dailyFocusXp(550));
    const late = explainLedger([e('a', 480), e('b', 20)], (s) => start[s]!).get('2026-12-10')!;
    expect(late[1]).toMatchObject({ xp: 0, cap: 'Daily limit reached' });
  });

  it('counts a duplicated ledger entry once', () => {
    expect(explainLedger([e('a', 30), e('a', 30)], () => 0).get('2026-12-10')!.length).toBe(1);
  });

  it('clips intervals to periods when gamification was on', () => {
    const t = new Date(2026, 11, 10, 9).getTime();
    const out = clipOff([iv('x', t, t + 60 * MIN)], [{ from: t + 10 * MIN, to: t + 20 * MIN }], t + 2 * 60 * MIN);
    expect(out.map((i) => [(i.startAt - t) / MIN, (i.endAt! - t) / MIN])).toEqual([[0, 10], [20, 60]]);
    expect(clipOff([iv('y', t, null)], [{ from: t + 5 * MIN, to: null }], t + 30 * MIN).map((i) => (i.endAt! - t) / MIN)).toEqual([5]);
  });

  it('dates level milestones', () => {
    expect(levelMilestones([e('a', 120, '2026-12-09'), e('b', 400, '2026-12-10')]).map((m) => m.level + '@' + m.day)).toEqual(['2@2026-12-09', '3@2026-12-10']);
  });

  it('unlocks time achievements only past thresholds, with overlaps counted once', () => {
    const t = new Date(2026, 11, 10, 9).getTime();
    const ivs = [iv('a', t, t + 6 * 3600000), iv('b', t, t + 6 * 3600000)];
    const a = achievements(ivs, [], t + 7 * 3600000);
    expect(a.find((x) => x.key === 'first-session')!.unlockedOn).toBe('2026-12-10');
    expect(a.find((x) => x.key === 'ten-hours')!.unlockedOn).toBeNull();
    expect(achievements([], ['2026-12-01'], t).find((x) => x.key === 'first-skill')!.unlockedOn).toBe('2026-12-01');
  });

  it('weeks start on Monday 04:00', () => {
    const thu = new Date(2026, 11, 10, 12).getTime();
    expect(new Date(weekStart(thu)).toString()).toContain('Mon Dec 07 2026 04:00');
    expect(new Date(weekStart(new Date(2026, 11, 7, 3).getTime())).toString()).toContain('Mon Nov 30 2026 04:00');
  });
});
