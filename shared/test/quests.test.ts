import { describe, expect, it } from 'vitest';
import { QUESTS, keepEarned, questLedger, questProgress, totalXp, weekStart, type QuestFacts } from '../src';

// London is on GMT in December, so UTC times are London times.
const T = (s: string) => Date.parse(`${s}Z`);
const span = (sessionId: string, a: string, b: string) => ({ sessionId, activityId: 'maths', start: T(a), end: T(b) }) as never;
const base = (over: Partial<QuestFacts> = {}): QuestFacts => ({ sessions: [], spans: [], evidence: [], reviews: [], off: [], now: T('2026-12-13T20:00:00'), ...over });
const q = (k: string) => QUESTS.find((x) => x.key === k)!;

describe('quests', () => {
  it('a finished credited session completes the daily quest once', () => {
    const f = base({ sessions: [{ id: 's1', endedAt: T('2026-12-09T10:00:00') }, { id: 's2', endedAt: T('2026-12-09T12:00:00') }], spans: [span('s1', '2026-12-09T09:00:00', '2026-12-09T10:00:00'), span('s2', '2026-12-09T11:00:00', '2026-12-09T12:00:00')] });
    const l = questLedger(f, T('2026-12-09T05:00:00')).filter((e) => e.sourceId.startsWith('session'));
    expect(l).toHaveLength(1);
    expect(l[0]).toMatchObject({ period: '2026-12-09', units: 10 });
  });
  it('a session before 04:00 belongs to the previous learning day', () => {
    const f = base({ sessions: [{ id: 's1', endedAt: T('2026-12-10T02:00:00') }], spans: [span('s1', '2026-12-10T01:00:00', '2026-12-10T02:00:00')] });
    expect(questLedger(f, T('2026-12-09T05:00:00')).find((e) => e.sourceId.startsWith('session'))?.period).toBe('2026-12-09');
  });
  it('three focus days in a week give 30 XP, dated on the third day', () => {
    const f = base({ spans: [span('a', '2026-12-07T09:00:00', '2026-12-07T09:30:00'), span('b', '2026-12-09T09:00:00', '2026-12-09T09:30:00'), span('c', '2026-12-11T09:00:00', '2026-12-11T09:30:00')] });
    const w = questLedger(f, T('2026-12-07T05:00:00')).filter((e) => e.sourceId.startsWith('focus-days'));
    expect(w).toEqual([expect.objectContaining({ period: '2026-12-11', units: 30, sourceId: 'focus-days:2026-12-07' })]);
    expect(totalXp(w)).toBe(30);
  });
  it('an unfinished week earns nothing and progress shows how far it got', () => {
    const f = base({ spans: [span('a', '2026-12-07T09:00:00', '2026-12-07T09:30:00')] });
    expect(questLedger(f, T('2026-12-07T05:00:00')).filter((e) => e.sourceId.startsWith('focus-days'))).toEqual([]);
    expect(questProgress(q('focus-days'), f, T('2026-12-07T04:00:00')).done).toBe(1);
  });
  it('evidence recorded while gamification was off does not count', () => {
    const f = base({ evidence: [T('2026-12-09T10:00:00')], off: [{ from: T('2026-12-09T09:00:00'), to: T('2026-12-09T11:00:00') }] });
    expect(questLedger(f, T('2026-12-09T05:00:00')).filter((e) => e.sourceId.startsWith('evidence'))).toEqual([]);
  });
  it('two distinct topics with review events this week; the same topic twice counts once', () => {
    const f = base({ reviews: [{ id: 't1', at: T('2026-12-08T18:00:00') }, { id: 't1', at: T('2026-12-09T18:00:00') }, { id: 't2', at: T('2026-12-12T18:00:00') }] });
    const w = questLedger(f, T('2026-12-07T05:00:00')).filter((e) => e.sourceId.startsWith('topics'));
    expect(w).toEqual([expect.objectContaining({ period: '2026-12-12', units: 30 })]);
  });
  it('ids are deterministic, so a rebuild never doubles a reward', () => {
    const f = base({ evidence: [T('2026-12-09T10:00:00'), T('2026-12-09T11:00:00')] });
    const a = questLedger(f, T('2026-12-09T05:00:00')), b = questLedger(f, T('2026-12-09T05:00:00'));
    expect(a.map((e) => e.id)).toEqual(b.map((e) => e.id));
    expect(totalXp([...a, ...b])).toBe(10);
  });
});

describe('Academy topics while gamification was partly off (review through PR 28)', () => {
  it('a review seen while gamification was off earns nothing; one seen after it was back on does', () => {
    const day = Date.parse('2026-12-09T04:00:00Z');
    const off = [{ from: Date.parse('2026-12-09T09:00:00Z'), to: Date.parse('2026-12-09T10:00:00Z') }];
    const facts = { sessions: [], spans: [], evidence: [], reviews: [{ id: 'a', at: Date.parse('2026-12-09T09:30:00Z') }, { id: 'b', at: Date.parse('2026-12-09T11:00:00Z') }], off, now: Date.parse('2026-12-13T12:00:00Z') };
    const topics = QUESTS.find((q) => q.key === 'topics')!;
    expect(questProgress(topics, facts as never, weekStart(day)).done).toBe(1);
    expect(questProgress(topics, { ...facts, off: [] } as never, weekStart(day)).done).toBe(2);
  });

describe('quest minimum credited time (review 2026-12)', () => {
  it('a one-millisecond session or day of focus completes nothing; ten minutes does', () => {
    const tiny = (d: string) => span(`t${d}`, `2026-12-${d}T09:00:00`, `2026-12-${d}T09:00:00.001`);
    const f = base({ now: T('2026-12-20T20:00:00'), sessions: ['14', '15', '16'].map((d) => ({ id: `t${d}`, endedAt: T(`2026-12-${d}T09:00:00.001`) })), spans: ['14', '15', '16'].map(tiny) });
    expect(questProgress(q('session'), f, T('2026-12-14T04:00:00')).done).toBe(0);
    expect(questProgress(q('focus-days'), f, T('2026-12-14T04:00:00')).done).toBe(0);
    const g = base({ now: T('2026-12-20T20:00:00'), sessions: [{ id: 'a', endedAt: T('2026-12-14T09:10:00') }], spans: [span('a', '2026-12-14T09:00:00', '2026-12-14T09:04:00'), span('a', '2026-12-14T09:05:00', '2026-12-14T09:11:00')] });
    expect(questProgress(q('session'), g, T('2026-12-14T04:00:00')).done).toBe(1);
    // Ten minutes reached at 09:11 (4 + 6), not at the first span.
    expect(questProgress(q('focus-days'), g, T('2026-12-14T04:00:00'))).toMatchObject({ done: 1 });
  });
  it('is not retroactive: cycles before 12 Dec keep the earlier rule, and the boundary is exact after it', () => {
    const now = T('2026-12-20T20:00:00');
    const old = base({ now, sessions: [{ id: 'o', endedAt: T('2026-12-11T09:00:30') }], spans: [span('o', '2026-12-11T09:00:00', '2026-12-11T09:00:30')] });
    expect(questLedger(old, T('2026-12-11T05:00:00')).filter((e) => e.sourceId === 'session:2026-12-11')).toHaveLength(1);
    const at = (ms: number) => base({ now, sessions: [{ id: 'x', endedAt: T('2026-12-15T09:00:00') + ms }], spans: [{ sessionId: 'x', activityId: 'maths', start: T('2026-12-15T09:00:00'), end: T('2026-12-15T09:00:00') + ms } as never] });
    expect(questProgress(q('session'), at(599_999), T('2026-12-15T04:00:00')).done).toBe(0);
    expect(questProgress(q('session'), at(600_000), T('2026-12-15T04:00:00')).done).toBe(1);
  });
  it('a split across 04:00 needs ten minutes on one side', () => {
    const f = base({ now: T('2026-12-20T20:00:00'), sessions: [{ id: 's', endedAt: T('2026-12-15T04:04:00') }], spans: [span('s', '2026-12-15T03:54:00', '2026-12-15T04:04:00')] });
    expect(questProgress(q('session'), f, T('2026-12-15T04:00:00')).done).toBe(0);
    expect(questProgress(q('focus-days'), f, T('2026-12-14T04:00:00')).done).toBe(0);
  });
  it('a finish while off does not take the first place from a later eligible session', () => {
    const f = base({
      now: T('2026-12-15T20:00:00'),
      sessions: [{ id: 'a', endedAt: T('2026-12-15T09:01:00') }, { id: 'b', endedAt: T('2026-12-15T10:40:00') }],
      spans: [span('a', '2026-12-15T08:40:00', '2026-12-15T08:55:00'), span('b', '2026-12-15T10:20:00', '2026-12-15T10:40:00')],
      off: [{ from: T('2026-12-15T08:55:00'), to: T('2026-12-15T10:00:00') }]
    });
    expect(questProgress(q('session'), f, T('2026-12-15T04:00:00'))).toEqual({ done: 1, completedAt: T('2026-12-15T10:40:00') });
    expect(questLedger(f, T('2026-12-15T05:00:00')).filter((e) => e.sourceId.startsWith('session'))).toEqual([expect.objectContaining({ period: '2026-12-15', units: 10 })]);
  });
});
  it('an award kept from before a rule change wins once over the same cycle computed again', () => {
    const kept = [{ id: 'old', ruleId: 'quest', ruleVersion: 1, sourceId: 'topics:2026-12-07', period: '2026-12-09', units: 30 }];
    const fresh = [{ id: 'new', ruleId: 'quest', ruleVersion: 1, sourceId: 'topics:2026-12-07', period: '2026-12-12', units: 30 }, { id: 's', ruleId: 'quest', ruleVersion: 1, sourceId: 'session:2026-12-15', period: '2026-12-15', units: 10 }];
    const once = keepEarned(kept, fresh);
    expect(once).toEqual([kept[0], fresh[1]]);
    expect(keepEarned(keepEarned(once, []), fresh)).toEqual(once);
    expect(totalXp(once)).toBe(40);
  });
  it('topic review events: a count corrected under an old date or a review that may have happened while off earns nothing', () => {
    const now = T('2026-12-20T20:00:00'), w = T('2026-12-14T04:00:00');
    const ok = base({ now, reviews: [{ id: 'a', at: T('2026-12-15T18:00:00'), reviewedOn: '2026-12-15' }, { id: 'b', at: T('2026-12-16T18:00:00'), reviewedOn: '2026-12-16' }] });
    expect(questProgress(q('topics'), ok, w).done).toBe(2);
    const corrected = base({ now, reviews: [{ id: 'a', at: T('2026-12-15T18:00:00'), reviewedOn: '2026-11-02' }, { id: 'b', at: T('2026-12-16T18:00:00'), reviewedOn: '2026-12-01' }] });
    expect(questProgress(q('topics'), corrected, w).done).toBe(0);
    const offFirst = base({ now, reviews: [{ id: 'a', at: T('2026-12-15T10:05:00'), reviewedOn: '2026-12-15' }], off: [{ from: T('2026-12-15T09:00:00'), to: T('2026-12-15T10:00:00') }] });
    expect(questProgress(q('topics'), offFirst, w).done).toBe(0);
  });
});
