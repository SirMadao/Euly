import { describe, expect, it } from 'vitest';
import { TEMPLATES, practiceSuggestions, skillStatuses, validateDef, type Evidence, type StudioDef } from '../src/forge';

const piano = TEMPLATES.find((t) => t.id === 'piano')!.def;
const ev = (skill: string, criterion: string, value: number | null = null, observedOn = '2026-12-11'): Evidence =>
  ({ id: skill + criterion + value, skill, criterion, observedOn, note: '', selfAssessed: true, measurementId: null, value });

describe('forge', () => {
  it('templates are valid', () => {
    for (const t of TEMPLATES) expect(validateDef(t.name, t.def), t.id).toEqual([]);
  });

  it('rejects unknown prerequisites, self-dependencies, cycles and duplicate measures', () => {
    const def: StudioDef = {
      measures: [{ key: 'm', name: 'M', unit: 'u', precision: 0, context: '' }, { key: 'm', name: 'M2', unit: 'u', precision: 0, context: '' }],
      stages: [{ key: 's', name: 'S', skills: [
        { key: 'a', name: 'A', requires: ['b'], criteria: [] },
        { key: 'b', name: 'B', requires: ['a'], criteria: [] },
        { key: 'c', name: 'C', requires: ['c', 'zzz'], criteria: [] }
      ] }]
    };
    const p = validateDef('', def).join('\n');
    expect(p).toContain('Studio name is required');
    expect(p).toContain('share the key "m"');
    expect(p).toContain('"C" can\'t require itself');
    expect(p).toContain('unknown skill "zzz"');
    expect(p).toContain('Prerequisites loop: A → B → A');
  });

  it('practice time alone never demonstrates a skill; evidence below a threshold does not either', () => {
    expect(skillStatuses(piano, []).get('c-major')).toBe('blocked');
    const posture = [ev('posture', 'posture-1')];
    expect(skillStatuses(piano, posture).get('posture')).toBe('demonstrated');
    expect(skillStatuses(piano, posture).get('c-major')).toBe('ready');
    expect(skillStatuses(piano, [...posture, ev('c-major', 'c-major-1', 72)]).get('c-major')).toBe('ready');
    expect(skillStatuses(piano, [...posture, ev('c-major', 'c-major-1', 84)]).get('c-major')).toBe('demonstrated');
  });

  it('suggests ready skills in roadmap order', () => {
    expect(practiceSuggestions(piano, []).map((s) => s.key)).toEqual(['posture', 'reading-1']);
  });
});
