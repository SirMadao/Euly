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

/** A criterion written out in full (the templates below use it). */
type C = Omit<Criterion, 'key'>;
const skill = (key: string, name: string, requires: string[], criteria: C[]): Skill => ({ key, name, requires, criteria: criteria.map((c, i) => ({ key: `${key}-${i + 1}`, ...c })) });

// Piano and chess follow Dan's own vaults (Piano Roadmap with its five stages and Song Ladder;
// the Zero chess vault with four stages). Every count is an editable starting threshold, and
// practice time, hours, puzzle volume or pages read never demonstrate a skill on their own.
// They are not templates: there is one studio of each, and these are their roadmaps (Dan, 2026-12-11).
export const ROADMAPS: Template[] = [
  {
    id: 'piano', name: 'Piano', summary: 'Read music, play favourite songs and classical pieces, improvise and prepare for grades. Judged by clean dated takes.',
    def: {
      measures: [
        { key: 'tempo', name: 'Tempo', unit: 'BPM', precision: 0, context: 'Beat unit, notes per beat, key, hands and passage', direction: 'higher' },
        { key: 'clean-takes', name: 'Clean takes', unit: 'consecutive takes', precision: 0, context: 'Passage and the conditions declared before starting', direction: 'higher' },
        { key: 'sight-reading', name: 'Sight-reading', unit: 'qualifying first attempts', precision: 0, context: 'Extract set and grade', direction: 'higher' },
        { key: 'recovery', name: 'Recovery', unit: 'successful starts', precision: 0, context: 'Piece, passage and landmarks', direction: 'higher' }
      ],
      stages: [
        { key: 'foundations', name: '0 · Foundations', skills: [
          skill('read-keyboard', 'Read the keyboard', [], [
            { text: 'From six shuffled notes around treble G, middle C and bass F, find five correctly on the first attempt', evidence: 'Dated observation', judge: 'First attempt only; the notes are shuffled' },
            { text: 'Play a four-bar five-finger tune with each hand separately at crotchet = 60 BPM with a steady pulse', evidence: 'Recording or observation with tempo', measure: { key: 'tempo', op: 'atLeast', value: 60 }, quality: 'steady pulse' }
          ]),
          skill('hear-repeat', 'Hear and repeat', [], [
            { text: 'Clap three of four unfamiliar two-bar rhythms correctly, rests included', evidence: 'Dated observation', judge: 'Rhythms not seen before' },
            { text: 'Invent a four-bar black-key melody and repeat its ending deliberately', evidence: 'Recording' }
          ]),
          skill('build-chord', 'Build a chord', [], [
            { text: 'Find C and G, play C and G major triads from their names, then play a familiar four-bar melody over a held C–G bass', evidence: 'Recording', takes: 2, takeContext: 'continuous take', quality: 'continuous, no restart' }
          ])
        ] },
        { key: 'initial', name: '1 · Initial Grade', skills: [
          skill('join-hands', 'Join the hands', ['read-keyboard', 'build-chord'], [
            { text: 'Play eight bars of an easy Song Ladder arrangement (for example Let It Be) over left-hand roots, then over chords', evidence: 'Recording of both versions' },
            { text: 'Three consecutive clean takes of the hardest join at a declared pulse', evidence: 'Clean takes with the pulse noted', measure: { key: 'clean-takes', op: 'atLeast', value: 3 } }
          ]),
          skill('read-ahead', 'Read ahead', ['read-keyboard', 'hear-repeat'], [
            { text: 'Try three unfamiliar Initial sight-reading extracts with 30 seconds’ preparation each; in two, keep the metre to the end with at most two wrong or omitted attacks', evidence: 'Dated first attempts', measure: { key: 'sight-reading', op: 'atLeast', value: 2 }, judge: 'Ten and twenty sight-readings are practice volume, not the test' }
          ]),
          skill('question-answer', 'Improvise a question and answer', ['hear-repeat', 'build-chord'], [
            { text: 'Over a held C–G bass, play a four-bar pentatonic phrase, repeat it, then change its ending, over a steady beat', evidence: 'Recording of all three', judge: 'On playback, name the notes that changed' }
          ])
        ] },
        { key: 'grade-1', name: '2 · Grade 1', skills: [
          skill('even-crossings', 'Even crossings', ['join-hands'], [
            { text: 'C and G major, one octave, hands together, in quavers at crotchet = 60 BPM', evidence: 'Clean takes with tempo', measure: { key: 'tempo', op: 'atLeast', value: 60 }, takes: 3, takeContext: 'one key, three consecutive takes', quality: 'no accent or gap at the thumb crossing' }
          ]),
          skill('harmonise', 'Harmonise and transpose', ['build-chord', 'join-hands'], [
            { text: 'Play I–V–vi–IV from symbols in C and in G, one bar per chord at crotchet = 64 BPM, two loops in each key, naming each chord', evidence: 'Recording with tempo', measure: { key: 'tempo', op: 'atLeast', value: 64 }, quality: 'each bass change on beat one' }
          ]),
          skill('shape-melody', 'Shape a melody', ['read-ahead'], [
            { text: 'Mark a phrase peak and a cadence in eight bars of a Song Ladder piece and record two takes', evidence: 'Two recordings and the marked bars', takes: 2, quality: 'peak and cadence heard on playback', judge: 'Note the bar where the accompaniment most risks masking the melody' }
          ])
        ] },
        { key: 'grades-2-3', name: '3 · Grades 2–3 / intermediate entry', skills: [
          skill('hands-pedal', 'Coordinate hands and pedal', ['even-crossings', 'shape-melody'], [
            { text: 'C major, two octaves, hands together, in quavers at crotchet = 80 BPM', evidence: 'Clean takes with tempo', measure: { key: 'tempo', op: 'atLeast', value: 80 }, takes: 3, quality: 'clean' },
            { text: 'Eight bars of a piece with two marked pedal changes', evidence: 'Recording', quality: 'harmony clears at both changes and the melody stays audible' }
          ]),
          skill('repair-recover', 'Repair and recover', ['join-hands'], [
            { text: 'In Für Elise’s A section or a chosen anime arrangement, isolate a difficult join (one note either side), then enter from three different landmarks and cross it from all three without restarting', evidence: 'Recording with the bars and pulse saved', measure: { key: 'recovery', op: 'atLeast', value: 3 } }
          ]),
          skill('blues-by-ear', 'Play a harmonic form by ear', ['harmonise', 'question-answer'], [
            { text: 'Two choruses of 12-bar blues in C; change the right-hand answer on chorus two and land on beat one of the next chorus without a cue', evidence: 'Recording', judge: 'Identify by ear where IV and V first enter' }
          ])
        ] },
        { key: 'grades-4-5', name: '4 · Grades 4–5 / independent performance', skills: [
          skill('two-lines', 'Voice two lines', ['hands-pedal'], [
            { text: 'Mark two entries in each voice in eight bars of a Bach invention; record twice, foregrounding a different voice each time', evidence: 'Two recordings', takes: 2, quality: 'all four entries pointed out on playback' }
          ]),
          skill('perform-resume', 'Perform and resume', ['repair-recover', 'shape-melody'], [
            { text: 'In one sitting, record a whole prepared piece and a contrasting short selection, declaring two musical decisions first and locating both on playback', evidence: 'Recordings and the declared decisions' },
            { text: 'On another day, begin from three marked landmarks and carry each phrase to its cadence', evidence: 'Recording', measure: { key: 'recovery', op: 'atLeast', value: 3 } }
          ]),
          skill('arrange-improvise', 'Arrange or improvise independently', ['blues-by-ear'], [
            { text: 'Arrange intro, verse, chorus and ending for a favourite song, or play a chorus of Autumn Leaves from a lead sheet; mark two cadences, voice-lead one ii–V–I and vary a motif on its return', evidence: 'One continuous take with the decisions time-stamped' }
          ])
        ] }
      ]
    }
  },
  {
    id: 'chess', name: 'Chess', summary: 'A working repertoire for an improving club player. Each skill has its own board test; rating is an outcome to observe.',
    def: {
      measures: [
        { key: 'rapid', name: 'Rapid rating', unit: 'rating points', precision: 0, context: 'Provider, rating pool, time control and games played', direction: 'higher' },
        { key: 'puzzle', name: 'Puzzle rating', unit: 'rating points', precision: 0, context: 'Provider and puzzle mode', direction: 'higher' },
        { key: 'positions-correct', name: 'Tactical calculation', unit: 'correct positions', precision: 0, context: 'Set, number attempted, difficulty, first attempt', direction: 'higher' },
        { key: 'endgame-success', name: 'Endgame execution', unit: 'successful outcomes', precision: 0, context: 'Named starting position and side', direction: 'higher' }
      ],
      stages: [
        { key: 'stop-blunders', name: '1 · Stop giving pieces away', skills: [
          skill('threat-scan', 'Threat scan', [], [
            { text: 'From five unfamiliar positions from slow games, name the opponent’s immediate threat (or why there is none), choose a move and check the strongest forcing reply; pass four of five', evidence: 'Positions with your reasoning; save the one that fooled you', measure: { key: 'positions-correct', op: 'atLeast', value: 4 }, judge: 'A pass needs a sound continuation on the board' }
          ]),
          skill('basic-mates', 'Basic mates', [], [
            { text: 'Mate with king and queen v king, then king and rook v king, twice each from different legal starts against resisting defence', evidence: 'Dated observation per attempt', takes: 4, takeContext: 'KQ v K or KR v K from a new start', quality: 'checkmate, no stalemate, no takebacks', judge: 'Ladder mate with two rooks is an optional warm-up' }
          ]),
          skill('recognise-repertoire', 'Recognise a repertoire position', ['threat-scan'], [
            { text: 'Choose Italian or London as White, one answer to 1.e4 and one to 1.d4. From one main position of each, replay a legal route from the start and name a useful development move, a central break and a threat to check', evidence: 'Notes linked to the opening pages', takes: 3, takeContext: 'one repertoire choice, from a shuffled diagram' }
          ])
        ] },
        { key: 'see-tactics', name: '2 · See tactics coming', skills: [
          skill('calculate-forcing', 'Calculate a forcing line', ['threat-scan'], [
            { text: 'Solve eight unseen positions mixing forks, pins, skewers, discoveries and two quiet positions, giving the opponent’s strongest reply and the outcome before moving; six correct', evidence: 'Set with answers', measure: { key: 'positions-correct', op: 'atLeast', value: 6 }, quality: 'includes a quiet position where the combination fails' }
          ]),
          skill('game-to-drill', 'Turn a game into a drill', ['threat-scan'], [
            { text: 'From a rapid game, save the position before the turning point, your original reasoning and a better line against resistance; at a later sitting, with notes hidden, explain the improvement', evidence: 'Game Log page and dated revisit', takes: 2, takeContext: 'a different rapid game' }
          ]),
          skill('kp-technique', 'King and pawn technique', ['basic-mates'], [
            { text: 'From four verified king-and-pawn v king positions, call win or draw, then reach that outcome against best defence, including both sides to move in one opposition position and one rule-of-the-square race; three correct', evidence: 'Positions and outcomes', measure: { key: 'endgame-success', op: 'atLeast', value: 3 }, quality: 'includes a held draw' }
          ])
        ] },
        { key: 'make-a-plan', name: '3 · Make a plan', skills: [
          skill('pawn-structure', 'Read the pawn structure', ['recognise-repertoire', 'calculate-forcing'], [
            { text: 'Annotate three middlegame diagrams from your openings: the least useful piece, a plausible pawn break, the opponent’s counterplay and a legal move that prepares your plan', evidence: 'Annotated diagrams linked to the openings', judge: 'In at least two, the move survives the best immediate reply' }
          ]),
          skill('model-game', 'Turn a model game into a repertoire decision', ['pawn-structure', 'game-to-drill'], [
            { text: 'Pause before a plan-changing move in a model game and record your candidate, the game move and the positional difference; in a position from your own play, show whether the same plan works and why', evidence: 'Both positions linked to the opening page' }
          ]),
          skill('rook-endings', 'Practical rook endings', ['kp-technique'], [
            { text: 'Win a verified Lucena by building a bridge and hold a verified Philidor as defender, each also from the mirrored side, explaining the rook placement before each attempt', evidence: 'Outcomes with an opponent or endgame trainer', measure: { key: 'endgame-success', op: 'atLeast', value: 4 } }
          ])
        ] },
        { key: 'become-solid', name: '4 · Become solid', skills: [
          skill('anticipate', 'Anticipate the opponent’s plan', ['pawn-structure'], [
            { text: 'In three unseen quiet positions, name the opponent’s intended improvement and compare a preventive move with an active one, recording candidate, best reply and continuation', evidence: 'Annotated positions', judge: 'In two of three, the move addresses the plan and survives a tactical check' }
          ]),
          skill('transfer', 'Transfer analysis to club play', ['game-to-drill', 'anticipate'], [
            { text: 'Find one recurring decision error in two games and design a rehearsal position; in a later rapid or over-the-board game, annotate a new position where you recognised the cue and show the reply that justified your decision', evidence: 'Dated game position with analysis', judge: 'A draw or loss can supply the evidence' }
          ])
        ] }
      ]
    }
  }
];

/** The templates a new studio can start from. */
export const TEMPLATES: Template[] = [
  {
    id: 'software', name: 'Software development', summary: 'From tracing an algorithm on paper to handing someone a tool they can use. Judged by board tests on a named revision.',
    def: {
      measures: [
        { key: 'projects-shipped', name: 'Projects shipped', unit: 'projects', precision: 0, context: 'Release revision, delivery method, real task and clean-run evidence', direction: 'higher' },
        { key: 'prs-merged', name: 'PRs merged', unit: 'merged PRs', precision: 0, context: 'Repository, PR, reviewer (or self-reviewed) and checks passing at merge', direction: 'higher' },
        { key: 'tests-passing', name: 'Tests passing', unit: 'passing agreed cases', precision: 0, context: 'Named revision, out of how many agreed cases, with failed and skipped counts', direction: 'higher' },
        { key: 'bugs-fixed', name: 'Bugs fixed', unit: 'reproduced defects', precision: 0, context: 'Failing input, cause, fixed revision and regression check', direction: 'higher' },
        { key: 'performance', name: 'Performance', unit: 'inspections per operation', precision: 0, context: 'Operation, input size and run conditions; for time, the median of five runs in ms', direction: 'lower' },
        { key: 'independent-use', name: 'Independent use', unit: 'successful real tasks', precision: 0, context: 'Tester, revision, attempted tasks and help given', direction: 'higher' }
      ],
      stages: [
        { key: 'trustworthy', name: '1 · Make a small program trustworthy', skills: [
          skill('predict', 'Predict the result', [], [
            { text: 'For four unfamiliar inputs to a familiar algorithm (an ordinary case, an empty input, a boundary and a duplicate), trace the changing state by hand before running it; four correct final results and a trace showing where the boundary decision is made', evidence: 'Dated trace sheet beside the observed output', judge: 'If a prediction fails, keep it and retry with a fresh input' }
          ]),
          skill('specify', 'Specify a useful feature', [], [
            { text: 'Write one sentence from a user’s point of view and three examples with observable outcomes; a classmate or tutor can judge all three without asking what “works” means', evidence: 'The sentence, examples and who judged them' }
          ]),
          skill('complete-path', 'Build one complete path', ['predict', 'specify'], [
            { text: 'From the normal entry screen or command, the smallest operable version passes the three examples and one fresh boundary case on the same revision', evidence: 'Steps and a short recording or transcript, with the revision', measure: { key: 'tests-passing', op: 'atLeast', value: 4 }, judge: 'A local tool qualifies as well as a web app' }
          ])
        ] },
        { key: 'structures', name: '2 · Choose structures and find faults', skills: [
          skill('data-structure', 'Choose a data structure', ['predict'], [
            { text: 'Compare scanning a list with building an index for repeated lookups by ID: predict the work for a missing ID, count record inspections at 100 and 1,000 entries, and explain the counts, the setup cost and repeated IDs. Both agree on all four Stage 1 input types under your duplicate policy', evidence: 'Counts for both sizes and the explanation', measure: { key: 'performance', op: 'atMost', value: 1000 }, judge: 'Name a situation where the simpler scan is preferable' }
          ]),
          skill('tests-catch', 'Write tests that can catch a mistake', ['complete-path'], [
            { text: 'Four checks of distinct behaviours, including a “no match” result, pass on the intended revision', evidence: 'Revision and check output', measure: { key: 'tests-passing', op: 'atLeast', value: 4 } },
            { text: 'In a disposable copy, change one boundary decision, predict which check fails, show it failing for that reason, then restore and show four passes again', evidence: 'The failing check and the restored run' }
          ]),
          skill('diagnose', 'Diagnose a defect', ['tests-catch'], [
            { text: 'Reduce a genuine bug (or a labelled practice fault) to a small input, state the first point where expected and actual differ, and fix it: the same check fails before and passes after, and the other agreed checks still pass', evidence: 'The issue, both revisions and a one-sentence cause', measure: { key: 'bugs-fixed', op: 'atLeast', value: 1 } }
          ])
        ] },
        { key: 'ship', name: '3 · Ship a change someone else can run', skills: [
          skill('hand-over', 'Hand over a release', ['complete-path', 'tests-catch'], [
            { text: 'Freeze a release candidate’s checks and setup steps; a classmate with a clean copy completes one real task without spoken hints, and all release checks pass on that exact revision', evidence: 'Revision, setup steps and the tester’s observation', measure: { key: 'independent-use', op: 'atLeast', value: 1 }, judge: 'If setup fails, repair it and repeat with a clean copy' }
          ]),
          skill('reviewable-change', 'Make a reviewable change', ['diagnose'], [
            { text: 'Take one bounded change from issue to merged pull request: the reviewer tries one behaviour and asks one substantive question, you answer with evidence or revise, and it merges with the agreed tests passing', evidence: 'Linked PR with the review', measure: { key: 'prs-merged', op: 'atLeast', value: 1 }, judge: 'Label it self-reviewed until someone else has tried it' }
          ]),
          skill('preserve-data', 'Preserve saved data across a change', ['tests-catch'], [
            { text: 'Add a field to a saved record with three fixtures (older without it, current with a deliberate value, unreadable): the old one gains the default, the value survives, the unreadable original stays recoverable with a clear message, and a second open changes nothing', evidence: 'Fixtures and both runs' }
          ])
        ] },
        { key: 'independent', name: '4 · Work independently on unfamiliar software', skills: [
          skill('read-unfamiliar', 'Read an unfamiliar feature', ['reviewable-change'], [
            { text: 'In a module you did not write, trace a user action to its entry point, the deciding logic and the test that covers it; predict two unseen examples from a peer correctly and add one behavioural test that runs against the unmodified module', evidence: 'Annotated path another student can follow' }
          ]),
          skill('evaluate-design', 'Evaluate a design decision', ['data-structure', 'hand-over'], [
            { text: 'On a fresh workload from your project, agree the measure first, record setup and repeated-query costs separately at two input sizes, and recommend a design that cites the measured trade-off and one condition that would reverse it', evidence: 'Measurements for both designs and the recommendation', judge: 'Both designs return identical results on the agreed correctness cases' }
          ]),
          skill('defend-adapt', 'Defend and adapt a project', ['read-unfamiliar', 'evaluate-design', 'preserve-data'], [
            { text: 'After a five-minute walkthrough, a peer changes one requirement; state the one-match edge case first, agree three new acceptance cases, implement them and show three of three plus the previous release checks passing', evidence: 'New revision, one limitation and the next question', measure: { key: 'tests-passing', op: 'atLeast', value: 3 } }
          ])
        ] }
      ]
    }
  },
  { id: 'blank', name: 'Blank', summary: 'An empty studio with one stage to fill in.', def: { measures: [], stages: [{ key: 'stage-1', name: 'Stage 1', skills: [] }] } }
];

/** Every studio kind, for import vocabulary and lookups. */
export const STUDIO_KINDS: Template[] = [...ROADMAPS, ...TEMPLATES];

/**
 * Whether a studio's current definition is missing part of its roadmap: a stage, skill,
 * criterion or measure the roadmap has and the studio does not (by key).
 */
export function roadmapMissing(def: StudioDef, roadmap: StudioDef): number {
  const have = new Set([...def.measures.map((m) => `m:${m.key}`), ...def.stages.map((s) => `s:${s.key}`), ...allSkills(def).flatMap((k) => [`k:${k.key}`, ...k.criteria.map((c) => `c:${k.key}/${c.key}`)])]);
  const want = [...roadmap.measures.map((m) => `m:${m.key}`), ...roadmap.stages.map((s) => `s:${s.key}`), ...allSkills(roadmap).flatMap((k) => [`k:${k.key}`, ...k.criteria.map((c) => `c:${k.key}/${c.key}`)])];
  return want.filter((w) => !have.has(w)).length;
}

/** Skills and measures the earlier piano and chess templates started with (before the roadmaps). */
const EARLIER_TEMPLATE = new Set(['git', 'testing', 'ship', 'm:checks', 'posture', 'c-major', 'first-piece', 'all-majors', 'forks', 'mate-patterns', 'kq-k', 'kp-k', 'repertoire', 'm:scale-tempo', 'm:pieces']);

/**
 * The roadmap applied to an existing studio: the roadmap's stages, skills and measures, followed
 * by anything of Dan's own that the roadmap does not have. A skill or measure from the earlier
 * template is dropped only when nothing was ever recorded against it (`used` holds skill keys and
 * `m:<measure key>`); everything else is kept, so no evidence loses its skill. The editor's review
 * shows every change before anything is published.
 */
export function applyRoadmap(def: StudioDef, roadmap: StudioDef, used: Set<string>): StudioDef {
  return reviewRoadmap(def, roadmap, used).def;
}

/**
 * The roadmap applied to a studio, and what Dan should know before publishing (review of PRs
 * 29-34). His own content wins: a same-key skill keeps his criteria, prerequisites and name, and
 * gains only what the roadmap adds; a same-key criterion that differs keeps his version and is
 * listed. Unused earlier starter skills and measures are left out and listed. A skill a kept
 * skill depends on is kept too, so no prerequisite is silently removed.
 */
export function reviewRoadmap(def: StudioDef, roadmap: StudioDef, used: Set<string>): { def: StudioDef; notes: string[] } {
  const next = structuredClone(roadmap);
  const notes: string[] = [];
  const mine = new Map(allSkills(def).map((k) => [k.key, k]));
  // Same-key skills: Dan's version, plus anything new from the roadmap.
  for (const st of next.stages) {
    st.skills = st.skills.map((r) => {
      const m = mine.get(r.key);
      if (!m) return r;
      const merged = structuredClone(m);
      for (const c of r.criteria) {
        const have = merged.criteria.find((x) => x.key === c.key);
        if (!have) merged.criteria.push(structuredClone(c));
        else if (JSON.stringify(have) !== JSON.stringify(c)) notes.push(`Kept your version of “${m.name}: ${have.text}” (the roadmap words it differently).`);
      }
      merged.requires = [...new Set([...m.requires, ...r.requires])];
      return merged;
    });
  }
  const keys = new Set(allSkills(next).map((k) => k.key));
  const stageKeys = new Set(next.stages.map((s) => s.key));
  // Keep Dan's own skills, used earlier starter skills, and anything a kept skill requires.
  const keepSet = new Set(allSkills(def).filter((k) => !keys.has(k.key) && (!EARLIER_TEMPLATE.has(k.key) || used.has(k.key))).map((k) => k.key));
  for (let grew = true; grew;) {
    grew = false;
    for (const k of [...allSkills(next), ...allSkills(def).filter((x) => keepSet.has(x.key))]) for (const r of k.requires) {
      if (!keys.has(r) && !keepSet.has(r) && mine.has(r)) { keepSet.add(r); grew = true; }
    }
  }
  for (const st of def.stages) {
    const extra = st.skills.filter((k) => keepSet.has(k.key));
    if (!extra.length) continue;
    extra.forEach((k) => keys.add(k.key));
    const same = next.stages.find((s) => s.key === st.key);
    if (same) same.skills.push(...structuredClone(extra));
    else next.stages.push({ key: stageKeys.has(st.key) ? `${st.key}-earlier` : st.key, name: st.name, skills: structuredClone(extra) });
  }
  for (const k of allSkills(def)) if (!keys.has(k.key)) notes.push(`Leaves out “${k.name}”, an unused skill from the earlier starter list.`);
  const all = new Set(allSkills(next).map((k) => k.key));
  for (const k of allSkills(next)) {
    const gone = k.requires.filter((r) => !all.has(r));
    if (gone.length) notes.push(`“${k.name}” no longer requires ${gone.join(', ')}, which is not in the studio.`);
    k.requires = k.requires.filter((r) => all.has(r));
  }
  const mKeys = new Set(next.measures.map((m) => m.key));
  const neededM = new Set(allSkills(next).flatMap((k) => k.criteria.flatMap((c) => (c.measure ? [c.measure.key] : []))));
  for (const m of def.measures) {
    if (mKeys.has(m.key)) {
      const r = next.measures.find((x) => x.key === m.key)!;
      if (r.unit !== m.unit) { Object.assign(r, structuredClone(m)); notes.push(`Kept your measurement “${m.name}” in ${m.unit} (units are fixed once recorded).`); }
      continue;
    }
    if (!EARLIER_TEMPLATE.has(`m:${m.key}`) || used.has(`m:${m.key}`) || neededM.has(m.key)) next.measures.push(structuredClone(m));
    else notes.push(`Leaves out the measurement “${m.name}”, unused from the earlier starter list.`);
  }
  return { def: next, notes };
}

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

// ---------- demonstration history (review 2026-12: one history for Forge, Odyssey and Observatory) ----------

export type Demonstration = {
  skill: string;
  /** The skill's name in the version it was demonstrated under. */
  name: string;
  /** When Euly recorded it: the evidence's recording instant, or the publication that carried evidence in. */
  at: number;
  /** The observation date of the latest take that completed it (as typed with the evidence). */
  observedOn: string;
  version: number;
  /** True when Dan's carry decision at a publication completed it. */
  viaCarry: boolean;
  /** What completed it: a new take, a carry decision, or a definition change (e.g. a criterion removed). */
  cause: 'evidence' | 'carry' | 'definition';
};

/**
 * Each skill's first demonstration, judged at every event in order: each evidence record (against
 * the version in force when it was recorded) and each publication (against the new version, with
 * its carry decisions). A demonstration, once made, is never erased or re-dated by a later
 * threshold change or a new version.
 */
export function demonstrationHistory<E extends Evidence & { createdAt: number }>(versions: DefVersion[], evidence: E[], carries: Carry[]): Demonstration[] {
  const vs = [...versions].sort((a, b) => a.version - b.version);
  if (!vs.length) return [];
  const ev = [...evidence].sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
  type Ev = { at: number; kind: 'evidence' | 'publish'; v: DefVersion };
  const events: Ev[] = [
    ...ev.map((e) => ({ at: e.createdAt, kind: 'evidence' as const, v: [...vs].reverse().find((x) => x.createdAt <= e.createdAt) ?? vs[0]! })),
    ...vs.slice(1).map((v) => ({ at: v.createdAt, kind: 'publish' as const, v }))
  ].sort((a, b) => a.at - b.at || (a.kind === b.kind ? 0 : a.kind === 'publish' ? -1 : 1));
  const out: Demonstration[] = [];
  const seen = new Set<string>();
  for (const x of events) {
    // A publication sees only evidence recorded before it; a take in the same millisecond is its own, later event.
    const known = ev.filter((e) => (x.kind === 'publish' ? e.createdAt < x.at : e.createdAt <= x.at));
    const counted = evidenceFor(vs, x.v.version, known, carries.filter((c) => c.version <= x.v.version));
    for (const s of allSkills(x.v.def)) {
      if (seen.has(s.key) || !s.criteria.length) continue;
      const met = s.criteria.map((c) => criterionMet(c, s.key, counted));
      if (met.some((m) => !m)) continue;
      seen.add(s.key);
      const carried = x.kind === 'publish' && carries.some((c) => c.version === x.v.version && c.skill === s.key);
      const cause = x.kind === 'evidence' ? 'evidence' : carried ? 'carry' : 'definition';
      out.push({ skill: s.key, name: s.name, at: x.at, observedOn: met.map((m) => m!.observedOn).sort().pop()!, version: x.v.version, viaCarry: cause === 'carry', cause });
    }
  }
  return out;
}
