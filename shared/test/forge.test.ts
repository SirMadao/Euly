import { describe, expect, it } from 'vitest';
import { TEMPLATES, practiceSuggestions, skillStatuses, validateDef, type Evidence, type StudioDef } from '../src/forge';

const piano = TEMPLATES.find((t) => t.id === 'piano')!.def;
const ev = (skill: string, criterion: string, value: number | null = null, observedOn = '2026-12-11', qualityOk: boolean | null = null): Evidence =>
  ({ id: skill + criterion + value, skill, criterion, observedOn, note: '', selfAssessed: true, measurementId: null, value, qualityOk });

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
    expect(skillStatuses(piano, []).get('join-hands')).toBe('blocked');
    expect(skillStatuses(piano, []).get('read-keyboard')).toBe('ready');
    const found = ev('read-keyboard', 'read-keyboard-1');
    expect(skillStatuses(piano, [found, ev('read-keyboard', 'read-keyboard-2', 56, '2026-12-11', true)]).get('read-keyboard')).toBe('ready');
    expect(skillStatuses(piano, [found, ev('read-keyboard', 'read-keyboard-2', 60, '2026-12-11', null)]).get('read-keyboard')).toBe('ready');
    expect(skillStatuses(piano, [found, ev('read-keyboard', 'read-keyboard-2', 60, '2026-12-11', true)]).get('read-keyboard')).toBe('demonstrated');
  });

  it('suggests ready skills in roadmap order', () => {
    expect(practiceSuggestions(piano, []).map((s) => s.key)).toEqual(['read-keyboard', 'hear-repeat', 'build-chord']);
  });
  it('the chess template starts with the two entry skills and follows the vault stages', () => {
    const chess = TEMPLATES.find((t) => t.id === 'chess')!.def;
    expect(chess.stages.map((s) => s.name)).toEqual(['1 · Stop giving pieces away', '2 · See tactics coming', '3 · Make a plan', '4 · Become solid']);
    expect(practiceSuggestions(chess, []).map((s) => s.key)).toEqual(['threat-scan', 'basic-mates']);
  });
});
