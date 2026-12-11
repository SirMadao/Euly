// Forge: data-defined studios. A studio definition holds stages, skills, competency
// criteria and measurements. Effort (practice time, XP) comes from Sanctuary; mastery
// only from evidence recorded against a criterion. 100 hours never implies mastery.

export type Direction = 'higher' | 'lower' | 'none';
export const DIRECTION_LABEL: Record<Direction, string> = { higher: 'Higher is better', lower: 'Lower is better', none: 'No preferred direction' };
/** A unit or meaning change makes a new measure with its own key; a retired measure stays readable in old versions. */
export type Measure = { key: string; name: string; unit: string; precision: number; context: string; direction?: Direction; retired?: boolean };
export type Comparator = 'atLeast' | 'atMost';
export type Criterion = {
  key: string;
  /** Observable result, e.g. "Two octaves, hands together, no slips". */
  text: string;
  /** Expected evidence, e.g. "Dated observation with a tempo". */
  evidence: string;
  /** How to judge it. */
  judge?: string;
  /** Optional measurement threshold. `atLeast` alone is the v1 form. */
  measure?: { key: string; atLeast?: number; op?: Comparator; value?: number };
  /** Distinct takes required (default 1). */
  takes?: number;
  /** Context each take is recorded in, e.g. "two-octave C major, both hands". */
  takeContext?: string;
  /** A quality condition confirmed per take, e.g. "no slips". */
  quality?: string;
};
export type Skill = { key: string; name: string; requires: string[]; criteria: Criterion[] };
export type Stage = { key: string; name: string; skills: Skill[] };
export type StudioDef = { stages: Stage[]; measures: Measure[] };
export type Template = { id: string; name: string; summary: string; def: StudioDef };

/** Evidence that the learner (or a named assessor) says satisfies a criterion. One record is one take. */
export type Evidence = {
  id: string; skill: string; criterion: string; observedOn: string; note: string; selfAssessed: boolean; measurementId: string | null; value: number | null;
  /** Definition version the evidence was recorded against (defaults to the current one). */
  defVersion?: number;
  /** Whether the criterion's quality condition was confirmed for this take; null when none was asked. */
  qualityOk?: boolean | null;
};

/** The comparator and threshold of a criterion's measurement, in either the v1 or the v2 form. */
export function threshold(c: Criterion): { key: string; op: Comparator; value: number } | null {
  if (!c.measure) return null;
  if (c.measure.op && c.measure.value !== undefined) return { key: c.measure.key, op: c.measure.op, value: c.measure.value };
  if (c.measure.atLeast !== undefined) return { key: c.measure.key, op: 'atLeast', value: c.measure.atLeast };
  return null;
}
export const takesOf = (c: Criterion) => Math.max(1, c.takes ?? 1);

/** Why one take does or doesn't qualify for a criterion. Thresholds use the recorded value, not the display rounding. */
export function takeQualifies(c: Criterion, e: Evidence): { ok: boolean; reason: string } {
  if (!e.observedOn) return { ok: false, reason: 'Missing observation date' };
  const t = threshold(c);
  if (c.measure && e.value === null) return { ok: false, reason: 'Missing measurement' };
  if (t && e.value !== null && (t.op === 'atLeast' ? e.value < t.value : e.value > t.value)) return { ok: false, reason: `${e.value} is ${t.op === 'atLeast' ? 'below' : 'above'} ${t.value}` };
  if (c.quality && e.qualityOk !== true) return { ok: false, reason: `Missing ${c.quality} confirmation` };
  return { ok: true, reason: 'Qualifies' };
}

/** Distinct qualifying takes for a criterion (one record counts once, however often it is linked). */
export function criterionProgress(c: Criterion, skill: string, evidence: Evidence[]): { have: number; need: number; qualifying: Evidence[] } {
  const seen = new Set<string>();
  const qualifying = evidence
    .filter((e) => e.skill === skill && e.criterion === c.key && takeQualifies(c, e).ok && !seen.has(e.id) && seen.add(e.id))
    .sort((a, b) => b.observedOn.localeCompare(a.observedOn));
  return { have: qualifying.length, need: takesOf(c), qualifying };
}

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
    if (!Number.isInteger(m.precision) || m.precision < 0 || m.precision > 6) out.push(`Measurement "${m.name}" needs 0 to 6 decimal places.`);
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
      else if (c.measure && def.measures.find((m) => m.key === c.measure!.key)?.retired) out.push(`"${s.name}" uses the retired measurement "${def.measures.find((m) => m.key === c.measure!.key)!.name}". Replace it or revise the criterion.`);
      if (c.measure && !threshold(c)) out.push(`"${s.name}" has a measurement criterion with no threshold.`);
      if (c.takes !== undefined && (!Number.isInteger(c.takes) || c.takes < 1)) out.push(`"${s.name}" needs a whole number of takes, 1 or more.`);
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

/** A criterion is met when it has the required number of distinct qualifying takes; returns the latest one. */
export function criterionMet(c: Criterion, skill: string, evidence: Evidence[]): Evidence | null {
  const p = criterionProgress(c, skill, evidence);
  return p.have >= p.need ? p.qualifying[0]! : null;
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
        { key: 'scale-tempo', name: 'Scale tempo', unit: 'BPM', precision: 0, context: 'Scale and hands', direction: 'higher' },
        { key: 'pieces', name: 'Pieces learned', unit: 'pieces', precision: 0, context: 'Completion rule', direction: 'none' }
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
      measures: [{ key: 'rapid', name: 'Rapid rating', unit: 'Elo', precision: 0, context: 'Provider and rating pool', direction: 'higher' }],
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
      measures: [{ key: 'checks', name: 'Acceptance checks passing', unit: '%', precision: 0, context: 'Project and revision', direction: 'higher' }],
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

// ---------- definition versions ----------

export type DefVersion = { version: number; def: StudioDef; createdAt: number };
/** An explicit decision to count an older record towards a revised criterion from `version` on. */
export type Carry = { version: number; skill: string; criterion: string; evidenceId: string };

/** What a criterion asks for, including its measure's unit: evidence carries over only while this is unchanged. */
export function fingerprint(def: StudioDef, skill: string, criterion: string): string | null {
  const c = allSkills(def).find((s) => s.key === skill)?.criteria.find((x) => x.key === criterion);
  if (!c) return null;
  const m = c.measure ? def.measures.find((x) => x.key === c.measure!.key) : undefined;
  return JSON.stringify([c.text.trim(), threshold(c), m ? [m.key, m.unit] : null, takesOf(c), (c.quality ?? '').trim()]);
}

/**
 * Evidence that counts towards `version`: records whose criterion is unchanged in every version
 * since they were recorded, plus records explicitly carried to a version whose criterion is
 * unchanged since. Everything else stays readable under its original version.
 */
export function evidenceFor(versions: DefVersion[], version: number, evidence: Evidence[], carries: Carry[]): Evidence[] {
  const byV = new Map(versions.map((v) => [v.version, v.def]));
  const stable = (skill: string, crit: string, from: number) => {
    const target = byV.get(version) ? fingerprint(byV.get(version)!, skill, crit) : null;
    if (target === null) return false;
    for (let v = from; v <= version; v++) {
      const d = byV.get(v);
      if (!d || fingerprint(d, skill, crit) !== target) return false;
    }
    return true;
  };
  return evidence.filter((e) => {
    const from = e.defVersion ?? version;
    if (from <= version && stable(e.skill, e.criterion, from)) return true;
    return carries.some((c) => c.evidenceId === e.id && c.skill === e.skill && c.criterion === e.criterion && c.version <= version && stable(e.skill, e.criterion, c.version));
  });
}

/** Skills whose prerequisite chain loops, so their status cannot be calculated. */
export function loopedSkills(def: StudioDef): Set<string> {
  const byKey = new Map(allSkills(def).map((s) => [s.key, s]));
  const out = new Set<string>();
  const reaches = (from: string, target: string, seen = new Set<string>()): boolean => {
    for (const r of byKey.get(from)?.requires ?? []) {
      if (r === target) return true;
      if (!seen.has(r)) { seen.add(r); if (reaches(r, target, seen)) return true; }
    }
    return false;
  };
  for (const k of byKey.keys()) if (reaches(k, k)) out.add(k);
  return out;
}

export type DefChange = { kind: 'added' | 'changed' | 'retired' | 'moved' | 'renamed'; what: 'stage' | 'skill' | 'criterion' | 'measure'; text: string; skill?: string; criterion?: string };

/** Ordered changes from `base` to `draft`, in words. */
export function diffDefs(base: StudioDef, draft: StudioDef): DefChange[] {
  const out: DefChange[] = [];
  const bStage = new Map(base.stages.map((s, i) => [s.key, { s, i }]));
  const dStage = new Map(draft.stages.map((s, i) => [s.key, { s, i }]));
  for (const [k, { s, i }] of dStage) {
    const b = bStage.get(k);
    if (!b) out.push({ kind: 'added', what: 'stage', text: `Stage “${s.name}” added.` });
    else {
      if (b.s.name !== s.name) out.push({ kind: 'renamed', what: 'stage', text: `Stage “${b.s.name}” renamed to “${s.name}”.` });
      if (b.i !== i) out.push({ kind: 'moved', what: 'stage', text: `Stage “${s.name}” moved to position ${i + 1}.` });
    }
  }
  for (const [k, { s }] of bStage) if (!dStage.has(k)) out.push({ kind: 'retired', what: 'stage', text: `Stage “${s.name}” removed.` });
  const where = (d: StudioDef) => new Map(d.stages.flatMap((st, si) => st.skills.map((sk, ki) => [sk.key, { sk, st, si, ki }] as const)));
  const bs = where(base), ds = where(draft);
  for (const [k, d] of ds) {
    const b = bs.get(k);
    if (!b) { out.push({ kind: 'added', what: 'skill', text: `Skill “${d.sk.name}” added to ${d.st.name}.`, skill: k }); continue; }
    if (b.sk.name !== d.sk.name) out.push({ kind: 'renamed', what: 'skill', text: `Skill “${b.sk.name}” renamed to “${d.sk.name}”.`, skill: k });
    if (b.st.key !== d.st.key) out.push({ kind: 'moved', what: 'skill', text: `${d.sk.name} moved to ${d.st.name}.`, skill: k });
    if (JSON.stringify([...b.sk.requires].sort()) !== JSON.stringify([...d.sk.requires].sort())) out.push({ kind: 'changed', what: 'skill', text: `${d.sk.name}: prerequisites now ${d.sk.requires.map((r) => ds.get(r)?.sk.name ?? r).join(', ') || 'none'}.`, skill: k });
    for (const c of d.sk.criteria) {
      const old = b.sk.criteria.find((x) => x.key === c.key);
      if (!old) out.push({ kind: 'added', what: 'criterion', text: `${d.sk.name}: new criterion “${c.text}”.`, skill: k, criterion: c.key });
      else if (fingerprint(base, k, c.key) !== fingerprint(draft, k, c.key)) out.push({ kind: 'changed', what: 'criterion', text: `${d.sk.name}: criterion revised.`, skill: k, criterion: c.key });
    }
    for (const c of b.sk.criteria) if (!d.sk.criteria.some((x) => x.key === c.key)) out.push({ kind: 'retired', what: 'criterion', text: `${d.sk.name}: criterion “${c.text}” removed.`, skill: k, criterion: c.key });
  }
  for (const [k, b] of bs) if (!ds.has(k)) out.push({ kind: 'retired', what: 'skill', text: `Skill “${b.sk.name}” removed.`, skill: k });
  for (const m of draft.measures) {
    const old = base.measures.find((x) => x.key === m.key);
    if (!old) out.push({ kind: 'added', what: 'measure', text: `Measurement “${m.name}” (${m.unit}) added.` });
    else if (m.retired && !old.retired) out.push({ kind: 'retired', what: 'measure', text: `Measurement “${m.name}” retired.` });
    else if (JSON.stringify(old) !== JSON.stringify(m)) out.push({ kind: 'changed', what: 'measure', text: `Measurement “${m.name}” changed.` });
  }
  return out;
}
