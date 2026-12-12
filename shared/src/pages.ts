// Forge studio v2 (design/screens/forge-studio-v2.md): a studio is a linked knowledge space.
// Pages have a stable id, one home section, a type, aliases and tags. Links are written as
// Obsidian-style [[wikilinks]] and resolve by title or alias within the studio; titles are unique
// per studio so a link names exactly one page. Renaming a page rewrites the links that named it.
import { baseName, isImageName } from './media';

export type PageType =
  | 'page' | 'index' | 'daily' | 'opening' | 'repertoire' | 'pattern' | 'endgame' | 'game' | 'resource' | 'roadmap' | 'study'
  | 'piece' | 'technique' | 'exercise' | 'project';
export const PAGE_TYPE_LABEL: Record<PageType, string> = {
  page: 'Page', index: 'Section overview', daily: 'Daily practice', opening: 'Opening', repertoire: 'Repertoire line', pattern: 'Pattern',
  endgame: 'Endgame', game: 'Game analysis', resource: 'Resource index', roadmap: 'Roadmap', study: 'Study note',
  piece: 'Piece', technique: 'Technique', exercise: 'Exercise', project: 'Project'
};

export type Section = { key: string; name: string; type: PageType };
export type StarterPage = { title: string; section: string; type: PageType; body: string; aliases?: string[]; tags?: string[] };
export type Space = { sections: Section[]; pages: StarterPage[]; rules: Array<{ match: RegExp; section: string; type?: PageType }> };

export const PRACTICE_SECTION: Section = { key: 'practice', name: 'Daily practice', type: 'daily' };

const prompts = (...heads: string[]) => heads.map((h) => `## ${h}\n\n- \n`).join('\n');

const CHESS: Space = {
  sections: [
    { key: 'openings', name: 'Openings', type: 'opening' },
    { key: 'repertoire', name: 'Repertoire', type: 'repertoire' },
    { key: 'tactics', name: 'Tactics + Patterns', type: 'pattern' },
    { key: 'endgames', name: 'Endgames', type: 'endgame' },
    { key: 'games', name: 'Game Log', type: 'game' },
    { key: 'resources', name: 'Resources', type: 'resource' },
    { key: 'roadmap', name: 'Roadmap', type: 'roadmap' },
    { key: 'ai', name: 'Chess x AI', type: 'study' },
    PRACTICE_SECTION
  ],
  pages: [
    { title: 'Openings', section: 'openings', type: 'index', body: `Start with my White choice, my answer to 1.e4 and my answer to 1.d4. My repertoire: [[Opening Repertoire]].

For every opening keep the same fields: side, ECO family, my confidence, first moves, ideas, their best tries, traps, model games and sources. Confidence is a personal note.

- [[Caro-Kann]] · Black v 1.e4
- [[Italian]] · White
- [[London]] · White
- [[Queen's Gambit Declined]] · Black v 1.d4

Link a game from the [[Game Log]] the first time an opening gives you a position you can't explain.
` },
    { title: 'Caro-Kann', section: 'openings', type: 'opening', aliases: ['Caro-Kann Defence'], body: `Black v 1.e4 · B10 family · part of [[Opening Repertoire]]

Side: Black
ECO family: B10
My confidence:

## First moves

1.e4 c6 2.d4 d5. Compare 3.e5 Bf5 with 3.exd5 cxd5.

## Questions to answer

- In the Advance, what does getting the light-squared bishop out before …e6 achieve?
- Which White pawn will …c5 challenge?
- In the Exchange, redraw the pawn structure and find a useful square for each knight.

## Model position

Add one model position just before Black challenges the centre.

## Their best tries

- 

## Traps

- 

## Model games and sources

- 
` },
    { title: 'Italian', section: 'openings', type: 'opening', aliases: ['Italian Game'], body: `White · C50 family · part of [[Opening Repertoire]]

Side: White
ECO family: C50
My confidence:

## First moves

1.e4 e5 2.Nf3 Nc6 3.Bc4. Compare 3…Bc5 and 3…Nf6.

## Questions to answer

- Build one quiet line with d3 and castling. Which pieces must be ready before d4?

## Trap card: Fried Liver

3…Nf6 4.Ng5 d5 5.exd5 Nxd5?! 6.Nxf7. What changes after 5…Na5 instead? Record the opponent's sound alternative before relying on the trap.

## Their best tries

- 

## Model games and sources

- Link a game where your opponent left the main line.
` },
    { title: 'London', section: 'openings', type: 'opening', aliases: ['London System'], body: `White · D02 family · part of [[Opening Repertoire]]

Side: White
ECO family: D02
My confidence:

## First moves

1.d4 d5 2.Bf4.

## Questions to answer

- Set up a position with …c5 and …Qb6 pressure. What is attacked on b2, what is happening on d4, and can you afford your usual development move?
- Compare two legal responses in that exact position.

## Model positions

Save one diagram where c3 helps and one where a different central plan deserves consideration.

## Their best tries

- 

## Model games and sources

- 
` },
    { title: "Queen's Gambit Declined", section: 'openings', type: 'opening', aliases: ['QGD'], body: `Black v 1.d4 · D30 family · part of [[Opening Repertoire]]

Side: Black
ECO family: D30
My confidence:

## First moves

1.d4 d5 2.c4 e6 3.Nc3 Nf6.

## Questions to answer

- Where will the c8 bishop develop?
- Compare an example with central tension against one after cxd5 and …exd5.
- Mark a position where …c5 is prepared, and show what happens if it is played too early.

## Their best tries

- 

## Model games and sources

- 
` },
    { title: 'Opening Repertoire', section: 'repertoire', type: 'repertoire', body: `- My primary White choice: 
- Black v 1.e4: 
- Black v 1.d4: 

Against 1.c4 or 1.Nf3, which familiar structure can I reach legally?

Keep [[Italian]] and [[London]] available for exploration. Candidates for Black: [[Caro-Kann]] and [[Queen's Gambit Declined]].

For each active branch save one diagram, one plan and the first likely deviation. Add a trap only after recording the opponent's sound alternative.
` },
    { title: 'Tactics + Patterns', section: 'tactics', type: 'index', body: `Build from forks, pins and skewers into deflection, overloading, zwischenzug and promotion tactics.

## Starter card

- What was the defender doing twice?
- Which forcing move removes one duty?
- What changes if the opponent declines?

## Patterns I keep missing

For each, link the original position in the [[Game Log]] and a fresh example with the motif hidden.

- 
` },
    { title: 'Endgames', section: 'endgames', type: 'index', body: `Basic mates, opposition and the rule of the square first, then Lucena and Philidor.

For each position record: side to move, predicted result, critical square and actual continuation.

## Starter experiment

Change only the side to move. Did the evaluation change?

## Positions

- 

Optional extension: test the defending king's position in a wrong-coloured bishop and rook-pawn ending.
` },
    { title: 'Game Log', section: 'games', type: 'index', body: `One page per game: date, colour, opponent or game link, time control, result, opening, critical move.

- I expected:
- Their strongest reply was:
- The clue I missed was:

Annotate without assistance first, then check. Link one reusable lesson to [[Tactics + Patterns]], [[Endgames]] or the opening page. Include instructive wins as well as losses.
` },
    { title: 'Chess Roadmap', section: 'roadmap', type: 'roadmap', body: `Goal: roughly 800–1200 to 1600+ rapid in one named pool. Choose one platform and rapid pool for the target and keep a separate series for each provider and time control. Rating is an outcome to observe; each skill has its own board test in the studio definition (Edit definition). Writing here doesn't change what counts.

## Start here

Open a recent 15+10 game in the [[Game Log]]. Stop one move before the first decision you found difficult. Write what you thought the opponent threatened, two candidate moves and one reply to each. The position tells you where to start; you can demonstrate an earlier skill straight away with suitable evidence.

## Stages

1. Stop giving pieces away: threat scan, basic mates, recognise a repertoire position
2. See tactics coming: calculate a forcing line, turn a game into a drill, king and pawn technique
3. Make a plan: read the pawn structure, turn a model game into a repertoire decision, practical rook endings
4. Become solid: anticipate the opponent's plan, transfer analysis to club play

## Questions

- Which recent position supports the skill I think I have?
- Which skill would have changed my decision?

## A week

3–5 slow rapid games, short puzzle sessions and one opening, ending or model-game study. Adapt the volume to the time I have. Record the demonstration separately from the time spent.

## Measurements

- Rapid rating: rating points, higher is better within the same pool. Record provider, time control, date and games played. The 1600 goal is optional; the starting value shows once observed.
- Puzzle rating: a separate series from rapid. Reference points 1300 in Stage 1 and 1600 in Stage 2; at each, save two unfamiliar positions and explain the strongest defence before checking.
- Tactical calculation: correct positions out of those attempted. Record set, difficulty and first attempt. Five repeated solutions are one rehearsed position.
- Endgame execution: successful outcomes out of attempts, per named starting position and side. A held theoretical draw is a success for the defender.
- Transfer to play: a dated game position with analysis. Hours, puzzle rating and a finished reading list sit beside it without demonstrating a skill.
` },
    { title: 'Chess Resources', section: 'resources', type: 'resource', body: `Give each saved source one job, and embed its Athena item once (Embed Athena resource).

- Lichess Practice: a named ending
- Chernev, Logical Chess: Move by Move: an opening-to-middlegame decision
- Silman's Complete Endgame Course: a specific technique

For each: what position will I be able to play after this? Which game or criterion will I link it to?
` },
    { title: 'Chess x AI', section: 'ai', type: 'study', body: `An optional project alongside the playing roadmap. It never gates a playing skill.

Sequence: legal play → random baseline → material evaluation with minimax and alpha-beta → learned evaluation → write-up.

## First experiment

Save ten test positions, including stalemate, check and promotion. Can the baseline return a legal move, or correctly report a finished game, in all ten?

## Next

- Compare evaluators with an identical search budget.
- Then compare depths with the evaluator fixed.
- Use paired openings with colours reversed; report wins, draws and losses, the settings and one failure position.
- Link that position to a chess concept in [[Tactics + Patterns]] or [[Endgames]].
` }
  ],
  rules: [
    { match: /repertoire/, section: 'repertoire' },
    { match: /opening/, section: 'openings' },
    { match: /tactic|pattern|puzzle/, section: 'tactics' },
    { match: /endgame/, section: 'endgames' },
    { match: /game ?log|(^|\/)games?(\/|$)/, section: 'games' },
    { match: /resource/, section: 'resources' },
    { match: /roadmap/, section: 'roadmap' },
    { match: /(^|[\s/])(x )?ai([\s/.]|$)/, section: 'ai' }
  ]
};

const PIANO: Space = {
  sections: [
    { key: 'pieces', name: 'Pieces', type: 'piece' },
    { key: 'techniques', name: 'Techniques', type: 'technique' },
    { key: 'exercises', name: 'Exercises', type: 'exercise' },
    { key: 'resources', name: 'Resources', type: 'resource' },
    { key: 'roadmap', name: 'Roadmap', type: 'roadmap' },
    PRACTICE_SECTION
  ],
  pages: [
    { title: 'Pieces', section: 'pieces', type: 'index', body: `Repertoire and Song Ladder, linked. Choose one piece for pleasure and one contrasting study. Identify excerpts by bar range.

## Song Ladder

- 

## Dream list

- Clair de Lune
- Chopin, Nocturne Op. 9 No. 2

## For each piece

- Which arrangement am I learning?
- Where does the melody change hands?
- Which two bars need attention?

See [[Techniques]] for what each passage needs.
` },
    { title: 'Techniques', section: 'techniques', type: 'index', body: `Compare two recordings of the same phrase at the same pulse. Annotate the fingering or change in touch that made the difference.

- Can I hear the thumb crossing?
- Which voice disappears when the bass enters?

## Techniques I'm working on

- 
` },
    { title: 'Exercises', section: 'exercises', type: 'exercise', body: `How to practise: isolate one bar plus one note either side, work hands separately, then join.

- At what pulse do I get three clean takes?
- Does the repair hold starting one bar earlier?

For reading, log the first attempt separately. For aural work, keep the heard phrase and the response. Three clean takes before raising the tempo.

## Current

- 
` },
    { title: 'Piano Resources', section: 'resources', type: 'resource', body: `Each as its own Athena item (Embed Athena resource):

- It's Never Too Late to Play Piano
- ABRSM Initial Sight-Reading
- Discovering Music Theory, Grade 1

For intermediate work, link one Burgmüller Op. 100 study or one Bill Hilton improvisation lesson to a specific problem.

Which page or test will I use, and what will I play afterwards?
` },
    { title: 'Piano Roadmap', section: 'roadmap', type: 'roadmap', body: `Goal: read music, play favourite songs and classical repertoire, improvise and prepare for graded exams. The skills and their tests live in the studio definition (Edit definition); writing here doesn't change what counts. An intermediate player can try Stage 3 first and return to whichever earlier skill a passage exposes.

## Stages

0. Foundations: read the keyboard, hear and repeat, build a chord
1. Initial Grade: join the hands, read ahead, improvise a question and answer
2. Grade 1: even crossings, harmonise and transpose, shape a melody
3. Grades 2–3: coordinate hands and pedal, repair and recover, play a harmonic form by ear
4. Grades 4–5: voice two lines, perform and resume, arrange or improvise independently

Keep Songs I Like and Improvising open at every stage: [[Pieces]].

## Question

Which of reading, scales, chords, theory and aural work is limiting the music I want to play? Link the criterion and a recent take.

## Measurements

- Tempo: whole BPM, with beat unit, notes per beat, key, hands and passage. Higher is better for a named speed drill while the quality condition holds. Performance pulse has no preferred direction.
- Clean takes: successful consecutive performances out of attempts. Declare pitches, rhythm, fingering, pulse and any articulation or pedal condition before starting. Three clean takes before raising the tempo.
- Sight-reading: qualifying first attempts out of unfamiliar extracts.
- Recovery: successful starts out of distinct landmarks.

Mastery comes from a demonstration. Time spent and workbook pages stay in the practice log.
` }
  ],
  rules: [
    { match: /piece|repertoire|song/, section: 'pieces' },
    { match: /technique|scale|arpeggio/, section: 'techniques' },
    { match: /exercise|etude|étude|drill/, section: 'exercises' },
    { match: /resource/, section: 'resources' },
    { match: /roadmap/, section: 'roadmap' }
  ]
};

const SOFTWARE: Space = {
  sections: [
    { key: 'projects', name: 'Projects', type: 'project' },
    { key: 'languages', name: 'Languages', type: 'page' },
    { key: 'concepts', name: 'Concepts', type: 'page' },
    { key: 'resources', name: 'Resources', type: 'resource' },
    { key: 'roadmap', name: 'Roadmap', type: 'roadmap' },
    PRACTICE_SECTION
  ],
  pages: [
    { title: 'Projects', section: 'projects', type: 'index', body: `Who needs this, and what is the smallest useful thing they should be able to do?

Start one page for the tutoring question picker, a calculator game or a project of your choice. Record the user's task, three acceptance examples, a released revision and one actual observation from someone using it.

## First prompt

Where did the tester hesitate, and what did I change after seeing it?
` },
    { title: 'Languages', section: 'languages', type: 'index', body: `Which behaviour in this language surprised me?

For Python, predict what happens when two names refer to the same list and one is used to change it. Draw the state before and after, check the prediction, then explain how to make an independent copy.

Add one language page when a project gives you a reason to use it. Save a verified example with the language version and a link back to the feature.
` },
    { title: 'Concepts', section: 'concepts', type: 'index', body: `What must remain true for this algorithm to work?

Start a card for binary search. State the ordering assumption, trace an absent target between two neighbouring values, and give the smallest unsorted example that makes your version miss a value that is present. Link to the trace and test.

Later cards might cover a graph traversal, a state machine in a game, or the difference between a reference and a copy.
` },
    { title: 'Software Roadmap', section: 'roadmap', type: 'roadmap', body: `Which claim about my work could I demonstrate to another student today?

## Start here

Pick one small tool you would use yourself. A GCSE question picker for tutoring works well: select a topic and grade, get a suitable question, reveal its answer. One project can carry you through all four stages. If you already build games or apps, start with a feature you shipped and try its board test cold.

A board test is a short practical challenge. Before running anything, write down what you expect and why. Try at least one input you did not use while building the feature. Keep the input, result, explanation and revision together.

## Stages

1. Make a small program trustworthy: predict the result, specify a useful feature, build one complete path
2. Choose structures and find faults: choose a data structure, write tests that can catch a mistake, diagnose a defect
3. Ship a change someone else can run: hand over a release, make a reviewable change, preserve saved data across a change
4. Work independently on unfamiliar software: read an unfamiliar feature, evaluate a design decision, defend and adapt a project

A useful first entry: "I can explain why this bug occurred, reproduce it on the old revision and show why the fix holds." Keep failed attempts beside the successful one so you can see what changed.

## Measurements

- Projects shipped: whole distinct projects, with release revision, delivery method, real task and clean-run evidence. First benchmark: 1 usable project.
- PRs merged: with repository, PR, reviewer and passing checks. First benchmark: 1 independently reviewed PR. Splitting one change into several PRs gives no extra credit.
- Tests passing: passing out of agreed cases on a named revision, with failed and skipped counts. A skipped case is unresolved.
- Bugs fixed: distinct reproduced defects with failing input, cause, fixed revision and regression check.
- Performance: record inspections or comparisons per operation; for time, the median of at least five runs. Separate setup from repeated work.
- Independent use: successful real tasks out of attempted, with tester, revision and help given.

Sanctuary sessions record effort. The board tests establish what you can explain, change and hand over.
` },
    { title: 'Software Resources', section: 'resources', type: 'index', body: `What question did I open this for, and how did I check the answer?

Link an Athena resource such as the Python documentation, a Git guide, a worked algorithms example or an OCR CS topic. Record the section consulted, one prediction you made after reading it and the project or test where you verified it.

For an AI-assisted explanation, keep the independent check and identify any suggestion you rejected.
` }
  ],
  rules: [{ match: /project/, section: 'projects' }, { match: /python|javascript|typescript|language|c#|java\b|rust|go\b/, section: 'languages' }, { match: /concept|algorithm|search|sort|graph|recursion/, section: 'concepts' }, { match: /resource/, section: 'resources' }, { match: /roadmap/, section: 'roadmap' }]
};

const BLANK: Space = { sections: [{ key: 'notes', name: 'Notes', type: 'page' }, PRACTICE_SECTION], pages: [], rules: [] };

export function spaceFor(template: string): Space {
  return template === 'chess' ? CHESS : template === 'piano' ? PIANO : template === 'software' ? SOFTWARE : BLANK;
}

// ---------- links ----------

export type WikiLink = { raw: string; embed: boolean; target: string; heading: string; alias: string | null; index: number };
const LINK_RE = /(!?)\[\[([^[\]\n]+?)\]\]/g;

/**
 * The text with fenced code blocks and inline code spans blanked out (same length, newlines kept),
 * so a [[link]] written as an example inside code is never a link, a backlink or renamed.
 */
export function maskCode(body: string): string {
  const blank = (t: string) => t.replace(/[^\n]/g, ' ');
  // Fenced blocks: ``` or ~~~ to the matching fence (or the end of the text).
  let out = body.replace(/^( {0,3})(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^\1?\2[`~]*[ \t]*$|(?![\s\S]))/gm, blank);
  // Inline code: a run of backticks to the next run of the same length on the same paragraph.
  out = out.replace(/(`+)(?!`)[\s\S]*?[^`]\1(?!`)|(`+)[^`\n]+?\2/g, (m) => (m.includes('\n\n') ? m : blank(m)));
  return out;
}

export function parseLinks(body: string): WikiLink[] {
  const out: WikiLink[] = [];
  const masked = body.includes('`') || body.includes('~~~') ? maskCode(body) : body;
  // Outside code the masked text is the original, so the matches can be read from it directly.
  for (const m of masked.matchAll(LINK_RE)) {
    const inner = m[2]!;
    const bar = inner.indexOf('|');
    const ref = bar >= 0 ? inner.slice(0, bar) : inner;
    const alias = bar >= 0 ? inner.slice(bar + 1).trim() : null;
    const hash = ref.indexOf('#');
    out.push({ raw: m[0], embed: m[1] === '!', target: (hash >= 0 ? ref.slice(0, hash) : ref).trim(), heading: hash >= 0 ? ref.slice(hash + 1).trim() : '', alias: alias || null, index: m.index! });
  }
  return out;
}

/** The label a reader sees for a link: the alias, else the written target. */
export const linkLabel = (l: Pick<WikiLink, 'target' | 'heading' | 'alias'>) => l.alias ?? (l.heading ? `${l.target} › ${l.heading}` : l.target);

/** An Athena embed is written ![[athena:<item id>|Title]]. */
export const athenaEmbed = (itemId: string, title: string) => `![[athena:${itemId}|${title.replace(/[[\]|]/g, ' ').trim()}]]`;
export const athenaId = (l: WikiLink) => (l.embed && l.target.startsWith('athena:') ? l.target.slice(7) : null);

export type PageRef = { id: string; title: string; aliases: string[]; section: string; type: PageType };
export type Resolution = { kind: 'page'; id: string } | { kind: 'missing' } | { kind: 'ambiguous'; ids: string[] };

// Titles compare without emoji, variation selectors or extra spaces, so [[🤖 Chess x AI]] finds
// "Chess x AI" (and the reverse) whichever way the emoji was typed.
const key = (s: string) => s.trim().replace(/\.md$/i, '').normalize('NFC').replace(/\u00D7/g, 'x').replace(/\p{Extended_Pictographic}|[\uFE0E\uFE0F\u200D]/gu, '').replace(/\s+/g, ' ').trim().toLowerCase();
const base = (s: string) => key(s).split('/').pop()!;

/** Resolve a written target: an exact title first, then a unique alias. Paths resolve by their last part. */
export function resolveTarget(target: string, pages: PageRef[]): Resolution {
  const t = base(target);
  if (!t) return { kind: 'missing' };
  const byTitle = pages.filter((p) => key(p.title) === t);
  if (byTitle.length === 1) return { kind: 'page', id: byTitle[0]!.id };
  if (byTitle.length > 1) return { kind: 'ambiguous', ids: byTitle.map((p) => p.id) };
  const byAlias = pages.filter((p) => p.aliases.some((a) => key(a) === t));
  if (byAlias.length === 1) return { kind: 'page', id: byAlias[0]!.id };
  if (byAlias.length > 1) return { kind: 'ambiguous', ids: byAlias.map((p) => p.id) };
  return { kind: 'missing' };
}

/** A title is available if no other page of the studio has it as a title or alias. */
export function titleTaken(title: string, pages: PageRef[], except?: string): PageRef | null {
  const t = key(title);
  return pages.find((p) => p.id !== except && (key(p.title) === t || p.aliases.some((a) => key(a) === t))) ?? null;
}

const write = (target: string, heading: string, alias: string | null, embed = false) => `${embed ? '!' : ''}[[${target}${heading ? `#${heading}` : ''}${alias ? `|${alias}` : ''}]]`;

/**
 * Point every link that names `from` (by title, or a path ending in it) at `to`, keeping headings
 * and deliberate aliases. Used for rename and for redirecting links before a page is retired.
 */
export function retarget(body: string, from: string, to: string): string {
  const f = key(from);
  return replaceLinks(body, (l) => (l.embed || base(l.target) !== f ? l.raw : write(to, l.heading, l.alias)));
}

/** Replace each link outside code with `fn(link)`; code is left exactly as written. */
export function replaceLinks(body: string, fn: (l: WikiLink) => string): string {
  let out = '', at = 0;
  for (const l of parseLinks(body)) {
    out += body.slice(at, l.index) + fn(l);
    at = l.index + l.raw.length;
  }
  return out + body.slice(at);
}

export type Backlink = { sourceId: string; excerpt: string; index: number };
/** Pages linking to `id`, with the line around the link (links shown as their labels). */
export function backlinks(id: string, pages: Array<PageRef & { body: string }>): Backlink[] {
  const out: Backlink[] = [];
  for (const p of pages) {
    if (p.id === id) continue;
    for (const l of parseLinks(p.body)) {
      if (l.embed) continue;
      const r = resolveTarget(l.target, pages);
      if (r.kind === 'page' && r.id === id) {
        out.push({ sourceId: p.id, excerpt: excerptAt(p.body, l.index), index: l.index });
        break;
      }
    }
  }
  return out;
}

export function excerptAt(body: string, index: number): string {
  const start = body.lastIndexOf('\n', index) + 1;
  const endNl = body.indexOf('\n', index);
  const line = body.slice(start, endNl < 0 ? undefined : endNl);
  const plain = line.replace(LINK_RE, (raw) => linkLabel(parseLinks(raw)[0]!)).replace(/^\s*(#+|[-*>]|\d+\.)\s*/, '').trim();
  return plain.length > 140 ? `${plain.slice(0, 137)}…` : plain;
}

export type Edge = { from: string; to: string };
/** Directed "links to" edges between distinct pages, plus unresolved targets per page. */
export function linkGraph(pages: Array<PageRef & { body: string }>): { edges: Edge[]; unresolved: Array<{ from: string; target: string }> } {
  const edges = new Map<string, Edge>();
  const unresolved: Array<{ from: string; target: string }> = [];
  for (const p of pages) {
    for (const l of parseLinks(p.body)) {
      if (l.embed) continue;
      const r = resolveTarget(l.target, pages);
      if (r.kind === 'page') { if (r.id !== p.id) edges.set(`${p.id}>${r.id}`, { from: p.id, to: r.id }); }
      else if (!unresolved.some((u) => u.from === p.id && key(u.target) === key(l.target))) unresolved.push({ from: p.id, target: l.target });
    }
  }
  return { edges: [...edges.values()], unresolved };
}

// ---------- tags and frontmatter ----------

const TAG_RE = /(^|[\s(])#([A-Za-z][\w/-]*)/g;
/** Inline #tags outside code fences and code spans. Headings ("# Title") are not tags. */
export function inlineTags(body: string): string[] {
  const out = new Set<string>();
  let fenced = false;
  for (const line of body.split('\n')) {
    if (/^\s*```/.test(line)) { fenced = !fenced; continue; }
    if (fenced) continue;
    for (const m of line.replace(/`[^`]*`/g, '').matchAll(TAG_RE)) out.add(m[2]!.toLowerCase());
  }
  return [...out];
}
export const pageTags = (p: { tags: string[]; body: string }) => [...new Set([...p.tags.map((t) => t.replace(/^#/, '').toLowerCase()), ...inlineTags(p.body)])];

/** Read the YAML-ish frontmatter Obsidian writes: aliases and tags as [a, b] or "- a" lists, or a single value. */
export function frontmatter(text: string): { aliases: string[]; tags: string[]; body: string } {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!m) return { aliases: [], tags: [], body: text };
  const out: Record<string, string[]> = {};
  let cur: string | null = null;
  for (const line of m[1]!.split(/\r?\n/)) {
    const kv = /^([A-Za-z_-]+):\s*(.*)$/.exec(line);
    if (kv) {
      cur = kv[1]!.toLowerCase();
      const v = kv[2]!.trim();
      out[cur] = v.startsWith('[') ? v.replace(/^\[|\]$/g, '').split(',').map(clean).filter(Boolean) : v ? [clean(v)] : [];
    } else if (cur && /^\s*-\s+/.test(line)) out[cur]!.push(clean(line.replace(/^\s*-\s+/, '')));
  }
  return { aliases: [...(out.aliases ?? []), ...(out.alias ?? [])], tags: [...(out.tags ?? []), ...(out.tag ?? [])].map((t) => t.replace(/^#/, '')), body: text.slice(m[0].length) };
}
const clean = (s: string) => s.trim().replace(/^["']|["']$/g, '');

// ---------- hashing and diff ----------

export function textHash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export type DiffLine = { op: ' ' | '-' | '+'; text: string };
/** Line diff (LCS). Large inputs fall back to "all removed, all added". */
export function lineDiff(a: string, b: string): DiffLine[] {
  const x = a.split('\n'), y = b.split('\n');
  if (x.length * y.length > 250_000) return [...x.map((t) => ({ op: '-' as const, text: t })), ...y.map((t) => ({ op: '+' as const, text: t }))];
  const n = x.length, m = y.length;
  const L: number[][] = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i]![j] = x[i] === y[j] ? L[i + 1]![j + 1]! + 1 : Math.max(L[i + 1]![j]!, L[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (x[i] === y[j]) { out.push({ op: ' ', text: x[i]! }); i++; j++; }
    else if (L[i + 1]![j]! >= L[i]![j + 1]!) out.push({ op: '-', text: x[i++]! });
    else out.push({ op: '+', text: y[j++]! });
  }
  while (i < n) out.push({ op: '-', text: x[i++]! });
  while (j < m) out.push({ op: '+', text: y[j++]! });
  return out;
}

// ---------- Obsidian import ----------

export type SourceFile = { path: string; text: string };
export type ExistingPage = PageRef & { body: string; sourcePath: string | null; sourceHash: string | null; template: boolean };
export type NoteStatus = 'new' | 'unchanged' | 'changed' | 'overlap';
export type PlannedNote = {
  path: string; title: string; section: string; type: PageType; aliases: string[]; tags: string[]; body: string; hash: string;
  status: NoteStatus; existingId: string | null; suggested: boolean; duplicateOf: string[];
};
export type ImportPlan = { notes: PlannedNote[]; skipped: Array<{ path: string; reason: string }>; attachments: string[] };

const stem = (path: string) => path.split('/').pop()!.replace(/\.md$/i, '');
const dir = (path: string) => path.split('/').slice(0, -1).join('/');

/**
 * Scan a folder selection and propose a destination for each note. Nothing is written; folders
 * only inform the suggested section. Paths are relative to the chosen folder.
 */
export function planImport(files: SourceFile[], space: Space, existing: ExistingPage[]): ImportPlan {
  const skipped: ImportPlan['skipped'] = [];
  const attachments: string[] = [];
  const notes: PlannedNote[] = [];
  const sections = space.sections.filter((s) => s.key !== PRACTICE_SECTION.key);
  for (const f of files) {
    if (/(^|\/)\.(obsidian|trash|git)\//.test(f.path)) { skipped.push({ path: f.path, reason: 'Obsidian settings' }); continue; }
    if (!/\.md$/i.test(f.path)) { attachments.push(f.path); continue; }
    const fm = frontmatter(f.text);
    const lower = f.path.toLowerCase();
    const rule = space.rules.find((r) => r.match.test(lower));
    const section = sections.find((s) => s.key === rule?.section) ?? sections[0]!;
    const title = stem(f.path);
    const folder = dir(f.path).split('/').pop() ?? '';
    const isIndex = key(title) === key(folder) || /(^|\s)(index|overview|moc)$/i.test(title) || key(title) === key(section.name);
    const hash = textHash(f.text);
    const prior = existing.find((p) => p.sourcePath === f.path);
    const overlap = prior ? null : existing.find((p) => p.template && key(p.title) === key(title));
    notes.push({
      // A note imported before keeps the section and type the page has now (Dan may have moved it).
      path: f.path, title, section: prior?.section ?? section.key, type: prior?.type ?? rule?.type ?? (isIndex ? 'index' : section.type), aliases: fm.aliases, tags: fm.tags, body: fm.body, hash,
      status: prior ? (prior.sourceHash === hash ? 'unchanged' : 'changed') : overlap ? 'overlap' : 'new',
      existingId: prior?.id ?? overlap?.id ?? null, suggested: !!rule, duplicateOf: []
    });
  }
  // Same-named notes in different folders: both need a decision.
  for (const n of notes) n.duplicateOf = notes.filter((o) => o !== n && key(o.title) === key(n.title)).map((o) => o.path);
  return { notes, skipped, attachments };
}

export type OverlapChoice = 'both' | 'existing' | 'replace';
export type ChangedChoice = 'update' | 'skip';
export type NoteDecision = { title?: string; section?: string; type?: PageType; skip?: boolean; overlap?: OverlapChoice; changed?: ChangedChoice };
export type LinkChoice = Record<string, string | null>; // `${path}>${raw}` -> destination title or null (keep unresolved)

export type Prepared = {
  create: Array<{ path: string; title: string; section: string; type: PageType; aliases: string[]; tags: string[]; body: string; hash: string }>;
  replace: Array<{ id: string; path: string; title: string; section: string | null; type: PageType | null; body: string; hash: string; aliases: string[]; tags: string[] }>;
  resolved: number;
  unresolved: Array<{ path: string; raw: string; reason: 'missing' | 'ambiguous' | 'unsupported'; options: string[] }>;
  unchanged: number; skipped: number; problems: string[];
};

/**
 * Apply the reviewed decisions: settle titles, then rewrite every link across the whole selection
 * to the destination titles. A link to a path ("Openings/Caro-Kann") resolves against paths first,
 * then unambiguous titles and aliases, then existing studio pages. Display aliases and heading
 * targets are kept; block references and attachment embeds stay as written.
 */
export function prepareImport(plan: ImportPlan, decisions: Record<string, NoteDecision>, linkChoices: LinkChoice, existing: ExistingPage[]): Prepared {
  const problems: string[] = [];
  const kept = plan.notes.filter((n) => {
    const d = decisions[n.path] ?? {};
    if (d.skip || n.status === 'unchanged') return false;
    if (n.status === 'changed' && (d.changed ?? 'skip') === 'skip') return false;
    if (n.status === 'overlap' && d.overlap === 'existing') return false;
    return true;
  });
  const dest = new Map<string, string>(); // path -> destination title
  for (const n of plan.notes) {
    const d = decisions[n.path] ?? {};
    if (n.status === 'overlap' && d.overlap === 'existing') dest.set(n.path, existing.find((p) => p.id === n.existingId)!.title);
    else if (n.status === 'unchanged' || (n.status === 'changed' && (d.changed ?? 'skip') === 'skip')) dest.set(n.path, existing.find((p) => p.id === n.existingId)!.title);
    else if (!d.skip) dest.set(n.path, (d.title ?? n.title).trim());
  }
  for (const n of kept) {
    const d = decisions[n.path] ?? {};
    if (n.status === 'overlap' && !d.overlap) problems.push(`Choose what to do with “${n.title}”, which matches a template page.`);
  }
  const claims = new Map<string, string[]>();
  for (const n of kept) if (n.existingId && (n.status === 'changed' || decisions[n.path]?.overlap === 'replace')) claims.set(n.existingId, [...(claims.get(n.existingId) ?? []), n.path]);
  for (const [, who] of claims) if (who.length > 1) problems.push(`Only one note can replace the same studio page: ${who.join(', ')}. Choose Keep both for the others.`);
  // Titles must be unique across the studio after the import.
  const finalTitles = new Map<string, string[]>();
  const replacing = new Set(kept.filter((n) => n.existingId && (n.status === 'changed' || decisions[n.path]?.overlap === 'replace')).map((n) => n.existingId!));
  for (const p of existing) if (!replacing.has(p.id)) finalTitles.set(key(p.title), [...(finalTitles.get(key(p.title)) ?? []), `studio page “${p.title}”`]);
  for (const n of kept) {
    const t = dest.get(n.path)!;
    if (!t) problems.push(`${n.path} needs a title.`);
    finalTitles.set(key(t), [...(finalTitles.get(key(t)) ?? []), n.path]);
  }
  for (const [, who] of finalTitles) if (who.length > 1) problems.push(`More than one page would be called the same: ${who.join(', ')}. Rename one.`);

  const byPath = new Map(plan.notes.map((n) => [n.path.replace(/\.md$/i, '').toLowerCase(), n]));
  let resolved = 0;
  const unresolved: Prepared['unresolved'] = [];
  const rewrite = (n: PlannedNote) => replaceLinks(n.body, (l) => {
    const raw = l.raw;
    if (l.embed) {
      // Images are shown natively (![[name.png]]) and imported with the notes.
      if (isImageName(baseName(l.target))) return raw;
      unresolved.push({ path: n.path, raw, reason: 'unsupported', options: [] });
      return raw;
    }
    if (l.heading.startsWith('^')) { unresolved.push({ path: n.path, raw, reason: 'unsupported', options: [] }); return raw; }
    const choice = linkChoices[`${n.path}>${raw}`];
    if (choice !== undefined) {
      if (choice === null) { unresolved.push({ path: n.path, raw, reason: 'missing', options: [] }); return raw; }
      resolved++;
      return write(choice, l.heading, l.alias);
    }
    const hit = findNote(l.target, n.path, plan.notes, byPath);
    if (hit.kind === 'one') {
      const t = dest.get(hit.note.path);
      // Keep the authored wording when the destination's title differs (an alias, or a renamed duplicate).
      if (t) { resolved++; return write(t, l.heading, l.alias ?? (!l.target.includes('/') && key(l.target) !== key(t) ? l.target : null)); }
    }
    if (hit.kind === 'many') {
      unresolved.push({ path: n.path, raw, reason: 'ambiguous', options: hit.notes.map((x) => dest.get(x.path)).filter((x): x is string => !!x) });
      return raw;
    }
    const r = resolveTarget(l.target, existing);
    if (r.kind === 'page') { resolved++; return write(existing.find((p) => p.id === r.id)!.title, l.heading, l.alias); }
    unresolved.push({ path: n.path, raw, reason: r.kind === 'ambiguous' ? 'ambiguous' : 'missing', options: r.kind === 'ambiguous' ? r.ids.map((id) => existing.find((p) => p.id === id)!.title) : [] });
    return raw;
  });
  const create: Prepared['create'] = [], replace: Prepared['replace'] = [];
  for (const n of kept) {
    const d = decisions[n.path] ?? {};
    const body = rewrite(n);
    const title = dest.get(n.path)!;
    if (n.existingId && (n.status === 'changed' || d.overlap === 'replace')) replace.push({ id: n.existingId, path: n.path, title, section: d.section ?? n.section, type: d.type ?? n.type, body, hash: n.hash, aliases: n.aliases, tags: n.tags });
    else create.push({ path: n.path, title, section: d.section ?? n.section, type: d.type ?? n.type, aliases: n.aliases, tags: n.tags, body, hash: n.hash });
  }
  return { create, replace, resolved, unresolved, unchanged: plan.notes.filter((n) => n.status === 'unchanged').length, skipped: plan.notes.filter((n) => decisions[n.path]?.skip).length, problems };
}

function findNote(target: string, from: string, notes: PlannedNote[], byPath: Map<string, PlannedNote>): { kind: 'one'; note: PlannedNote } | { kind: 'many'; notes: PlannedNote[] } | { kind: 'none' } {
  const t = key(target);
  if (!t) return { kind: 'none' };
  if (t.includes('/')) {
    const rel = [dir(from), t].filter(Boolean).join('/').toLowerCase();
    const exact = byPath.get(rel) ?? byPath.get(t);
    if (exact) return { kind: 'one', note: exact };
    const ends = notes.filter((n) => n.path.replace(/\.md$/i, '').toLowerCase().endsWith(`/${t}`));
    if (ends.length === 1) return { kind: 'one', note: ends[0]! };
    if (ends.length > 1) return { kind: 'many', notes: ends };
  }
  const b = base(t);
  // A note naming its own title in a link means another note of that name, not itself.
  const named = notes.filter((n) => key(n.title) === b && (n.path !== from || notes.filter((o) => key(o.title) === b).length === 1));
  if (named.length === 1) return { kind: 'one', note: named[0]! };
  if (named.length > 1) {
    const near = named.filter((n) => dir(n.path) === dir(from));
    if (near.length === 1) return { kind: 'one', note: near[0]! };
    return { kind: 'many', notes: named };
  }
  const aliased = notes.filter((n) => n.aliases.some((a) => key(a) === b));
  if (aliased.length === 1) return { kind: 'one', note: aliased[0]! };
  if (aliased.length > 1) return { kind: 'many', notes: aliased };
  return { kind: 'none' };
}

// ---------- daily practice ----------

/** One daily practice page per studio and learning day (04:00 Europe/London), e.g. "Practice · 11 Dec 2026". */
export const dailyTitle = (isoDate: string) => `Practice · ${new Date(`${isoDate}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })}`;

/** Two titles name the same page (case, emoji and spacing ignored). */
export const sameTitle = (a: string, b: string) => key(a) === key(b);

// ---------- Obsidian plugin blocks ----------

/**
 * What Euly can do with a fenced plugin block from Obsidian. A simple Dataview LIST/TABLE over a
 * folder becomes a native list of the pages imported from that folder; a dataviewjs task-progress
 * snippet becomes a progress bar for this page. Anything else is kept as written, shown quietly.
 */
export type PluginBlock =
  | { kind: 'pages'; from: string; newestFirst: boolean; partial: string | null }
  | { kind: 'progress'; partial: string | null }
  | { kind: 'other'; plugin: string };

export const PLUGIN_LANGS = new Set(['dataview', 'dataviewjs', 'tasks', 'query', 'button', 'chart', 'tracker', 'meta-bind', 'meta-bind-button', 'kanban', 'leaflet', 'excalidraw', 'mermaid', 'contributionGraph', 'heatmap-calendar', 'calendar-heatmap', 'dv']);

export function pluginBlock(lang: string, code: string): PluginBlock | null {
  const l = lang.trim();
  if (!PLUGIN_LANGS.has(l)) return null;
  if (l === 'dataview' || l === 'dv') {
    // The whole query must be this grammar (lines or one line, any spacing); any other clause
    // (WHERE, GROUP BY, LIMIT, FLATTEN…) keeps it as written, never silently dropped (review of PRs 29-34).
    const q = code.replace(/\s+/g, ' ').trim();
    const m = /^(LIST|TABLE)(?: WITHOUT ID)?((?: (?!FROM\b)[^"]+?)?) FROM "([^"]+)"(?: SORT file\.(ctime|mtime|name)(?: (ASC|DESC))?)?$/i.exec(q);
    if (m) {
      const columns = m[1]!.toUpperCase() === 'TABLE' ? m[2]!.trim() : '';
      if (m[1]!.toUpperCase() === 'LIST' && m[2]!.trim()) return { kind: 'other', plugin: l };
      const by = m[4]?.toLowerCase(), desc = (m[5] ?? 'ASC').toUpperCase() === 'DESC';
      const notes = [columns ? `its columns (${columns}) aren't shown` : null, by === 'mtime' ? 'it is ordered by when each page was added, not last modified' : null, by === 'name' ? 'it is ordered by when each page was added, not by name' : null].filter(Boolean);
      return { kind: 'pages', from: m[3]!.replace(/\/+$/, ''), newestFirst: by !== 'name' && desc, partial: notes.length ? notes.join('; ') : null };
    }
  }
  if (l === 'dataviewjs' && /file\.tasks/.test(code) && /completed/.test(code)) {
    // Filters other than "completed" (a tag, a section, a date) aren't applied: say so.
    const filters = [...code.matchAll(/\.(?:where|filter)\s*\(([^)]*)\)/g)].map((x) => x[1]!).filter((f) => !/^\s*\w+\s*=>\s*!?\s*\w+\.completed\s*$/.test(f));
    return { kind: 'progress', partial: filters.length ? 'its extra filters aren\u2019t applied; this counts every checkbox on the page' : null };
  }
  return { kind: 'other', plugin: l };
}

/**
 * Pages imported from a Dataview FROM folder. Imports keep paths relative to the folder Dan
 * chose, so "3 - General/Chess/Games" matches pages whose source folder is "Games" (any suffix).
 */
export function pagesFrom<P extends { sourcePath: string | null }>(from: string, pages: P[]): P[] {
  const f = from.replace(/\\/g, '/').toLowerCase().split('/').filter(Boolean);
  return pages.filter((p) => {
    if (!p.sourcePath) return false;
    const dir = p.sourcePath.replace(/\\/g, '/').toLowerCase().split('/').filter(Boolean).slice(0, -1);
    // Some leading part of the page's folder must be the end of the FROM path (subfolders count).
    for (let k = Math.min(dir.length, f.length); k > 0; k--) if (dir.slice(0, k).join('/') === f.slice(-k).join('/')) return true;
    return false;
  });
}

/** The studio section an Obsidian folder maps to (the same rules as import), if any. */
export function sectionForFolder(space: Space, folder: string): string | null {
  const lower = `${folder.replace(/\\/g, '/').toLowerCase().replace(/\/+$/, '')}/`;
  const last = `${lower.split('/').filter(Boolean).pop() ?? ''}/`;
  return space.rules.find((r) => r.match.test(last))?.section ?? null;
}
