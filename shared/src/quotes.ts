// Athena quotes (design/screens/athena-quotes.md). A quote is a Quotation item or a highlight saved
// to Quotes; it has one identity and can belong to several themed collections. Favourites is a
// starred state, not a collection. Cockpit rotation follows selected collections, with a per-quote
// Always include / Exclude override (Exclude wins everywhere).

export type CockpitMode = 'follow' | 'always' | 'exclude';
export const COCKPIT_MODE_LABEL: Record<CockpitMode, string> = { follow: 'Follow collection selection', always: 'Always include', exclude: 'Exclude from Cockpit' };

export type Quote = {
  id: string; kind: 'item' | 'note'; itemId: string; text: string; author: string; sourceTitle: string; locator: string; url: string;
  sourceItemId: string | null; favourite: boolean; cockpit: CockpitMode; collections: string[]; createdAt: number;
};
export type QuoteCollection = { id: string; name: string; emoji: string; cockpit: boolean; position: number };

export const STARTER_COLLECTIONS: Array<{ name: string; emoji: string }> = [
  { name: 'Bittersweet', emoji: '🌗' }, { name: 'Calm', emoji: '🌊' }, { name: 'Dead Poets Society', emoji: '🎬' }, { name: 'Discipline', emoji: '🔥' },
  { name: 'Football', emoji: '⚽' }, { name: 'Genius', emoji: '💡' }, { name: 'Latin Phrases', emoji: '🏛️' }, { name: 'Life', emoji: '🌱' },
  { name: 'Mindset', emoji: '🧠' }, { name: 'Self-Belief', emoji: '🦁' }
];

/** Quotes Cockpit may show: Exclude wins, Always include always counts, otherwise any selected source qualifies. */
export function eligibleQuotes(quotes: Quote[], collections: QuoteCollection[], favouritesSelected: boolean): Quote[] {
  const selected = new Set(collections.filter((c) => c.cockpit).map((c) => c.id));
  return quotes.filter((q) => q.cockpit !== 'exclude' && (q.cockpit === 'always' || (favouritesSelected && q.favourite) || q.collections.some((c) => selected.has(c))));
}

export type DailyPick = { day: string; id: string | null; shown: string[] };
/**
 * One quote per learning day. Keeps today's choice across reloads while it stays eligible,
 * replaces it immediately if withdrawn, and cycles through every eligible quote before repeating.
 */
export function pickDaily(prev: DailyPick | null, eligibleIds: string[], day: string): DailyPick {
  const ids = [...new Set(eligibleIds)].sort();
  if (!ids.length) return { day, id: null, shown: prev?.shown ?? [] };
  if (prev && prev.day === day && prev.id && ids.includes(prev.id)) return prev;
  let shown = (prev?.shown ?? []).filter((x) => ids.includes(x));
  let next = ids.find((x) => !shown.includes(x));
  if (!next) { shown = []; next = ids.find((x) => x !== prev?.id) ?? ids[0]!; }
  return { day, id: next, shown: [...shown, next] };
}

export const normText = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const unknown = (a: string) => !normText(a) || /^(unknown|anon|anonymous)$/.test(normText(a));
/** Same excerpt and compatible attribution (an unknown author matches any). */
export function sameQuote(a: { text: string; author: string }, b: { text: string; author: string }): boolean {
  return normText(a.text) === normText(b.text) && (unknown(a.author) || unknown(b.author) || normText(a.author) === normText(b.author));
}
export const displayAuthor = (a: string) => (unknown(a) ? 'Unknown author' : a.trim());

export function searchQuotes(quotes: Quote[], query: string, itemTitle: (id: string) => string | undefined): Quote[] {
  const q = normText(query);
  if (!q) return quotes;
  return quotes.filter((x) => [x.text, x.author, x.sourceTitle, x.sourceItemId ? itemTitle(x.sourceItemId) ?? '' : ''].some((f) => normText(f).includes(q)));
}

/** An editable title for the Quotation item: the first line, shortened. */
export function suggestTitle(text: string): string {
  const line = text.trim().split('\n')[0]!.trim();
  return line.length > 60 ? `${line.slice(0, 57).trimEnd()}…` : line;
}

// ---------- Obsidian import ----------

const QUOTE_PAIRS: Array<[string, string]> = [['"', '"'], ['“', '”'], ['„', '“'], ['«', '»'], ['‘', '’']];
/**
 * The words of a quotation without Markdown quote markers (a nested "> " inside a callout) or
 * one pair of quotation marks around the whole text, which cards and Cockpit add themselves.
 * Marks inside the text are kept, and nothing is removed if the pair isn't clearly a wrapper.
 */
export function cleanQuoteText(s: string): string {
  let t = s.split('\n').map((l) => l.replace(/^\s*(?:>\s?)+/, '')).join('\n').trim();
  for (const [a, b] of QUOTE_PAIRS) {
    const inner = t.slice(a.length, t.length - b.length);
    if (t.length > a.length + b.length && t.startsWith(a) && t.endsWith(b) && !inner.includes(a) && !inner.includes(b)) { t = inner.trim(); break; }
  }
  return t;
}

export type ParsedQuote = { text: string; author: string; sourceTitle: string; url: string; locator: string; review: string | null; raw: string };

const CALLOUT = /^\[!(\w+)\][-+]?\s*(.*)$/;
const QUOTE_TYPES = new Set(['quote', 'cite', 'quotation']);

/**
 * Read one Obsidian quotes note: an author heading followed by quote callouts or blockquotes.
 * A trailing "— Source" line inside a quote becomes the source; a Markdown link keeps its URL.
 * Unrecognised callouts and quotes mixed with commentary stay in review.
 */
export function parseQuoteNote(md: string): ParsedQuote[] {
  const lines = md.replace(/\r\n/g, '\n').replace(/^---\n[\s\S]*?\n---\n?/, '').split('\n');
  const out: ParsedQuote[] = [];
  let author = '';
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    const h = /^#{1,6}\s+(.*)$/.exec(line) ?? /^\*\*([^*]+)\*\*\s*:?\s*$/.exec(line);
    if (h) { author = h[1]!.replace(/[*_]/g, '').trim(); i++; continue; }
    if (!/^\s*>/.test(line)) { i++; continue; }
    const block: string[] = [];
    while (i < lines.length && /^\s*>/.test(lines[i]!)) block.push(lines[i++]!.replace(/^\s*>\s?/, ''));
    const raw = block.map((l) => `> ${l}`).join('\n');
    const c = CALLOUT.exec(block[0] ?? '');
    let body = c ? block.slice(1) : block;
    let review: string | null = null;
    let a = author;
    if (c) {
      const type = c[1]!.toLowerCase();
      if (!QUOTE_TYPES.has(type)) review = `“${c[1]}” callout: choose whether it is a quotation`;
      else if (c[2]!.trim() && !author) a = c[2]!.trim();
    }
    let sourceTitle = '', url = '', locator = '';
    const last = body[body.length - 1]?.trim() ?? '';
    const attr = /^(?:—|--|-|~)\s*(.+)$/.exec(last);
    if (attr && body.length > 1) {
      body = body.slice(0, -1);
      const link = /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/.exec(attr[1]!);
      const wl = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/.exec(attr[1]!);
      let rest = attr[1]!;
      if (link) { sourceTitle = link[1]!; url = link[2]!; rest = rest.replace(link[0], '').trim(); }
      else if (wl) { sourceTitle = wl[2] ?? wl[1]!; rest = rest.replace(wl[0], '').trim(); }
      const loc = /(?:,\s*|\s+)((?:p\.?|page|ch\.?|chapter)\s*\S+|\d{1,2}:\d{2}(?::\d{2})?)\s*$/i.exec(rest);
      if (loc) { locator = loc[1]!; rest = rest.slice(0, loc.index).trim(); }
      rest = rest.replace(/[,·]\s*$/, '').trim();
      if (!sourceTitle && rest) {
        // "— Marcus Aurelius, Meditations": the first part names the speaker if no heading did.
        const [who, ...src] = rest.split(/,\s*/);
        if (!a) { a = who!; sourceTitle = src.join(', '); } else sourceTitle = rest;
      } else if (rest && !a) a = rest.replace(/,$/, '');
    }
    const text = cleanQuoteText(body.join('\n'));
    if (!text) continue;
    if (!review && body.some((l) => /^(my (thoughts|note)|note:|comment:)/i.test(l.trim()))) review = 'Quote mixed with commentary: select the excerpt';
    out.push({ text, author: a, sourceTitle, url, locator, review, raw });
  }
  return out;
}

export type QuoteSource = { path: string; text: string };
export type NoteMapping = { kind: 'collection'; collectionId: string | null; name: string } | { kind: 'favourites' } | { kind: 'index' } | { kind: 'skip' };
export type Candidate = ParsedQuote & { key: string; paths: string[]; collections: string[]; favourite: boolean; existingId: string | null };
export type QuoteImportPlan = { notes: Array<{ path: string; title: string; mapping: NoteMapping; found: number; review: number }>; candidates: Candidate[]; skipped: string[] };

const stem = (p: string) => p.split('/').pop()!.replace(/\.md$/i, '');
const bareName = (s: string) => normText(s.replace(/\p{Extended_Pictographic}|️/gu, ''));

export function suggestMapping(path: string, collections: QuoteCollection[], text: string): NoteMapping {
  const t = bareName(stem(path));
  if (t === 'favourites' || t === 'favorites') return { kind: 'favourites' };
  if (/^quotes? index$|^index$/.test(t)) return parseQuoteNote(text).length ? { kind: 'index' } : { kind: 'skip' };
  const c = collections.find((x) => bareName(x.name) === t);
  return { kind: 'collection', collectionId: c?.id ?? null, name: c?.name ?? stem(path).replace(/\p{Extended_Pictographic}|️/gu, '').trim() };
}

/**
 * Merge parsed quotes across notes: the same excerpt and attribution in Discipline.md and
 * Favourites.md is one candidate with Discipline membership and the Favourite star. Existing quotes
 * are matched so a re-import proposes no duplicate records. `collectionKey` names a mapping's target.
 */
export function planQuoteImport(files: QuoteSource[], mappings: Record<string, NoteMapping>, existing: Quote[]): QuoteImportPlan {
  const notes: QuoteImportPlan['notes'] = [];
  const candidates: Candidate[] = [];
  const skipped: string[] = [];
  for (const f of files) {
    if (!/\.md$/i.test(f.path) || /(^|\/)\.obsidian\//.test(f.path)) { skipped.push(f.path); continue; }
    const m = mappings[f.path]!;
    const parsed = m.kind === 'skip' ? [] : parseQuoteNote(f.text);
    notes.push({ path: f.path, title: stem(f.path), mapping: m, found: parsed.length, review: parsed.filter((p) => p.review).length });
    if (m.kind === 'skip' || m.kind === 'index') continue;
    for (const p of parsed) {
      const target = m.kind === 'collection' ? collectionKey(m) : null;
      const same = candidates.find((c) => sameQuote(c, p) && normText(c.sourceTitle) === normText(p.sourceTitle));
      if (same) {
        if (!same.paths.includes(f.path)) same.paths.push(f.path);
        if (target && !same.collections.includes(target)) same.collections.push(target);
        if (m.kind === 'favourites') same.favourite = true;
        if (!same.author && p.author) same.author = p.author;
        continue;
      }
      const ex = existing.find((q) => sameQuote(q, p) && (!p.sourceTitle || !q.sourceTitle || normText(q.sourceTitle) === normText(p.sourceTitle)));
      candidates.push({ ...p, key: `${normText(p.author)}|${normText(p.text)}`, paths: [f.path], collections: target ? [target] : [], favourite: m.kind === 'favourites', existingId: ex?.id ?? null });
    }
  }
  return { notes, candidates, skipped };
}
/** A mapping's destination: an existing collection id, or "new:<name>" for one to create. */
export const collectionKey = (m: Extract<NoteMapping, { kind: 'collection' }>) => m.collectionId ?? `new:${m.name.trim()}`;

/** What applying the plan changes, for the summary: new records, memberships and stars on existing ones. */
/**
 * Quotes an import would add to Cockpit's rotation: eligibility before and after the batch,
 * counting new memberships of already saved quotes and the Favourites selection. Returns the
 * existing quote id, or the candidate key for a new quote.
 */
export function importCockpitGain(plan: QuoteImportPlan, existing: Quote[], collections: QuoteCollection[], favouritesSelected: boolean, include: (c: Candidate) => boolean): Candidate[] {
  const before = new Set(eligibleQuotes(existing, collections, favouritesSelected).map((q) => q.id));
  return plan.candidates.filter(include).filter((c) => {
    const ex = c.existingId ? existing.find((q) => q.id === c.existingId) : null;
    if (ex && before.has(ex.id)) return false;
    const after: Quote = ex
      ? { ...ex, collections: [...new Set([...ex.collections, ...c.collections])], favourite: ex.favourite || c.favourite }
      : { id: c.key, kind: 'item', itemId: c.key, text: c.text, author: c.author, sourceTitle: c.sourceTitle, locator: c.locator, url: c.url, sourceItemId: null, favourite: c.favourite, cockpit: 'follow', collections: c.collections, createdAt: 0 };
    return eligibleQuotes([after], collections, favouritesSelected).length > 0;
  });
}

export function importEffect(plan: QuoteImportPlan, existing: Quote[], include: (c: Candidate) => boolean) {
  let created = 0, memberships = 0, favourites = 0, unchanged = 0;
  for (const c of plan.candidates.filter(include)) {
    const ex = c.existingId ? existing.find((q) => q.id === c.existingId) : null;
    const addM = c.collections.filter((k) => !ex?.collections.includes(k)).length;
    const addF = c.favourite && !ex?.favourite ? 1 : 0;
    if (!ex) created++;
    else if (!addM && !addF) unchanged++;
    memberships += addM; favourites += addF;
  }
  return { created, memberships, favourites, unchanged };
}
