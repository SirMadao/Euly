import { describe, expect, it } from 'vitest';
import { academyResult, alreadyListed, carryOver, criterionResult, goalSummary, measureResult, moved, timeResult, todays, unavailable, type Priority } from '../src';

describe('milestone results (design/screens/mission-control.md)', () => {
  it('Academy coverage shows reviewed of roster and stays provisional while rows are missing', () => {
    const r = academyResult({ reviewed: 31, total: 47, unresolved: 0, expected: 49, provisional: true }, 49, '2026-12-10');
    expect(r).toMatchObject({ met: false, text: '31 of 49 reviewed · last synced 10 Dec' });
    expect(r.provisional).toContain('47 rows imported, 49 expected');
    expect(academyResult({ reviewed: 49, total: 49, unresolved: 0, expected: 49, provisional: false }, 49, null).met).toBe(true);
  });
  it('Sanctuary time counts settled minutes only; running time is labelled', () => {
    expect(timeResult(320, 25, 480)).toMatchObject({ met: false, text: '5 h 20 min of 8 h 00 min', provisional: '25 min still running or awaiting review' });
    expect(timeResult(480, 0, 480).met).toBe(true);
  });
  it('a Forge criterion counts qualifying takes', () => {
    expect(criterionResult(1, 2)).toMatchObject({ met: false, text: '1 of 2 required takes demonstrated' });
  });
  it('a rating milestone is reached once and keeps its evidence after a dip', () => {
    const obs = [{ value: 1512, observedOn: '2027-02-01', createdAt: 1 }, { value: 1604, observedOn: '2027-03-09', createdAt: 2 }, { value: 1588, observedOn: '2027-03-20', createdAt: 3 }];
    expect(measureResult(obs, 'atLeast', 1600, 'rating points')).toMatchObject({ met: true, text: 'Highest recorded 1604 · 9 Mar; latest 1588 · target 1600 rating points' });
    expect(measureResult([], 'atLeast', 1600, '').met).toBe(false);
  });
  it('a goal reads "2 of 3 milestones met"; no milestones asks for a measure; unavailable sources mark it partial', () => {
    const ok = criterionResult(2, 2), no = criterionResult(0, 2);
    expect(goalSummary([{ title: 'A', result: ok }, { title: 'B', result: ok }, { title: 'C', result: no }])).toMatchObject({ met: 2, of: 3, text: '2 of 3 milestones met', names: ['A', 'B'], partial: false });
    expect(goalSummary([]).text).toBe('Choose a measure');
    expect(goalSummary([{ title: 'A', result: unavailable('Studio deleted') }]).partial).toBe(true);
  });
});

describe('daily top three', () => {
  const p = (id: string, day: string, position: number, status: Priority['status'] = 'open', title = id): Priority => ({ id, day, position, title, origin: { kind: 'own', ref: '', why: '', href: '' }, status, deferredTo: null });
  it('lists today in order, offers earlier open items once, and moves items up and down', () => {
    const all = [p('a', '2026-12-11', 2), p('b', '2026-12-11', 1), p('c', '2026-12-10', 1), p('d', '2026-12-10', 2, 'done'), p('e', '2026-12-11', 3, 'deferred')];
    expect(todays(all, '2026-12-11').map((x) => x.id)).toEqual(['b', 'a']);
    expect(carryOver(all, '2026-12-11').map((x) => x.id)).toEqual(['c']);
    expect(carryOver([...all, p('c2', '2026-12-11', 3, 'open', 'c')], '2026-12-11')).toEqual([]);
    expect(moved(todays(all, '2026-12-11'), 'a', -1)).toEqual([{ id: 'a', position: 1 }, { id: 'b', position: 2 }]);
    expect(moved(todays(all, '2026-12-11'), 'b', -1)).toEqual([]);
    expect(alreadyListed(all, { title: 'A', origin: { kind: 'own', ref: '', why: '', href: '' } })).toBe(true);
  });
});
