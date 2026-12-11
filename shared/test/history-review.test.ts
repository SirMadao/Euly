import { describe, expect, it } from 'vitest';
import { demonstrationHistory, reviewEvents, type DefVersion, type Evidence, type StudioDef, type Topic } from '../src';

const topic = (id: string, lastReviewed: string | null, reviews: number | null): Topic => ({
  id, subject: 'maths', section: 'Pure', strand: null, ref: id, name: id, row: 2, lastReviewed, sheetDaysSince: null, difficulty: 2, reviews, progress: '', notes: '', problems: [], duplicateOf: null
} as Topic);

describe('Academy review events (review 2026-12)', () => {
  const at = Date.parse('2026-12-11T18:00:00Z');
  it('the first read of a tab is a baseline', () => {
    expect(reviewEvents('maths', null, [topic('a', '2026-12-11', 3)], at, '2026-12-11')).toEqual([]);
  });
  it('a count that goes up or a date that moves later is a review; moving a date back or into the future is not', () => {
    const before = [topic('a', '2026-12-01', 2), topic('b', '2026-12-01', 2), topic('c', '2026-12-05', 1), topic('d', null, 0)];
    const after = [topic('a', '2026-12-11', 3), topic('b', '2026-11-20', 2), topic('c', '2026-12-30', 1), topic('d', '2026-12-10', null), topic('new', '2026-12-11', 1)];
    const ev = reviewEvents('maths', before, after, at, '2026-12-11');
    expect(ev.map((e) => e.topicId)).toEqual(['a', 'd']);
    expect(ev[0]).toMatchObject({ reviewedOn: '2026-12-11', at });
    // Same review seen again: same id, so it is stored once.
    expect(reviewEvents('maths', before, after, at + 1, '2026-12-11')[0]!.id).toBe(ev[0]!.id);
  });
});

describe('one demonstration history (review 2026-12)', () => {
  const def = (atLeast: number): StudioDef => ({
    measures: [{ key: 'tempo', name: 'Tempo', unit: 'BPM', precision: 0, context: '' }],
    stages: [{ key: 's', name: 'S', skills: [{ key: 'scale', name: 'Scale', requires: [], criteria: [{ key: 'c', text: 'Scale', evidence: 'take', measure: { key: 'tempo', op: 'atLeast', value: atLeast } }] }] }]
  });
  const take = (id: string, value: number, createdAt: number, defVersion: number, observedOn: string): Evidence & { createdAt: number } =>
    ({ id, skill: 'scale', criterion: 'c', observedOn, note: '', selfAssessed: true, measurementId: null, value, defVersion, createdAt });

  it('raising a threshold later never erases or re-dates an earlier demonstration', () => {
    const versions: DefVersion[] = [{ version: 1, def: def(60), createdAt: 100 }, { version: 2, def: def(90), createdAt: 300 }];
    const h = demonstrationHistory(versions, [take('e1', 70, 200, 1, '2026-12-01')], []);
    expect(h).toEqual([expect.objectContaining({ skill: 'scale', at: 200, observedOn: '2026-12-01', version: 1, viaCarry: false })]);
  });
  it('a publication that carries evidence in is dated at the publication and marked as a carry', () => {
    const v1 = def(60); v1.stages[0]!.skills[0]!.criteria[0]!.text = 'Old wording';
    const versions: DefVersion[] = [{ version: 1, def: v1, createdAt: 100 }, { version: 2, def: def(100), createdAt: 300 }];
    // The old take did not meet v1's threshold of 60, and v2's criterion changed: only the carry counts it.
    const ev = [take('e1', 120, 200, 1, '2026-12-01')];
    ev[0]!.value = 50;
    expect(demonstrationHistory(versions, ev, [])).toEqual([]);
    ev[0]!.value = 120;
    const carried = demonstrationHistory([{ ...versions[0]!, def: def(200) }, versions[1]!], ev, [{ version: 2, skill: 'scale', criterion: 'c', evidenceId: 'e1' }]);
    expect(carried).toEqual([expect.objectContaining({ at: 300, version: 2, viaCarry: true, observedOn: '2026-12-01' })]);
  });
  it('a publication that removes an unmet criterion is a definition change, not a carry; a same-millisecond take is its own event', () => {
    const two = def(60); two.stages[0]!.skills[0]!.criteria.push({ key: 'd', text: 'Other', evidence: 'take' });
    const versions: DefVersion[] = [{ version: 1, def: two, createdAt: 100 }, { version: 2, def: def(60), createdAt: 300 }];
    expect(demonstrationHistory(versions, [take('e1', 70, 200, 1, '2026-12-01')], [])).toEqual([expect.objectContaining({ at: 300, viaCarry: false, cause: 'definition' })]);
    const same = demonstrationHistory([{ version: 1, def: def(60), createdAt: 100 }, { version: 2, def: def(60), createdAt: 300 }], [take('e2', 70, 300, 2, '2026-12-02')], []);
    expect(same).toEqual([expect.objectContaining({ at: 300, cause: 'evidence', viaCarry: false })]);
  });
});
