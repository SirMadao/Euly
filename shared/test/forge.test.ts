import { describe, expect, it } from 'vitest';
import { ROADMAPS, STUDIO_KINDS, TEMPLATES, applyRoadmap, reviewRoadmap, roadmapMissing, practiceSuggestions, skillStatuses, validateDef, type Evidence, type StudioDef } from '../src/forge';

const piano = ROADMAPS.find((t) => t.id === 'piano')!.def;
const ev = (skill: string, criterion: string, value: number | null = null, observedOn = '2026-12-11', qualityOk: boolean | null = null): Evidence =>
  ({ id: skill + criterion + value, skill, criterion, observedOn, note: '', selfAssessed: true, measurementId: null, value, qualityOk });

describe('forge', () => {
  it('templates are valid', () => {
    for (const t of STUDIO_KINDS) expect(validateDef(t.name, t.def), t.id).toEqual([]);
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
    const chess = ROADMAPS.find((t) => t.id === 'chess')!.def;
    expect(chess.stages.map((s) => s.name)).toEqual(['1 · Stop giving pieces away', '2 · See tactics coming', '3 · Make a plan', '4 · Become solid']);
    expect(practiceSuggestions(chess, []).map((s) => s.key)).toEqual(['threat-scan', 'basic-mates']);
  });
});

describe('roadmaps for the existing piano and chess studios', () => {
  it('only Software development and Blank are templates', () => {
    expect(TEMPLATES.map((t) => t.id)).toEqual(['software', 'blank']);
  });
  it('brings in the roadmap, keeps used and own skills, drops unused earlier starters', () => {
    const roadmap = ROADMAPS.find((t) => t.id === 'chess')!.def;
    const earlier: StudioDef = {
      measures: [{ key: 'rapid', name: 'Rapid rating', unit: 'rating', precision: 0, context: '' }],
      stages: [
        { key: 'tactics', name: 'Tactics', skills: [
          { key: 'forks', name: 'Forks and pins', requires: [], criteria: [{ key: 'c1', text: 'x', evidence: 'y' }] },
          { key: 'mate-patterns', name: 'Basic mating patterns', requires: ['forks'], criteria: [{ key: 'c1', text: 'x', evidence: 'y' }] }
        ] },
        { key: 'mine', name: 'My stage', skills: [{ key: 'blitz-habits', name: 'Blitz habits', requires: ['kq-k'], criteria: [{ key: 'c1', text: 'x', evidence: 'y' }] }] }
      ]
    };
    expect(roadmapMissing(earlier, roadmap)).toBeGreaterThan(0);
    const next = applyRoadmap(earlier, roadmap, new Set(['forks']));
    expect(roadmapMissing(next, roadmap)).toBe(0);
    const keys = next.stages.flatMap((s) => s.skills.map((k) => k.key));
    expect(keys).toContain('forks');
    expect(keys).not.toContain('mate-patterns');
    expect(keys).toContain('blitz-habits');
    expect(next.stages.find((s) => s.key === 'mine')!.skills[0]!.requires).toEqual([]);
    expect(validateDef('Chess', next)).toEqual([]);
  });
});

describe('Software development roadmap (ChatGPT, 2026-12-11)', () => {
  it('four stages and twelve skills; an earlier software studio is upgraded and loses only unused starters', () => {
    const sw = TEMPLATES.find((t) => t.id === 'software')!.def;
    expect(sw.stages.length).toBe(4);
    expect(sw.stages.flatMap((s) => s.skills).length).toBe(12);
    const earlier: StudioDef = { measures: [{ key: 'checks', name: 'Acceptance checks passing', unit: '%', precision: 0, context: '' }], stages: [{ key: 'core', name: 'Core', skills: [
      { key: 'git', name: 'Version control', requires: [], criteria: [{ key: 'git-1', text: 'x', evidence: 'y' }] },
      { key: 'testing', name: 'Automated testing', requires: ['git'], criteria: [{ key: 'testing-1', text: 'x', evidence: 'y' }] }
    ] }] };
    const next = applyRoadmap(earlier, sw, new Set(['git']));
    expect(roadmapMissing(next, sw)).toBe(0);
    const keys = next.stages.flatMap((s) => s.skills.map((k) => k.key));
    expect(keys).toContain('git');
    expect(keys).not.toContain('testing');
    expect(next.measures.map((m) => m.key)).not.toContain('checks');
    expect(validateDef('Software development', next)).toEqual([]);
  });
});

describe("Review and apply keeps Dan's content (review of PRs 29-34)", () => {
  it('keeps a customised same-key criterion, an added criterion and a prerequisite, and lists them', () => {
    const roadmap = ROADMAPS.find((t) => t.id === 'chess')!.def;
    const target = roadmap.stages.flatMap((s) => s.skills)[0]!;
    const custom = { ...target, criteria: [{ ...target.criteria[0]!, text: 'My own wording' }, { key: 'mine', text: 'Extra check', evidence: 'y' }] };
    const earlier: StudioDef = { measures: [], stages: [
      { key: 'x', name: 'X', skills: [custom, { key: 'forks', name: 'Forks', requires: [], criteria: [{ key: 'c1', text: 'x', evidence: 'y' }] }] },
      { key: 'mine', name: 'Mine', skills: [{ key: 'own', name: 'Own skill', requires: ['forks'], criteria: [{ key: 'c1', text: 'x', evidence: 'y' }] }] }
    ] };
    const { def, notes } = reviewRoadmap(earlier, roadmap, new Set());
    const got = def.stages.flatMap((s) => s.skills).find((k) => k.key === target.key)!;
    expect(got.criteria.find((c) => c.key === target.criteria[0]!.key)!.text).toBe('My own wording');
    expect(got.criteria.map((c) => c.key)).toContain('mine');
    const own = def.stages.flatMap((s) => s.skills).find((k) => k.key === 'own')!;
    expect(own.requires).toEqual(['forks']);
    expect(def.stages.flatMap((s) => s.skills).map((k) => k.key)).toContain('forks');
    expect(notes.some((n) => n.includes('My own wording'))).toBe(true);
    expect(validateDef('Chess', def)).toEqual([]);
  });
});
