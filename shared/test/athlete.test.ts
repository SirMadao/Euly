import { describe, expect, it } from 'vitest';
import { bestOf, formatResult, lastBattery, latestOf, parseBoard, removePlayer, resultProblem, type AthleteResult, type AthleteTest } from '../src/athlete';

const test = (id: string, over: Partial<AthleteTest> = {}): AthleteTest => ({ id, name: id, kind: 'score', unit: '', outOf: 10, better: 'higher', protocol: '', archived: false, createdAt: 0, ...over });
let n = 0;
const res = (testId: string, on: string, value: number): AthleteResult => ({ id: `r${++n}`, testId, on, value, context: '', createdAt: n });

describe('athlete', () => {
  it('formats and validates results by kind', () => {
    expect(formatResult(test('p'), 8)).toBe('8/10');
    expect(formatResult(test('s', { kind: 'time', unit: 's', outOf: null }), 1.9)).toBe('1.90 s');
    expect(formatResult(test('l', { kind: 'load', unit: 'kg', outOf: null }), 62.5)).toBe('62.5 kg');
    expect(resultProblem(test('p'), 11)).toBe('This test is scored out of 10.');
    expect(resultProblem(test('s', { kind: 'time' }), 0)).toMatch(/more than 0/);
    expect(resultProblem(test('p'), 7)).toBeNull();
  });
  it('records respect direction; ties go to the first time reached', () => {
    const sprint = test('s', { kind: 'time', better: 'lower', outOf: null });
    const rs = [res('s', '2026-12-01', 2.1), res('s', '2026-12-05', 1.92), res('s', '2026-12-09', 1.92), res('s', '2026-12-10', 2.0)];
    expect(bestOf(sprint, rs)!.on).toBe('2026-12-05');
    expect(latestOf('s', rs)!.on).toBe('2026-12-10');
  });
  it('the last battery is the latest day with any score; unmeasured tests are listed, not zero', () => {
    const tests = [test('pass'), test('touch'), test('finish'), test('sprint', { kind: 'time', outOf: null })];
    const rs = [res('pass', '2026-12-01', 6), res('pass', '2026-12-08', 8), res('touch', '2026-12-08', 7), res('sprint', '2026-12-09', 1.9)];
    const b = lastBattery(tests, rs);
    expect(b.on).toBe('2026-12-08');
    expect(b.axes.map((a) => [a.test.id, a.share])).toEqual([['pass', 0.8], ['touch', 0.7]]);
    expect(b.missing.map((t) => t.id)).toEqual(['finish']);
    expect(lastBattery(tests, []).on).toBeNull();
  });
  it('board parsing clamps positions and drops dangling arrows; removing a player removes its arrows', () => {
    const b = parseBoard(JSON.stringify({ players: [{ id: 'a', side: 'us', label: '1', x: 120, y: -5 }, { id: 'b', side: 'x', label: '2', x: 10, y: 10 }], arrows: [{ id: 'z', from: 'a', to: 'b' }, { id: 'y', from: 'a', to: 'gone' }] }));
    expect(b.players[0]).toMatchObject({ x: 100, y: 0 });
    expect(b.players[1]!.side).toBe('us');
    expect(b.arrows.map((a) => a.id)).toEqual(['z']);
    expect(removePlayer(b, 'b').arrows).toEqual([]);
    expect(parseBoard('not json')).toEqual({ players: [], arrows: [] });
  });
});
