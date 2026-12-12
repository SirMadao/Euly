// Forge studio v2 (design/screens/forge-studio-v2.md) worked examples.
import { describe, expect, it } from 'vitest';
import { backlinks, dailyTitle, frontmatter, inlineTags, lineDiff, linkGraph, pagesFrom, parseLinks, planImport, pluginBlock, prepareImport, resolveTarget, retarget, sectionForFolder, spaceFor, titleTaken, type ExistingPage, type PageRef } from '../src/pages';

const page = (id: string, title: string, body = '', aliases: string[] = []): PageRef & { body: string } => ({ id, title, aliases, section: 'openings', type: 'opening', body });

describe('wikilinks', () => {
  it('parses targets, headings, aliases and embeds', () => {
    const [a, b, c] = parseLinks('See [[Caro-Kann|my defence]], [[Endgames#Opposition]] and ![[athena:abc|Book]].');
    expect(a).toMatchObject({ target: 'Caro-Kann', alias: 'my defence', embed: false });
    expect(b).toMatchObject({ target: 'Endgames', heading: 'Opposition', alias: null });
    expect(c).toMatchObject({ target: 'athena:abc', embed: true });
  });
  it('resolves by title, then alias, and paths by their last part', () => {
    const pages = [page('1', 'Caro-Kann', '', ['CK']), page('2', 'London')];
    expect(resolveTarget('caro-kann', pages)).toEqual({ kind: 'page', id: '1' });
    expect(resolveTarget('Openings/Caro-Kann.md', pages)).toEqual({ kind: 'page', id: '1' });
    expect(resolveTarget('CK', pages)).toEqual({ kind: 'page', id: '1' });
    expect(resolveTarget('Italian', pages)).toEqual({ kind: 'missing' });
    expect(titleTaken('ck', pages)?.id).toBe('1');
  });
  it('rename keeps deliberate aliases and headings', () => {
    expect(retarget('[[Caro-Kann|my defence]] and [[Caro-Kann#Advance]] and [[Italian]]', 'Caro-Kann', 'Caro-Kann Defence'))
      .toBe('[[Caro-Kann Defence|my defence]] and [[Caro-Kann Defence#Advance]] and [[Italian]]');
  });
  it('backlinks show the referring line; graph lists unresolved targets once', () => {
    const pages = [page('ck', 'Caro-Kann'), page('rep', 'Black repertoire', 'Lines\n- Against 1.e4: [[Caro-Kann|my defence]]\n- [[Nope]] [[Nope]]')];
    expect(backlinks('ck', pages)).toEqual([{ sourceId: 'rep', excerpt: 'Against 1.e4: my defence', index: expect.any(Number) }]);
    expect(linkGraph(pages)).toEqual({ edges: [{ from: 'rep', to: 'ck' }], unresolved: [{ from: 'rep', target: 'Nope' }] });
  });
});

describe('tags, frontmatter, diff, daily', () => {
  it('reads inline tags outside code and frontmatter lists', () => {
    expect(inlineTags('# Heading\nA #fork and `#not` here\n```\n#nope\n```\n(#pin)')).toEqual(['fork', 'pin']);
    expect(frontmatter('---\naliases: [CK, "Caro"]\ntags:\n  - opening\n  - "#black"\n---\nBody')).toEqual({ aliases: ['CK', 'Caro'], tags: ['opening', 'black'], body: 'Body' });
  });
  it('diffs lines', () => {
    expect(lineDiff('a\nb\nc', 'a\nc\nd')).toEqual([{ op: ' ', text: 'a' }, { op: '-', text: 'b' }, { op: ' ', text: 'c' }, { op: '+', text: 'd' }]);
  });
  it('names the daily page by learning day', () => expect(dailyTitle('2026-12-11')).toBe('Practice · 11 Dec 2026'));
  it('the chess template links resolve to its own pages', () => {
    const s = spaceFor('chess');
    const refs = s.pages.map((p, i) => ({ ...p, id: String(i), aliases: [] }));
    expect(linkGraph(refs).unresolved).toEqual([]);
    expect(s.sections.every((x) => s.pages.some((p) => p.section === x.key) || x.key === 'practice')).toBe(true);
  });
});

describe('Obsidian import', () => {
  const chess = spaceFor('chess');
  const vault = [
    { path: 'Chess/Openings/Caro-Kann.md', text: '---\naliases: [CK]\n---\nIdeas' },
    { path: 'Chess/Opening Repertoire.md', text: 'Black: [[Openings/Caro-Kann|my defence]] and [[CK]] and [[Missing]] and [[Caro-Kann#^block1]]' },
    { path: 'Chess/Openings/London.md', text: 'London system' },
    { path: 'Chess/Game Log/London.md', text: 'Game in London v Sam, see [[London]]' },
    { path: 'Chess/Tactics + Patterns.md', text: '![[board.png]]' },
    { path: 'Chess/board.png', text: '' },
    { path: '.obsidian/app.json', text: '{}' }
  ];
  const plan = planImport(vault, chess, []);
  it('suggests sections without keeping folders and inventories attachments', () => {
    const by = Object.fromEntries(plan.notes.map((n) => [n.path, n.section]));
    expect(by).toEqual({ 'Chess/Openings/Caro-Kann.md': 'openings', 'Chess/Opening Repertoire.md': 'repertoire', 'Chess/Openings/London.md': 'openings', 'Chess/Game Log/London.md': 'games', 'Chess/Tactics + Patterns.md': 'tactics' });
    expect(plan.notes.find((n) => n.path === 'Chess/Tactics + Patterns.md')!.type).toBe('index');
    expect(plan.attachments).toEqual(['Chess/board.png']);
    expect(plan.skipped).toEqual([{ path: '.obsidian/app.json', reason: 'Obsidian settings' }]);
    expect(plan.notes.find((n) => n.path === 'Chess/Openings/London.md')!.duplicateOf).toEqual(['Chess/Game Log/London.md']);
  });
  it('requires a choice for two notes called London, then rewrites links across the selection', () => {
    expect(prepareImport(plan, {}, {}, []).problems[0]).toMatch(/same/);
    const p = prepareImport(plan, { 'Chess/Game Log/London.md': { title: 'Game v Sam (London)' } }, {}, []);
    expect(p.problems).toEqual([]);
    const rep = p.create.find((c) => c.path === 'Chess/Opening Repertoire.md')!;
    expect(rep.body).toBe('Black: [[Caro-Kann|my defence]] and [[Caro-Kann|CK]] and [[Missing]] and [[Caro-Kann#^block1]]');
    // [[London]] in the game note means the other London (the opening), not itself.
    expect(p.create.find((c) => c.path === 'Chess/Game Log/London.md')!.body).toBe('Game in London v Sam, see [[London]]');
    expect(p.unresolved.map((u) => [u.raw, u.reason])).toEqual([['[[Missing]]', 'missing'], ['[[Caro-Kann#^block1]]', 'unsupported']]);
    // Image embeds are shown natively and imported with the notes, so they aren't "unsupported".
    expect(p.create.some((c) => c.body.includes('![[board.png]]'))).toBe(true);
  });
  it('re-importing unchanged notes proposes nothing; changed notes wait for review; template overlaps need a choice', () => {
    const p1 = prepareImport(plan, { 'Chess/Game Log/London.md': { title: 'Game v Sam (London)' } }, {}, []);
    const existing: ExistingPage[] = p1.create.map((c, i) => ({ id: `p${i}`, title: c.title, aliases: c.aliases, section: c.section, type: c.type, body: c.body, sourcePath: c.path, sourceHash: c.hash, template: false }));
    const again = planImport(vault, chess, existing);
    expect(again.notes.every((n) => n.status === 'unchanged')).toBe(true);
    expect(prepareImport(again, {}, {}, existing)).toMatchObject({ create: [], replace: [], unchanged: 5 });
    const edited = vault.map((f) => (f.path === 'Chess/Openings/London.md' ? { ...f, text: 'London system v2' } : f));
    const p3 = planImport(edited, chess, existing);
    expect(p3.notes.find((n) => n.path === 'Chess/Openings/London.md')!.status).toBe('changed');
    expect(prepareImport(p3, {}, {}, existing).replace).toEqual([]);
    expect(prepareImport(p3, { 'Chess/Openings/London.md': { changed: 'update' } }, {}, existing).replace).toHaveLength(1);
    const tmpl: ExistingPage[] = [{ id: 't', title: 'Caro-Kann', aliases: [], section: 'openings', type: 'opening', body: 'prompt', sourcePath: null, sourceHash: null, template: true }];
    const p4 = planImport(vault.slice(0, 1), chess, tmpl);
    expect(p4.notes[0]!.status).toBe('overlap');
    expect(prepareImport(p4, {}, {}, tmpl).problems[0]).toMatch(/template/);
    expect(prepareImport(p4, { [vault[0]!.path]: { overlap: 'replace' } }, {}, tmpl).replace[0]!.id).toBe('t');
  });
});

describe('import guards', () => {
  it('two notes cannot replace the same template page', () => {
    const tmpl: ExistingPage[] = [{ id: 't', title: 'London', aliases: [], section: 'openings', type: 'opening', body: '', sourcePath: null, sourceHash: null, template: true }];
    const files = [{ path: 'Openings/London.md', text: 'a' }, { path: 'Games/London.md', text: 'b' }];
    const plan = planImport(files, spaceFor('chess'), tmpl);
    const p = prepareImport(plan, { 'Openings/London.md': { overlap: 'replace' }, 'Games/London.md': { overlap: 'replace', title: 'Game v Sam' } }, {}, tmpl);
    expect(p.problems.some((x) => x.startsWith('Only one note'))).toBe(true);
    expect(prepareImport(plan, { 'Openings/London.md': { overlap: 'replace' }, 'Games/London.md': { overlap: 'both', title: 'Game v Sam' } }, {}, tmpl).problems).toEqual([]);
  });
});

describe('emoji in titles', () => {
  it('matches links with or without a leading emoji', () => {
    const plan = planImport([{ path: 'Chess/🤖 Chess x AI.md', text: 'AI' }, { path: 'Chess/♟ Chess Roadmap.md', text: 'See [[🤖 Chess x AI]] and [[Chess x AI|ai]] and [[🤖️ Chess x AI]]' }], spaceFor('chess'), []);
    const p = prepareImport(plan, {}, {}, []);
    expect(p.unresolved).toEqual([]);
    expect(p.create.find((c) => c.path.includes('Roadmap'))!.body).toBe('See [[🤖 Chess x AI]] and [[🤖 Chess x AI|ai]] and [[🤖 Chess x AI]]');
    expect(resolveTarget('Chess x AI', [page('1', '🤖 Chess x AI')])).toEqual({ kind: 'page', id: '1' });
  });
});

describe('Obsidian plugin blocks', () => {
  it('turns a folder Dataview list into a native page list', () => {
    expect(pluginBlock('dataview', 'LIST FROM "3 - General/Chess/Games"\nSORT file.ctime DESC')).toEqual({ kind: 'pages', from: '3 - General/Chess/Games', newestFirst: true, partial: null });
    // Dan's opening table asks for columns Euly doesn't show: labelled as partly shown.
    expect(pluginBlock('dataview', 'TABLE side, eco, confidence\nFROM "Chess/Openings"')).toMatchObject({ kind: 'pages', from: 'Chess/Openings', partial: "its columns (side, eco, confidence) aren't shown" });
    expect(pluginBlock('dataview', 'TABLE rating FROM "Games"\nWHERE rating > 3')).toEqual({ kind: 'other', plugin: 'dataview' });
    expect(pluginBlock('dataview', 'LIST FROM "Openings" WHERE false')).toEqual({ kind: 'other', plugin: 'dataview' });
    expect(pluginBlock('dataview', 'LIST FROM "Openings" SORT file.mtime DESC')).toMatchObject({ kind: 'pages', partial: expect.stringContaining('not last modified') });
  });
  it('recognises the task progress snippet', () => {
    expect(pluginBlock('dataviewjs', 'const t = dv.current().file.tasks;\nconst d = t.where(x => x.completed).length;')).toEqual({ kind: 'progress', partial: null });
    expect(pluginBlock('dataviewjs', 'const t = dv.current().file.tasks.where(x => x.section.subpath == "Week");\nconst d = t.where(x => x.completed).length;')).toMatchObject({ kind: 'progress', partial: expect.stringContaining('extra filters') });
    expect(pluginBlock('dataviewjs', 'dv.list([1,2])')).toEqual({ kind: 'other', plugin: 'dataviewjs' });
  });
  it('leaves ordinary code alone', () => {
    expect(pluginBlock('js', 'x')).toBeNull();
    expect(pluginBlock('', 'x')).toBeNull();
  });
  it('finds pages imported from the FROM folder and its subfolders', () => {
    const ps = [{ id: 'a', sourcePath: 'Games/2026-12-01 Loss.md' }, { id: 'b', sourcePath: 'Games/Blitz/x.md' }, { id: 'c', sourcePath: 'Game Log.md' }, { id: 'd', sourcePath: null }, { id: 'e', sourcePath: 'Openings/Games.md' }];
    expect(pagesFrom('3 - General/Chess/Games', ps).map((p) => p.id)).toEqual(['a', 'b']);
  });
  it('matches a times sign as x in titles', () => {
    expect(resolveTarget('🤖 Chess × AI', [page('p', 'Chess x AI')])).toEqual({ kind: 'page', id: 'p' });
  });
});

describe('sectionForFolder', () => {
  it('maps a Dataview folder to the studio section', () => {
    expect(sectionForFolder(spaceFor('chess'), '3 - General/Chess/Games')).toBe('games');
    expect(sectionForFolder(spaceFor('chess'), 'Random')).toBeNull();
  });
});

describe('links inside code stay literal (review 2026-12, Medium)', () => {
  const body = 'See [[Caro-Kann]].\n\n```\nExample: [[Caro-Kann]]\n```\n\nInline `[[Caro-Kann]]` too, and [[Caro-Kann|the Caro]].';
  it('are not parsed, so they are not backlinks', () => {
    expect(parseLinks(body).map((l) => l.raw)).toEqual(['[[Caro-Kann]]', '[[Caro-Kann|the Caro]]']);
  });
  it('are not rewritten on rename', () => {
    expect(retarget(body, 'Caro-Kann', 'Caro-Kann Defence')).toBe('See [[Caro-Kann Defence]].\n\n```\nExample: [[Caro-Kann]]\n```\n\nInline `[[Caro-Kann]]` too, and [[Caro-Kann Defence|the Caro]].');
  });
  it('an unclosed fence hides the rest, and plain text is unchanged', () => {
    expect(parseLinks('a [[X]]\n~~~\n[[Y]]')).toHaveLength(1);
    expect(retarget('no links', 'X', 'Y')).toBe('no links');
  });
});
