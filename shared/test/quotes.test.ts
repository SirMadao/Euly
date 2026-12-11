// Athena quotes (design/screens/athena-quotes.md) worked examples.
import { describe, expect, it } from 'vitest';
import { cleanQuoteText, eligibleQuotes, importCockpitGain, importEffect, parseQuoteNote, pickDaily, planQuoteImport, sameQuote, searchQuotes, suggestMapping, type Quote, type QuoteCollection } from '../src/quotes';

const q = (id: string, over: Partial<Quote> = {}): Quote => ({ id, kind: 'item', itemId: id, text: `text ${id}`, author: '', sourceTitle: '', locator: '', url: '', sourceItemId: null, favourite: false, cockpit: 'follow', collections: [], createdAt: 0, ...over });
const col = (id: string, cockpit = false): QuoteCollection => ({ id, name: id, emoji: '', cockpit, position: 0 });

describe('cockpit selection', () => {
  it('one quote in Calm and Discipline rotates once; exclude wins; always counts; favourites feed', () => {
    const quotes = [q('a', { collections: ['calm', 'discipline'] }), q('b', { collections: ['calm'], cockpit: 'exclude' }), q('c', { cockpit: 'always' }), q('d', { favourite: true }), q('e')];
    expect(eligibleQuotes(quotes, [col('calm', true), col('discipline', true)], false).map((x) => x.id)).toEqual(['a', 'c']);
    expect(eligibleQuotes(quotes, [col('calm'), col('discipline')], true).map((x) => x.id)).toEqual(['c', 'd']);
  });
  it('keeps the day pick, replaces a withdrawn one, cycles before repeating', () => {
    const d1 = pickDaily(null, ['b', 'a', 'c'], '2026-12-11');
    expect(d1.id).toBe('a');
    expect(pickDaily(d1, ['a', 'b', 'c', 'z'], '2026-12-11')).toBe(d1);
    expect(pickDaily(d1, ['b', 'c'], '2026-12-11').id).toBe('b');
    const d2 = pickDaily(d1, ['a', 'b', 'c'], '2026-12-12');
    const d3 = pickDaily(d2, ['a', 'b', 'c'], '2026-12-13');
    const d4 = pickDaily(d3, ['a', 'b', 'c'], '2026-12-14');
    expect([d1.id, d2.id, d3.id]).toEqual(['a', 'b', 'c']);
    expect(d4.id).toBe('a');
    expect(pickDaily(d4, [], '2026-12-15').id).toBeNull();
  });
});

describe('matching and search', () => {
  it('ignores case and punctuation; unknown author matches any', () => {
    expect(sameQuote({ text: 'Be water, my friend.', author: 'Bruce Lee' }, { text: 'be water my friend', author: 'Unknown' })).toBe(true);
    expect(sameQuote({ text: 'Be water', author: 'Bruce Lee' }, { text: 'Be water', author: 'Lao Tzu' })).toBe(false);
  });
  it('searches text, author, source and linked item title', () => {
    const qs = [q('a', { text: 'Carpe diem', author: 'Horace' }), q('b', { sourceItemId: 'book' })];
    expect(searchQuotes(qs, 'horace', () => undefined).map((x) => x.id)).toEqual(['a']);
    expect(searchQuotes(qs, 'meditations', (id) => (id === 'book' ? 'Meditations' : undefined)).map((x) => x.id)).toEqual(['b']);
  });
});

describe('Obsidian quotes import', () => {
  const discipline = '# 🔥 Discipline\n\n## Bruce Lee\n\n> [!quote]\n> Be water, my friend.\n\n> [!quote]\n> Absorb what is useful,\n> discard what is not.\n> — [Tao of Jeet Kune Do](https://example.com/tao), p. 12\n\n## Unknown\n\n> Discipline is choosing.\n\n> [!note] Thought\n> This is my note';
  it('an author heading above two callouts gives two cards; sources and locators are kept; other callouts wait for review', () => {
    const p = parseQuoteNote(discipline);
    expect(p.map((x) => [x.author, x.text, x.sourceTitle, x.url, x.locator, !!x.review])).toEqual([
      ['Bruce Lee', 'Be water, my friend.', '', '', '', false],
      ['Bruce Lee', 'Absorb what is useful,\ndiscard what is not.', 'Tao of Jeet Kune Do', 'https://example.com/tao', 'p. 12', false],
      ['Unknown', 'Discipline is choosing.', '', '', '', false],
      ['Unknown', 'This is my note', '', '', '', true]
    ]);
    expect(parseQuoteNote('> Know thyself.\n> — Socrates')[0]).toMatchObject({ author: 'Socrates', text: 'Know thyself.' });
  });
  it('maps notes by name; the same quote in Discipline and Favourites is one candidate; re-import adds nothing', () => {
    const cols = [{ ...col('d1'), name: 'Discipline', emoji: '🔥' }];
    const files = [{ path: 'Quotes/🔥 Discipline.md', text: discipline }, { path: 'Quotes/Favourites.md', text: '## Bruce Lee\n> [!quote]\n> Be water, my friend.' }, { path: 'Quotes/Quotes Index.md', text: '- [[Discipline]]' }, { path: 'Quotes/Stoics.md', text: '> Memento mori.\n> — Marcus Aurelius' }];
    const maps = Object.fromEntries(files.map((f) => [f.path, suggestMapping(f.path, cols, f.text)]));
    expect(Object.values(maps).map((m) => m.kind)).toEqual(['collection', 'favourites', 'skip', 'collection']);
    expect(maps['Quotes/Stoics.md']).toEqual({ kind: 'collection', collectionId: null, name: 'Stoics' });
    const plan = planQuoteImport(files, maps, []);
    const water = plan.candidates.find((c) => c.text.startsWith('Be water'))!;
    expect(water).toMatchObject({ collections: ['d1'], favourite: true, paths: ['Quotes/🔥 Discipline.md', 'Quotes/Favourites.md'] });
    expect(plan.candidates.find((c) => c.text === 'Memento mori.')!.collections).toEqual(['new:Stoics']);
    // After import, the same material changes nothing.
    const saved: Quote[] = plan.candidates.map((c, i) => q(`q${i}`, { text: c.text, author: c.author, sourceTitle: c.sourceTitle, favourite: c.favourite, collections: c.collections.map((k) => (k === 'new:Stoics' ? 'stoics' : k)) }));
    const again = planQuoteImport(files, { ...maps, 'Quotes/Stoics.md': { kind: 'collection', collectionId: 'stoics', name: 'Stoics' } }, saved);
    expect(importEffect(again, saved, (c) => !c.review)).toEqual({ created: 0, memberships: 0, favourites: 0, unchanged: 4 });
  });
});

describe('import effect on Cockpit (review 2026-12, High)', () => {
  it('counts already saved quotes that join a shown collection, and Favourites when shown', () => {
    const cols = [{ ...col('d1'), name: 'Discipline', cockpit: true }, { ...col('l1'), name: 'Life', cockpit: false }];
    const saved = [q('s1', { text: 'Be water, my friend.', author: 'Bruce Lee', collections: ['l1'] })];
    const files = [{ path: 'Discipline.md', text: '## Bruce Lee\n> [!quote]\n> Be water, my friend.' }, { path: 'Favourites.md', text: '> Memento mori.\n> — Marcus Aurelius' }, { path: 'Life.md', text: '> Carpe diem.\n> — Horace' }];
    const maps = { 'Discipline.md': { kind: 'collection' as const, collectionId: 'd1', name: '' }, 'Favourites.md': { kind: 'favourites' as const }, 'Life.md': { kind: 'collection' as const, collectionId: 'l1', name: '' } };
    const plan = planQuoteImport(files, maps, saved);
    const all = () => true;
    expect(importCockpitGain(plan, saved, cols, false, all).map((c) => c.text)).toEqual(['Be water, my friend.']);
    expect(importCockpitGain(plan, saved, cols, true, all).map((c) => c.text).sort()).toEqual(['Be water, my friend.', 'Memento mori.']);
    // Already in rotation: not a gain.
    expect(importCockpitGain(plan, saved, cols.map((c) => ({ ...c, cockpit: true })), false, all).map((c) => c.text)).toEqual(['Carpe diem.']);
  });
});

describe('cleanQuoteText (Dan, 2026-12-11)', () => {
  it('drops a nested quote marker and one pair of wrapping marks', () => {
    expect(cleanQuoteText('> "Life is like a pencil that will surely run out"')).toBe('Life is like a pencil that will surely run out');
    expect(cleanQuoteText('“You’re writing your own life story every day”')).toBe('You’re writing your own life story every day');
    expect(cleanQuoteText('> > line one\n> line two')).toBe('line one\nline two');
  });
  it('keeps marks that are part of the text', () => {
    expect(cleanQuoteText('He said "go" and "stay"')).toBe('He said "go" and "stay"');
    expect(cleanQuoteText('"Go," he said. "Now."')).toBe('"Go," he said. "Now."');
    expect(cleanQuoteText('Plain words')).toBe('Plain words');
  });
  it('the importer stores clean text from a callout with a nested quote', () => {
    const [q] = parseQuoteNote('# Nami\n> [!quote]\n> > "Life is like a pencil"');
    expect(q!.text).toBe('Life is like a pencil');
  });
});
