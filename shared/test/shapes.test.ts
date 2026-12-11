import { describe, expect, it } from 'vitest';
import { defShapeProblem, milestoneSourceProblem, ROADMAPS, TEMPLATES } from '../src';

describe('restore shape checks', () => {
  it('accepts every shipped definition', () => {
    for (const t of [...ROADMAPS, ...TEMPLATES]) expect(defShapeProblem(t.def)).toBeNull();
  });
  it('rejects null stages, malformed skills and criteria', () => {
    expect(defShapeProblem({ stages: [null], measures: [] })).toMatch(/stage/);
    expect(defShapeProblem({ stages: [{ key: 's', name: 'S', skills: [{ key: 'k' }] }], measures: [] })).toMatch(/skill/);
    expect(defShapeProblem({ stages: [{ key: 's', name: 'S', skills: [{ key: 'k', requires: [], criteria: [7] }] }], measures: [] })).toMatch(/criterion/);
    expect(defShapeProblem({ stages: [], measures: [{}] })).toMatch(/measure/);
  });
  it('rejects empty or unknown milestone sources', () => {
    expect(milestoneSourceProblem({})).toMatch(/unknown/);
    expect(milestoneSourceProblem({ kind: 'academy', subject: 'maths', target: 20 })).toBeNull();
    expect(milestoneSourceProblem({ kind: 'measure', studioId: 's', measureKey: 'bpm', context: '', op: 'atLeast' })).toMatch(/measure/);
  });
});
