// Forge studio definition editor (design/screens/forge-studio-editor.md) worked examples.
import { describe, expect, it } from 'vitest';
import { criterionProgress, diffDefs, evidenceFor, loopedSkills, skillStatuses, takeQualifies, validateDef, type Criterion, type DefVersion, type Evidence, type StudioDef } from '../src/forge';

const measures = [{ key: 'tempo', name: 'Scale tempo', unit: 'BPM', precision: 0, context: '', direction: 'higher' as const }];
const def = (c: Partial<Criterion>): StudioDef => ({
  measures,
  stages: [{ key: 's1', name: 'Foundations', skills: [{ key: 'c', name: 'C major scale', requires: [], criteria: [{ key: 'c-1', text: 'Two octaves, both hands', evidence: 'Dated take', measure: { key: 'tempo', op: 'atLeast', value: 80 }, quality: 'no slips', ...c }] }] }]
});
const take = (id: string, value: number, ok: boolean | null, v = 3, on = '2026-12-11'): Evidence => ({ id, skill: 'c', criterion: 'c-1', observedOn: on, note: '', selfAssessed: true, measurementId: null, value, defVersion: v, qualityOk: ok });

describe('criteria with distinct takes', () => {
  it('two clean takes at 82 and one at 79 show 2 of 3; practice time or a repeated take changes nothing', () => {
    const c = def({ takes: 3 }).stages[0]!.skills[0]!.criteria[0]!;
    const ev = [take('a', 82, true), take('b', 82, true), take('d', 79, true), take('a', 82, true)];
    expect(criterionProgress(c, 'c', ev)).toMatchObject({ have: 2, need: 3 });
    expect(takeQualifies(c, take('t', 85, null)).reason).toBe('Missing no slips confirmation');
    expect(takeQualifies(c, take('t', 79, true)).reason).toBe('79 is below 80');
  });
  it('at most compares the other way', () => {
    const c: Criterion = { key: 'x', text: 'Mate in under 30 s', evidence: '', measure: { key: 'tempo', op: 'atMost', value: 30 } };
    expect(takeQualifies(c, { ...take('a', 29, null), criterion: 'x' }).ok).toBe(true);
    expect(takeQualifies(c, { ...take('a', 31, null), criterion: 'x' }).ok).toBe(false);
  });
});

describe('version changes', () => {
  const v2: DefVersion = { version: 2, def: def({}), createdAt: 1 };
  const v3: DefVersion = { version: 3, def: def({ takes: 3 }), createdAt: 2 };
  const old = take('orig', 80, true, 2, '2026-12-08');
  it('v2 is demonstrated with one take; under v3 the old take counts only if carried', () => {
    expect(skillStatuses(v2.def, evidenceFor([v2], 2, [old], [])).get('c')).toBe('demonstrated');
    const c3 = v3.def.stages[0]!.skills[0]!.criteria[0]!;
    expect(criterionProgress(c3, 'c', evidenceFor([v2, v3], 3, [old], [])).have).toBe(0);
    expect(criterionProgress(c3, 'c', evidenceFor([v2, v3], 3, [old], [{ version: 3, skill: 'c', criterion: 'c-1', evidenceId: 'orig' }])).have).toBe(1);
  });
  it('a rename or reorder keeps evidence; a unit change does not', () => {
    const renamed: DefVersion = { version: 3, def: { ...def({}), stages: [{ key: 's1', name: 'Basics', skills: [{ ...def({}).stages[0]!.skills[0]!, name: 'C major' }] }] }, createdAt: 2 };
    expect(evidenceFor([v2, renamed], 3, [old], [])).toHaveLength(1);
    const unit: DefVersion = { version: 3, def: { ...def({}), measures: [{ ...measures[0]!, unit: 'quavers/min' }] }, createdAt: 2 };
    expect(evidenceFor([v2, unit], 3, [old], [])).toHaveLength(0);
  });
  it('describes changes in words', () => {
    expect(diffDefs(v2.def, v3.def).map((c) => c.text)).toEqual(['C major scale: criterion revised.']);
  });
});

describe('editor validation', () => {
  it('rejects loops, retired measures in use and bad precision', () => {
    const d: StudioDef = {
      measures: [{ ...measures[0]!, retired: true, precision: 1.5 }],
      stages: [{ key: 's', name: 'S', skills: [
        { key: 'a', name: 'Opening piece', requires: ['b'], criteria: [] },
        { key: 'b', name: 'C major scale', requires: ['a'], criteria: [{ key: 'b1', text: 't', evidence: '', measure: { key: 'tempo', op: 'atLeast', value: 80 } }] }
      ] }]
    };
    const p = validateDef('Piano', d).join(' ');
    expect(p).toMatch(/0 to 6 decimal places/);
    expect(p).toMatch(/retired measurement/);
    expect(p).toMatch(/loop/);
    expect([...loopedSkills(d)].sort()).toEqual(['a', 'b']);
  });
});
