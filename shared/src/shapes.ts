// Shape checks for stored JSON that the app's readers walk (review of PRs 29-34: restore must
// reject data its readers cannot traverse). Each returns null when the value reads cleanly.
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown) => typeof x === 'string' && x.length > 0;
const num = (x: unknown) => typeof x === 'number' && Number.isFinite(x);

/** A Forge studio definition: stages of skills of criteria, and measures, each with a key. */
export function defShapeProblem(def: unknown): string | null {
  if (!isObj(def) || !Array.isArray(def.stages) || !Array.isArray(def.measures)) return 'not a definition';
  for (const st of def.stages) {
    if (!isObj(st) || !str(st.key) || !Array.isArray(st.skills)) return 'a stage without a key or skills';
    for (const sk of st.skills) {
      if (!isObj(sk) || !str(sk.key) || !Array.isArray(sk.criteria) || !Array.isArray(sk.requires) || !sk.requires.every(str)) return 'a skill without a key, criteria or prerequisites';
      for (const c of sk.criteria) if (!isObj(c) || !str(c.key)) return 'a criterion without a key';
    }
  }
  for (const m of def.measures) if (!isObj(m) || !str(m.key) || typeof m.unit !== 'string') return 'a measure without a key or unit';
  return null;
}

/** A Mission Control milestone source: one of the four kinds with its fields. */
export function milestoneSourceProblem(src: unknown): string | null {
  if (!isObj(src)) return 'not a milestone source';
  switch (src.kind) {
    case 'academy': return str(src.subject) && num(src.target) ? null : 'an Academy milestone without a subject or target';
    case 'time': return str(src.activityId) && str(src.from) && str(src.to) && num(src.targetMin) ? null : 'a time milestone without an activity, dates or target';
    case 'criterion': return str(src.studioId) && str(src.skill) && str(src.criterion) ? null : 'a criterion milestone without its studio, skill or criterion';
    case 'measure': return str(src.studioId) && str(src.measureKey) && typeof src.context === 'string' && (src.op === 'atLeast' || src.op === 'atMost') && num(src.target) ? null : 'a measure milestone without its studio, measure or target';
    default: return 'a milestone of an unknown kind';
  }
}
