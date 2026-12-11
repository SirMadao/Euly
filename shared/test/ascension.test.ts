import { describe, expect, it } from 'vitest';
import { academyEvents, athenaEvents, attribute, rankOf, rankThreshold, sanctuaryEvents, sharesProblem, totals, type Mapping } from '../src/ascension';

const T = (s: string) => Date.parse(`${s}Z`);
const span = (id: string, a: string, b: string, activityId = 'piano') => ({ start: T(a), end: T(b), activityId, sessionId: id, kind: 'practice' as const, intervalId: id, intervalStart: T(a) });
const map = (family: Mapping['family'], scope: string | null, shares: Record<string, number>, from = 0): Mapping => ({ id: `${family}:${scope}:${from}`, family, scope, shares, effectiveFrom: from });

describe('Ascension (design/screens/ascension.md)', () => {
  it('growth curve: 0, 25, 75, 150, 250; 95 units is rank 3, 20 of 75 towards rank 4', () => {
    expect([1, 2, 3, 4, 5].map(rankThreshold)).toEqual([0, 25, 75, 150, 250]);
    expect(rankOf(95)).toEqual({ rank: 3, into: 20, need: 75 });
    expect(rankOf(0).rank).toBe(1);
  });
  it('40 credited piano minutes earn 4 units: 3 Creativity and 1 Discipline', () => {
    const ev = sanctuaryEvents([span('a', '2026-12-11T10:00:00', '2026-12-11T10:40:00')], () => 'Piano');
    const { attributed } = attribute(ev, [map('sanctuary', 'piano', { cre: 75, dis: 25 })]);
    const t = totals(attributed);
    expect(t.get('cre')).toBeCloseTo(3);
    expect(t.get('dis')).toBeCloseTo(1);
  });
  it('the Sanctuary cap is 12 units a learning day, split at 04:00, and only mapped minutes use it', () => {
    const ev = sanctuaryEvents([span('u', '2026-12-11T05:00:00', '2026-12-11T09:00:00', 'other'), span('a', '2026-12-11T10:00:00', '2026-12-12T05:00:00')], () => 'x');
    const { attributed, unmapped } = attribute(ev, [map('sanctuary', 'piano', { cre: 100 })]);
    expect(unmapped.length).toBe(1);
    const byDay = new Map<string, number>();
    for (const a of attributed) byDay.set(a.day, (byDay.get(a.day) ?? 0) + (a.split.cre ?? 0));
    expect(byDay.get('2026-12-11')).toBeCloseTo(12);
    expect(byDay.get('2026-12-12')).toBeCloseTo(6); // 04:00 to 05:00 = 60 minutes
  });
  it('Academy: one per topic per day, 6 a day; mappings apply from when they were saved', () => {
    const ev = academyEvents([
      { topicId: 't1', subject: 'maths', at: T('2026-12-11T10:00:00') }, { topicId: 't1', subject: 'maths', at: T('2026-12-11T11:00:00') },
      { topicId: 't2', subject: 'maths', at: T('2026-12-11T12:00:00') }, { topicId: 't3', subject: 'maths', at: T('2026-12-11T13:00:00') },
      { topicId: 't4', subject: 'maths', at: T('2026-12-11T14:00:00') }
    ]);
    expect(ev.length).toBe(4);
    const { attributed } = attribute(ev, [map('academy', null, { m: 100 }, T('2026-12-11T10:30:00'))]);
    expect(totals(attributed).get('m')).toBe(6);
    expect(attribute(ev, [map('academy', null, { m: 100 }, T('2026-12-11T12:30:00'))]).unmapped.length).toBe(2);
  });
  it('Athena: a first finish earns, an item first recorded as finished does not, quotations never do', () => {
    const items = new Map([['a', { title: 'A', type: 'book' }], ['b', { title: 'B', type: 'book' }], ['q', { title: 'Q', type: 'quotation' }]]);
    const ev = athenaEvents([
      { itemId: 'a', observedAt: 1, status: 'in-progress' }, { itemId: 'a', observedAt: 2, status: 'finished' }, { itemId: 'a', observedAt: 3, status: 'in-progress' }, { itemId: 'a', observedAt: 4, status: 'finished' },
      { itemId: 'b', observedAt: 1, status: 'finished' }, { itemId: 'q', observedAt: 1, status: 'want' }, { itemId: 'q', observedAt: 2, status: 'finished' }
    ], items);
    expect(ev.map((e) => [e.scope, e.at])).toEqual([['a', 2]]);
  });
  it('time while gamification was off earns nothing', () => {
    const ev = academyEvents([{ topicId: 't1', subject: 'maths', at: 50 }]);
    expect(attribute(ev, [map('academy', null, { m: 100 })], [{ from: 0, to: 100 }]).attributed).toEqual([]);
  });
  it('shares must be whole percentages totalling 100', () => {
    expect(sharesProblem({ a: 75, b: 25 })).toBeNull();
    expect(sharesProblem({ a: 75, b: 20 })).toMatch(/95%/);
  });
});
