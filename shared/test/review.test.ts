// Session review design (design/screens/session-review.md) worked examples.
import { describe, expect, it } from 'vitest';
import {
  addedXp, clockIssues, restoreClosure, correctionError, dayImpact, reviewReasons, settledIntervals, trimError, trimIntervals, type Interval
} from '../src';

const MIN = 60000;
const Z = (s: string) => Date.parse(s);
const iv = (id: string, sessionId: string, a: number, b: number | null, extra: Partial<Interval> = {}): Interval =>
  ({ id, sessionId, activityId: 'maths', kind: 'study', phase: 'focus', block: 1, scheduled: false, startAt: a, endAt: b, deadlineAt: null, ...extra });
const sw = (startedAt: number) => ({ mode: 'stopwatch' as const, startedAt });
const fmt = (ms: number) => new Date(ms).toISOString().slice(11, 16);

describe('review triggers', () => {
  const t = Z('2026-12-10T10:00:00Z');
  it('more than three hours triggers; exactly three does not', () => {
    expect(reviewReasons(sw(t), t + 180 * MIN)).toEqual([]);
    expect(reviewReasons(sw(t), t + 180 * MIN + 1000)).toEqual(['long']);
  });
  it('crossing 04:00 London triggers; finishing exactly at 04:00 or starting at 04:00 does not', () => {
    const four = Z('2026-12-11T04:00:00Z');
    expect(reviewReasons(sw(four - 40 * MIN), four)).toEqual([]);
    expect(reviewReasons(sw(four), four + 40 * MIN)).toEqual([]);
    expect(reviewReasons(sw(four - 20 * MIN), four + 20 * MIN)).toEqual(['crosses-4am']);
  });
  it('midnight alone does not trigger; both reasons can apply', () => {
    expect(reviewReasons(sw(Z('2026-12-10T23:30:00Z')), Z('2026-12-11T00:30:00Z'))).toEqual([]);
    expect(reviewReasons(sw(Z('2026-12-11T00:00:00Z')), Z('2026-12-11T05:00:00Z'))).toEqual(['long', 'crosses-4am']);
  });
  it('4am in summer is 03:00 UTC', () => {
    const four = Z('2027-06-01T03:00:00Z');
    expect(reviewReasons(sw(four - 10 * MIN), four + 10 * MIN)).toEqual(['crosses-4am']);
  });
  it('timers and Pomodoro are not reviewed', () => {
    expect(reviewReasons({ mode: 'timer', startedAt: t }, t + 300 * MIN)).toEqual([]);
  });
});

describe('day-by-day impact (design sketch)', () => {
  // 10 Dec already has 230 settled minutes; the session runs 03:40-04:20 on 11 Dec (GMT = London).
  const four = Z('2026-12-11T04:00:00Z');
  const base = [iv('b', 'other', Z('2026-12-10T12:00:00Z'), Z('2026-12-10T12:00:00Z') + 230 * MIN)];
  const sess = [iv('x', 'S', four - 20 * MIN, four + 20 * MIN)];
  const now = four + 60 * MIN;

  it('kept: 230 -> 245 and 0 -> 20, +35 in total', () => {
    const d = dayImpact('S', base, sess, four - 20 * MIN, four + 20 * MIN, now);
    expect(d.map((x) => [x.key, x.sessionMs / MIN, x.settledXp, x.afterXp])).toEqual([['2026-12-10', 20, 230, 245], ['2026-12-11', 20, 0, 20]]);
    expect(addedXp(d)).toBe(35);
  });

  it('trim the finish to 04:05: old day +15, new day +5, +20 in total; settled baseline unchanged', () => {
    const { kept, removed } = trimIntervals(sess, four - 20 * MIN, four + 5 * MIN);
    expect(removed).toEqual([]);
    const d = dayImpact('S', base, kept, four - 20 * MIN, four + 5 * MIN, now);
    expect(d.map((x) => [x.settledXp, x.afterXp - x.settledXp])).toEqual([[230, 15], [0, 5]]);
    expect(addedXp(d)).toBe(20);
  });

  it('a reached daily cap yields +0', () => {
    const full = [iv('b', 'other', Z('2026-12-10T05:00:00Z'), Z('2026-12-10T05:00:00Z') + 500 * MIN)];
    const s = [iv('y', 'S', Z('2026-12-10T20:00:00Z'), Z('2026-12-10T20:30:00Z'))];
    expect(addedXp(dayImpact('S', full, s, s[0]!.startAt, s[0]!.endAt!, now))).toBe(0);
  });

  it('a multi-day session shows every day, including ones in between', () => {
    const s = [iv('z', 'S', Z('2026-12-10T12:00:00Z'), Z('2026-12-12T12:00:00Z'))];
    expect(dayImpact('S', [], s, s[0]!.startAt, s[0]!.endAt!, Z('2026-12-13T00:00:00Z')).map((d) => d.key)).toEqual(['2026-12-10', '2026-12-11', '2026-12-12']);
  });
});

describe('trim and correction', () => {
  const t = Z('2026-12-10T10:00:00Z');
  const session = { startedAt: t, endedAt: t + 300 * MIN };
  it('a trim only moves either end inward', () => {
    expect(trimError(session, t - 1, t + 100 * MIN)).toMatch(/start/);
    expect(trimError(session, t, t + 301 * MIN)).toMatch(/finish/);
    expect(trimError(session, t + 50 * MIN, t + 50 * MIN)).toMatch(/after/);
    expect(trimError(session, t + 10 * MIN, t + 200 * MIN)).toBeNull();
  });
  it('time trimmed away becomes a gap; intervals entirely outside are removed', () => {
    const ivs = [iv('a', 'S', t, t + 60 * MIN), iv('br', 'S', t + 60 * MIN, t + 70 * MIN, { phase: 'break' }), iv('c', 'S', t + 70 * MIN, t + 300 * MIN)];
    const { kept, removed } = trimIntervals(ivs, t, t + 65 * MIN);
    expect(removed).toEqual(['c']);
    expect(kept.map((i) => [i.id, (i.endAt! - i.startAt) / MIN])).toEqual([['a', 60], ['br', 5]]);
  });
  it('corrected times must be ordered, not in the future and not overlap', () => {
    const ivs = [iv('a', 'S', t, t + 60 * MIN), iv('b', 'S', t + 70 * MIN, t + 70 * MIN)];
    const now = t + 120 * MIN;
    expect(correctionError(ivs, 'b', t + 80 * MIN, t + 75 * MIN, now)).toMatch(/after/);
    expect(correctionError(ivs, 'b', t + 80 * MIN, now + 1, now)).toMatch(/future/);
    expect(correctionError(ivs, 'b', t + 30 * MIN, t + 90 * MIN, now)).toMatch(/overlap/);
    expect(correctionError(ivs, 'b', t + 70 * MIN, t + 100 * MIN, now)).toBeNull();
  });
});

describe('clock contradictions', () => {
  const t = Z('2026-12-11T10:15:00Z');
  it('a finish earlier than the start names both times and the disputed interval', () => {
    const issues = clockIssues({ finishAt: t - 10 * MIN, startedAt: t, endedAt: null, intervals: [iv('a', 'S', t, null)] }, t, fmt);
    expect(issues).toEqual([{ intervalId: 'a', message: 'Finish 10:05 is earlier than start 10:15' }]);
  });
  it('a finish later than the current time is flagged', () => {
    const issues = clockIssues({ finishAt: t + 23 * 60 * MIN, startedAt: t - 60 * MIN, endedAt: null, intervals: [iv('a', 'S', t - 60 * MIN, null)] }, t, fmt);
    expect(issues[0]!.message).toMatch(/later than the current time/);
  });
  it('consistent instants across PC sleep are not a contradiction', () => {
    expect(clockIssues({ finishAt: t + 600 * MIN, startedAt: t, endedAt: null, intervals: [iv('a', 'S', t, null)] }, t + 600 * MIN, fmt)).toEqual([]);
  });
  it('a session awaiting review earns nothing until a decision', () => {
    const s = [{ id: 'S', mode: 'stopwatch', endedAt: t + 60 * MIN }];
    const ivs = [iv('a', 'S', t, t + 60 * MIN)];
    expect(settledIntervals(s, ivs, t + 90 * MIN, new Set(['S']))).toEqual([]);
    expect(settledIntervals(s, ivs, t + 90 * MIN)).toHaveLength(1);
  });
});

describe('restoreClosure (review 2026-12)', () => {
  const iv = (o: Partial<Interval>): Interval => ({ id: 'i', sessionId: 's', activityId: 'a', kind: 'study', phase: 'focus', block: 1, scheduled: true, startAt: 0, endAt: null, deadlineAt: null, ...o });
  it('a timer due before the export ends at its deadline: preview, session and interval agree', () => {
    const p = restoreClosure({ mode: 'timer', startedAt: 0 }, [iv({ id: 'a', deadlineAt: 2500 })], 5000);
    expect(p).toMatchObject({ known: true, sessionEnd: 2500, focusMs: 2500, finishAt: 2500 });
    expect(p.ends.get('a')).toBe(2500);
  });
  it('a stopwatch closes at the export instant; an older backup is unknown and goes to review', () => {
    expect(restoreClosure({ mode: 'stopwatch', startedAt: 0 }, [iv({ id: 'a' })], 4000)).toMatchObject({ known: true, sessionEnd: 4000, focusMs: 4000 });
    expect(restoreClosure({ mode: 'stopwatch', startedAt: 0 }, [iv({ id: 'a', startAt: 100 })], null)).toMatchObject({ known: false, reasons: ['restored'] });
  });
});
