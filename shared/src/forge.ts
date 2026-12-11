// Forge: data-defined studios. A studio definition holds stages, skills, competency
// criteria and measurements. Effort (practice time, XP) comes from Sanctuary; mastery
// only from evidence recorded against a criterion. 100 hours never implies mastery.

export type Measure = { key: string; name: string; unit: string; precision: number; context: string };
export type Criterion = { key: string; text: string; evidence: string; measure?: { key: string; atLeast?: number } };
export type Skill = { key: string; name: string; requires: string[]; criteria: Criterion[] };
export type Stage = { key: string; name: string; skills: Skill[] };
export type StudioDef = { stages: Stage[]; measures: Measure[] };
export type Template = { id: string; name: string; summary: string; def: StudioDef };

/** Evidence that the learner (or a named assessor) says satisfies a criterion. */
export type Evidence = { id: string; skill: string; criterion: string; observedOn: string; note: string; selfAssessed: boolean; measurementId: string | null; value: number | null };

export type SkillStatus = 'blocked' | 'ready' | 'demonstrated';
export const SKILL_LABEL: Record<SkillStatus, string> = { blocked: 'Blocked', ready: 'Ready to demonstrate', demonstrated: 'Demonstrated' };

export function allSkills(def: StudioDef): Skill[] {
  return def.stages.flatMap((s) => s.skills);
}

/** Returns field-level problems; an empty list means the definition can be saved. */
export function validateDef(name: string, def: StudioDef): string[] {
  const out: string[] = [];
  if (!name.trim()) out.push('Studio name is required.');
  const mKeys = new Set<string>();
  for (const m of def.measures) {
    if (!m.name.trim()) out.push('Every measurement needs a name.');
    if (!m.unit.trim()) out.push(`Measurement "${m.name}" needs a unit.`);
    if (mKeys.has(m.key)) out.push(`Two measurements share the key "${m.key}".`);
    mKeys.add(m.key);
  }
  const skills = allSkills(def);
  const keys = new Set<string>();
  for (const s of skills) {
    if (!s.name.trim()) out.push('Every skill needs a name.');
    if (keys.has(s.key)) out.push(`Two skills share the key "${s.key}".`);
    keys.add(s.key);
  }
  for (const s of skills) {
    for (const r of s.requires) {
      if (r === s.key) out.push(`"${s.name}" can't require itself.`);
      else if (!keys.has(r)) out.push(`"${s.name}" requires an unknown skill "${r}".`);
    }
    for (const c of s.criteria) {
      if (!c.text.trim()) out.push(`"${s.name}" has a criterion with no description.`);
      if (c.measure && !mKeys.has(c.measure.key)) out.push(`"${s.name}" uses an unknown measurement "${c.measure.key}".`);
    }
  }
  // Cycle check (depth-first).
  const byKey = new Map(skills.map((s) => [s.key, s]));
  const state = new Map<string, 1 | 2>();
  const visit = (k: string, path: string[]): boolean => {
    if (state.get(k) === 2) return false;
    if (state.get(k) === 1) {
      out.push(`Prerequisites loop: ${[...path.slice(path.indexOf(k)), k].map((x) => byKey.get(x)?.name ?? x).join(' → ')}.`);
      return true;
    }
    state.set(k, 1);
    for (const r of byKey.get(k)?.requires ?? []) if (r !== k && byKey.has(r) && visit(r, [...path, k])) return true;
    state.set(k, 2);
    return false;
  };
  for (const s of skills) if (visit(s.key, [])) break;
  return out;
}

/** A criterion is met when evidence for it exists and, if it names a measure threshold, the value reaches it. */
export function criterionMet(c: Criterion, skill: string, evidence: Evidence[]): Evidence | null {
  const ev = evidence
    .filter((e) => e.skill === skill && e.criterion === c.key)
    .filter((e) => c.measure?.atLeast === undefined || (e.value !== null && e.value >= c.measure.atLeast))
    .sort((a, b) => b.observedOn.localeCompare(a.observedOn));
  return ev[0] ?? null;
}

export function skillStatuses(def: StudioDef, evidence: Evidence[]): Map<string, SkillStatus> {
  const skills = allSkills(def);
  const demonstrated = new Set(skills.filter((s) => s.criteria.length > 0 && s.criteria.every((c) => criterionMet(c, s.key, evidence))).map((s) => s.key));
  return new Map(skills.map((s) => [s.key, demonstrated.has(s.key) ? 'demonstrated' : s.requires.every((r) => demonstrated.has(r)) ? 'ready' : 'blocked']));
}

/** Ready skills with unmet criteria, in roadmap order. Cockpit shows the first few. */
export function practiceSuggestions(def: StudioDef, evidence: Evidence[]): Skill[] {
  const st = skillStatuses(def, evidence);
  return allSkills(def).filter((s) => st.get(s.key) === 'ready');
}

// ---------- templates (editable starting points) ----------

const sk = (key: string, name: string, requires: string[], criteria: Array<[string, string, Criterion['measure']?]>): Skill => ({
  key, name, requires, criteria: criteria.map(([text, evidence, measure], i) => ({ key: `${key}-${i + 1}`, text, evidence, ...(measure ? { measure } : {}) }))
});

export const TEMPLATES: Template[] = [
  {
    id: 'piano', name: 'Piano', summary: 'Scales, pieces and reading, judged by clean dated demonstrations.',
    def: {
      measures: [
        { key: 'scale-tempo', name: 'Scale tempo', unit: 'BPM', precision: 0, context: 'Scale and hands' },
        { key: 'pieces', name: 'Pieces learned', unit: 'pieces', precision: 0, context: 'Completion rule' }
      ],
      stages: [
        { key: 'foundations', name: 'Foundations', skills: [
          sk('posture', 'Posture and hand shape', [], [['Play a five-finger pattern in each hand with relaxed wrists', 'Self-assessed observation or recording']]),
          sk('c-major', 'C major scale, hands together', ['posture'], [['Two octaves, hands together, no slips, at 80 BPM in quavers', 'Dated observation with a scale-tempo measurement', { key: 'scale-tempo', atLeast: 80 }]]),
          sk('reading-1', 'Reading treble and bass clef', [], [['Name 20 random notes across both clefs in under 60 seconds', 'Dated observation']])
        ] },
        { key: 'first-pieces', name: 'First pieces', skills: [
          sk('first-piece', 'First complete piece', ['c-major', 'reading-1'], [['Perform one complete piece start to finish without stopping', 'Recording reference or observation']]),
          sk('all-majors', 'All major scales', ['c-major'], [['Every major scale, two octaves, hands together at 80 BPM', 'Dated observation with tempo', { key: 'scale-tempo', atLeast: 80 }]])
        ] }
      ]
    }
  },
  {
    id: 'chess', name: 'Chess', summary: 'Tactics, endgames and openings, judged by annotated positions.',
    def: {
      measures: [{ key: 'rapid', name: 'Rapid rating', unit: 'Elo', precision: 0, context: 'Provider and rating pool' }],
      stages: [
        { key: 'tactics', name: 'Tactics', skills: [
          sk('forks', 'Forks and pins', [], [['Explain the winning continuation in three annotated positions from your own games', 'Annotated positions']]),
          sk('mate-patterns', 'Basic mating patterns', [], [['Deliver back-rank, smothered and ladder mates from set positions', 'Dated observation']])
        ] },
        { key: 'endgames', name: 'Endgames', skills: [
          sk('kq-k', 'King and queen v king', ['mate-patterns'], [['Mate from any start position within 10 moves', 'Dated observation']]),
          sk('kp-k', 'King and pawn v king', ['kq-k'], [['Win or hold every opposition position in a set of five', 'Dated observation']])
        ] },
        { key: 'openings', name: 'Openings', skills: [
          sk('repertoire', 'A white and black repertoire', ['forks'], [['Write the first 8 moves and the idea behind them for each line', 'Linked notes']])
        ] }
      ]
    }
  },
  {
    id: 'software', name: 'Software development', summary: 'Projects judged by passing acceptance checks at a linked revision.',
    def: {
      measures: [{ key: 'checks', name: 'Acceptance checks passing', unit: '%', precision: 0, context: 'Project and revision' }],
      stages: [
        { key: 'core', name: 'Core', skills: [
          sk('git', 'Version control', [], [['Branch, commit, open and merge a pull request on a real project', 'Linked pull request']]),
          sk('testing', 'Automated testing', ['git'], [['A project revision where all named acceptance checks pass in CI', 'Linked revision and result', { key: 'checks', atLeast: 100 }]])
        ] },
        { key: 'projects', name: 'Projects', skills: [
          sk('ship', 'Ship a project', ['testing'], [['A deployed project that someone else has used', 'Link and short write-up']])
        ] }
      ]
    }
  },
  { id: 'blank', name: 'Blank', summary: 'An empty studio with one stage to fill in.', def: { measures: [], stages: [{ key: 'stage-1', name: 'Stage 1', skills: [] }] } }
];
