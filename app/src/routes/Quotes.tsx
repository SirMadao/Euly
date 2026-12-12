import { ChevronDown, Folders, Monitor, Star, Trash2 } from 'lucide-react';
import './quote-cards.css';
// Athena · Quotes (design/screens/athena-quotes.md): themed collections with emoji, a Quotes Index,
// Favourites, quote cards, quick add, search, Cockpit selection and an Obsidian quotes import.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  COCKPIT_MODE_LABEL, TYPE_LABEL, displayAuthor, eligibleQuotes, importCockpitGain, importEffect, newId, planQuoteImport, sameQuote, searchQuotes, suggestMapping, suggestTitle,
  type Candidate, type CockpitMode, type NoteMapping, type Quote, type QuoteCollection, type QuoteSource
} from '@euly/shared';
import {
  deleteItem, setNoteFlags,
  addQuote, addQuoteCollection, addQuoteMemberships, applyQuoteImport, deleteQuoteCollection, getMeta, listAllQuotes, listQuoteCollections, seedQuoteCollections,
  setFavourite, setMembership, setMeta, setQuoteCockpit, updateQuoteCollection, type Item
} from '../db/repo';
import { useLive } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { Sheet } from './Studio';

type Scope = { kind: 'index' } | { kind: 'all' } | { kind: 'favourites' } | { kind: 'collection'; id: string };
type Mode = 'browse' | 'add' | 'cockpit' | 'import' | 'manage';
export const FAVOURITES_COCKPIT = 'quotes.cockpit.favourites';

export function QuotesView({ items, onOpenItem }: { items: Item[]; onOpenItem: (id: string) => void }) {
  const cols = useLive(async () => { await seedQuoteCollections(); return listQuoteCollections(); });
  const quotes = useLive(listAllQuotes, [items]);
  const [scope, setScope] = useState<Scope>({ kind: 'index' });
  const [mode, setMode] = useState<Mode>('browse');
  const [query, setQuery] = useState('');
  const [allScope, setAllScope] = useState(false);
  const [sheet, setSheet] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [scope, mode]);

  if (!cols.data) return <p className="text-text-muted">Loading collections…</p>;
  const collections = cols.data;
  const all = quotes.data;
  const current = scope.kind === 'collection' ? collections.find((c) => c.id === scope.id) ?? null : null;
  const open = (s: Scope) => { setScope(s); setMode('browse'); setQuery(''); setAllScope(false); setSheet(false); };
  const label = (c: QuoteCollection) => <><span aria-hidden>{c.emoji} </span>{c.name}</>;
  const count = (id: string) => all?.filter((q) => q.collections.includes(id)).length;

  const nav = (
    <nav aria-label="Quote collections" className="flex flex-col gap-[var(--space-xs)]">
      {([['index', 'Quotes Index', '💬'], ['all', 'All quotes', '📚'], ['favourites', 'Favourites', '⭐']] as const).map(([k, t, e]) => {
        const cur = mode === 'browse' && scope.kind === k;
        return <button key={k} type="button" aria-current={cur ? 'page' : undefined} onClick={() => open({ kind: k })} className={navClass(cur)}><span aria-hidden>{e} </span>{t}</button>;
      })}
      {collections.map((c) => {
        const cur = mode === 'browse' && scope.kind === 'collection' && scope.id === c.id;
        return <button key={c.id} type="button" aria-current={cur ? 'page' : undefined} onClick={() => open({ kind: 'collection', id: c.id })} className={navClass(cur)}>{label(c)}</button>;
      })}
      <Button className="mt-[var(--space-sm)]" onClick={() => { setMode('manage'); setSheet(false); }}>Manage collections</Button>
    </nav>
  );

  let pane;
  if (!all) pane = <p role="status" className="text-text-muted">Reading quotes…</p>;
  else if (mode === 'add') pane = <QuickAddQuote items={items} quotes={all} collections={collections} preset={current?.id ?? null} favourite={scope.kind === 'favourites'} onDone={() => setMode('browse')} />;
  else if (mode === 'cockpit') pane = <CockpitSelection quotes={all} collections={collections} onDone={() => setMode('browse')} />;
  else if (mode === 'import') pane = <QuotesImport quotes={all} collections={collections} onDone={() => setMode('browse')} />;
  else if (mode === 'manage') pane = <ManageCollections quotes={all} collections={collections} onDone={() => setMode('browse')} />;
  else {
    const inScope = scope.kind === 'collection' ? all.filter((q) => q.collections.includes(scope.id)) : scope.kind === 'favourites' ? all.filter((q) => q.favourite) : all;
    const searching = query.trim().length > 0;
    const base = searching && (allScope || scope.kind === 'index' || scope.kind === 'all') ? all : inScope;
    const shown = searching ? searchQuotes(base, query, (id) => items.find((i) => i.id === id)?.title) : inScope;
    const where = searching && base === all ? 'all quotes' : current ? current.name : scope.kind === 'favourites' ? 'Favourites' : 'all quotes';
    pane = (
      <div className="flex flex-col gap-[var(--space-lg)]">
        <h3 ref={heading} tabIndex={-1} className="m-0 text-[length:var(--size-section)]">
          {current ? label(current) : scope.kind === 'favourites' ? <><span aria-hidden>⭐ </span>Favourites</> : scope.kind === 'all' ? 'All quotes' : <><span aria-hidden>💬 </span>Quotes Index</>}
          {scope.kind !== 'index' && <span className="text-text-muted text-[length:var(--size-body)] font-normal"> · {inScope.length} quote{inScope.length === 1 ? '' : 's'}</span>}
        </h3>
        <div className="flex flex-wrap gap-[var(--space-sm)] items-end">
          <Field label={`Find a quote${current ? ` in ${current.name}` : ''}: text, author or source`}>
            <input className={inputClass} value={query} onChange={(e) => setQuery(e.target.value)} />
          </Field>
          {searching && current && !allScope && <Button onClick={() => setAllScope(true)}>Search all quotes</Button>}
          {searching && <Button onClick={() => setQuery('')}>Clear search</Button>}
        </div>
        {searching && <p role="status" className="m-0">{shown.length} result{shown.length === 1 ? '' : 's'} in {where} for “{query.trim()}”</p>}
        {scope.kind === 'index' && !searching ? (
          <>
            {all.length === 0 && (
              <Alert tone="warning">No quotes yet. <Button onClick={() => setMode('add')}>Quick add</Button> <Button onClick={() => setMode('import')}>Import Markdown</Button></Alert>
            )}
            {all.length > 0 && (
              <Panel title="Recently saved" actions={<Button onClick={() => open({ kind: 'all' })}>View all · {all.length}</Button>}>
                <Cards quotes={all.slice(0, 3)} collections={collections} items={items} onOpenItem={onOpenItem} onCollection={(id) => open({ kind: 'collection', id })} />
              </Panel>
            )}
            <Panel title="Browse collections">
              <ul className="m-0 p-0 list-none grid gap-[var(--space-xs)] sm:grid-cols-2">
                <li><button type="button" className="btn-inline" onClick={() => open({ kind: 'favourites' })}><span aria-hidden>⭐ </span>Favourites · {all.filter((q) => q.favourite).length}</button></li>
                {collections.map((c) => <li key={c.id}><button type="button" className="btn-inline" onClick={() => open({ kind: 'collection', id: c.id })}>{label(c)} · {count(c.id)} quote{count(c.id) === 1 ? '' : 's'}</button></li>)}
              </ul>
            </Panel>
          </>
        ) : shown.length === 0 ? (
          <p className="m-0 text-text-muted">
            {searching ? 'No quotes match.' : scope.kind === 'favourites' ? 'No favourites yet. Choose the star on any quote to add it here.' : current ? <Button onClick={() => setMode('add')}>Add a quote to {current.name}</Button> : 'No quotes yet.'}
          </p>
        ) : <Cards quotes={shown} collections={collections} items={items} onOpenItem={onOpenItem} onCollection={(id) => open({ kind: 'collection', id })} />}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button className="xl:hidden" onClick={() => setSheet(true)}>Collections</Button>
        <Button variant="primary" onClick={() => setMode('add')}>Quick add</Button>
        <Button onClick={() => setMode('cockpit')}>Cockpit selection</Button>
        <Button onClick={() => setMode('import')}>Import Markdown</Button>
      </div>
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-[minmax(12rem,15rem)_minmax(0,1fr)]">
        <aside className="hidden xl:block">{nav}</aside>
        <div className="min-w-0">{pane}</div>
      </div>
      <Sheet open={sheet} title="Collections" onClose={() => setSheet(false)}>{nav}</Sheet>
    </div>
  );
}

const navClass = (cur: boolean) => `flex items-center gap-[var(--space-xs)] text-left min-h-[var(--layout-target)] px-[var(--space-sm)] rounded-control border-0 cursor-pointer ${cur ? 'bg-surface-raised text-text border-l-2 border-accent' : 'bg-transparent text-text-muted hover:text-text'}`;

// ---------- cards ----------

function Cards({ quotes, collections, items, onOpenItem, onCollection }: { quotes: Quote[]; collections: QuoteCollection[]; items: Item[]; onOpenItem: (id: string) => void; onCollection: (id: string) => void }) {
  return <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-lg)]">{quotes.map((q) => <li key={q.id}><QuoteCard q={q} collections={collections} items={items} onOpenItem={onOpenItem} onCollection={onCollection} /></li>)}</ul>;
}

function QuoteCard({ q, collections, items, onOpenItem, onCollection }: { q: Quote; collections: QuoteCollection[]; items: Item[]; onOpenItem: (id: string) => void; onCollection: (id: string) => void }) {
  const [managing, setManaging] = useState(false);
  const [removing, setRemoving] = useState(false);
  const who = displayAuthor(q.author);
  const linked = q.sourceItemId ? items.find((i) => i.id === q.sourceItemId) : null;
  const mine = collections.filter((c) => q.collections.includes(c.id));
  return (
    <article className="quote-card">
      <h4 className="m-0 font-[number:var(--weight-semibold)]">{who}</h4>
      <blockquote className="m-0 whitespace-pre-wrap">{q.text}</blockquote>
      <p className="m-0 text-text-muted text-[length:var(--size-caption)] flex flex-wrap gap-x-[var(--space-sm)] items-center">
        {q.sourceTitle && <span>{q.sourceTitle}{q.locator ? ` · ${q.locator}` : ''}</span>}
        {!q.sourceTitle && q.locator && <span>{q.locator}</span>}
        {q.sourceItemId && !linked && <span>Source unavailable</span>}
        {q.url && /^https?:\/\//.test(q.url) && <a href={q.url} target="_blank" rel="noreferrer" className="inline-flex items-center min-h-[var(--layout-target)]">Source link</a>}
        {(q.kind === 'note' || linked) && <button type="button" className="btn-inline" onClick={() => onOpenItem(q.kind === 'note' ? q.itemId : linked!.id)}>Open source item</button>}
      </p>
      {mine.length > 0 && (
        <p className="m-0 flex flex-wrap gap-x-[var(--space-sm)] items-center text-[length:var(--size-caption)]"><span className="text-text-muted">In</span>
          {mine.map((c) => <button key={c.id} type="button" className="btn-inline" onClick={() => onCollection(c.id)}><span aria-hidden>{c.emoji} </span>{c.name}</button>)}
        </p>
      )}
      <div className="quote-tools">
        <Button title="Favourite" aria-pressed={q.favourite} aria-label={`${q.favourite ? 'Remove from' : 'Add to'} Favourites, quote by ${who}`} onClick={() => setFavourite(q.id, !q.favourite)}>
          <Star aria-hidden className="icon" />
        </Button>
        <Button title="Collections" aria-label="Collections" aria-expanded={managing} onClick={() => setManaging((v) => !v)}><Folders aria-hidden className="icon" /></Button>
        <label className="quote-mode" title={`Cockpit: ${COCKPIT_MODE_LABEL[q.cockpit]}`}>
          <Monitor aria-hidden className="icon" /><ChevronDown aria-hidden className="icon-sm" />
          <select aria-label={`Cockpit, quote by ${who}`} className={inputClass} value={q.cockpit} onChange={(e) => setQuoteCockpit(q.id, e.target.value as CockpitMode)}>
            {(Object.keys(COCKPIT_MODE_LABEL) as CockpitMode[]).map((m) => <option key={m} value={m}>{COCKPIT_MODE_LABEL[m]}</option>)}
          </select>
        </label>
        <Button title={q.kind === 'note' ? 'Remove from Quotes' : 'Delete'} aria-label={`${q.kind === 'note' ? 'Remove from Quotes' : 'Delete'}, quote by ${who}`} onClick={() => setRemoving(true)}><Trash2 aria-hidden className="icon" /></Button>
      </div>
      {removing && (
        <div role="alertdialog" aria-label={`Delete quote by ${who}`} className="rounded-control border border-border p-[var(--space-sm)] flex flex-col gap-[var(--space-sm)]">
          <p className="m-0">{q.kind === 'note' ? 'Remove this highlight from Quotes? It stays as a highlight on its Athena item.' : 'Delete this quote? It leaves every collection and Cockpit.'}</p>
          <span className="flex flex-wrap gap-[var(--space-sm)]">
            <Button variant="primary" onClick={async () => { if (q.kind === 'note') await setNoteFlags(q.id, { inQuotes: false }); else await deleteItem(q.id); }}>{q.kind === 'note' ? 'Remove from Quotes' : 'Delete quote'}</Button>
            <Button onClick={() => setRemoving(false)}>Cancel</Button>
          </span>
        </div>
      )}
      {managing && (
        <div role="group" aria-label={`Collections for quote by ${who}`} className="flex flex-wrap gap-[var(--space-sm)]">
          {[...mine, ...collections.filter((c) => !q.collections.includes(c.id))].map((c) => {
            const on = q.collections.includes(c.id);
            return <Button key={c.id} aria-pressed={on} variant={on ? 'primary' : 'secondary'} onClick={() => setMembership(c.id, q.id, !on)}><span aria-hidden>{c.emoji} </span>{c.name}</Button>;
          })}
        </div>
      )}
    </article>
  );
}

// ---------- quick add ----------

function QuickAddQuote({ items, quotes, collections, preset, favourite, onDone }: { items: Item[]; quotes: Quote[]; collections: QuoteCollection[]; preset: string | null; favourite: boolean; onDone: () => void }) {
  const [id] = useState(newId);
  const [text, setText] = useState('');
  const [author, setAuthor] = useState('');
  const [sourceTitle, setSourceTitle] = useState('');
  const [url, setUrl] = useState('');
  const [locator, setLocator] = useState('');
  const [title, setTitle] = useState<string | null>(null);
  const [fav, setFav] = useState(favourite);
  const [chosen, setChosen] = useState<string[]>(preset ? [preset] : []);
  const [sourceQ, setSourceQ] = useState('');
  const [sourceItem, setSourceItem] = useState<Item | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [similar, setSimilar] = useState<Quote | null>(null);
  const hits = sourceQ.trim() ? items.filter((i) => i.type !== 'quotation' && `${i.title} ${i.author}`.toLowerCase().includes(sourceQ.trim().toLowerCase())).slice(0, 6) : [];

  async function save(separately = false) {
    if (!text.trim()) { setErr('Enter the quotation.'); return; }
    if (url.trim() && !/^https?:\/\//.test(url.trim())) { setErr('Enter a full source link starting with https://, or leave it empty.'); return; }
    if (!separately) { const s = quotes.find((q) => sameQuote(q, { text, author })); if (s) { setSimilar(s); return; } }
    try {
      await addQuote(id, { title: (title ?? suggestTitle(text)).trim() || suggestTitle(text), text, author, sourceTitle: sourceTitle || sourceItem?.title || '', url, locator, sourceItemId: sourceItem?.id ?? null, collections: chosen, favourite: fav });
      onDone();
    } catch (e) { setErr(`Not saved: ${(e as Error).message}. Your quote is still here.`); }
  }
  const toggle = (c: string) => setChosen((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));

  return (
    <Panel title="Quick add quote">
      <form className="flex flex-col gap-[var(--space-md)]" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="Quotation" error={err}><textarea autoFocus rows={4} className={`${inputClass} py-[var(--space-sm)]`} value={text} onChange={(e) => { setText(e.target.value); setSimilar(null); }} /></Field>
        <div className="grid gap-[var(--space-md)] sm:grid-cols-2">
          <Field label="Author (who said it)"><input className={inputClass} value={author} onChange={(e) => { setAuthor(e.target.value); setSimilar(null); }} placeholder="Unknown author" /></Field>
          <Field label="Source (book, film, talk)"><input className={inputClass} value={sourceTitle} onChange={(e) => setSourceTitle(e.target.value)} /></Field>
          <Field label="Source link (optional)"><input className={inputClass} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://…" /></Field>
          <Field label="Page, chapter or time (optional)"><input className={inputClass} value={locator} onChange={(e) => setLocator(e.target.value)} /></Field>
        </div>
        {sourceItem ? (
          <p className="m-0">Linked to Athena item “{sourceItem.title}” · <button type="button" className="btn-inline" onClick={() => setSourceItem(null)}>Remove link</button></p>
        ) : (
          <div className="flex flex-col gap-[var(--space-xs)]">
            <Field label="Link a saved Athena item (optional)"><input className={inputClass} value={sourceQ} onChange={(e) => setSourceQ(e.target.value)} placeholder="Search by title or author" /></Field>
            {hits.map((i) => <button key={i.id} type="button" className="btn-inline text-left" onClick={() => { setSourceItem(i); setSourceQ(''); }}>Use “{i.title}” · {TYPE_LABEL[i.type]}{i.author ? ` · ${i.author}` : ''}</button>)}
          </div>
        )}
        <Field label="Title in your library"><input className={inputClass} value={title ?? suggestTitle(text)} onChange={(e) => setTitle(e.target.value)} /></Field>
        <fieldset className="border-0 p-0 m-0 flex flex-col gap-[var(--space-xs)]">
          <legend className="font-[number:var(--weight-medium)]">Collections</legend>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button aria-pressed={fav} variant={fav ? 'primary' : 'secondary'} onClick={() => setFav((v) => !v)}><span aria-hidden>⭐ </span>Favourite</Button>
            {collections.map((c) => <Button key={c.id} aria-pressed={chosen.includes(c.id)} variant={chosen.includes(c.id) ? 'primary' : 'secondary'} onClick={() => toggle(c.id)}><span aria-hidden>{c.emoji} </span>{c.name}</Button>)}
          </div>
        </fieldset>
        {similar && (
          <Alert tone="warning">
            This looks like a quote you already saved: “{similar.text.slice(0, 80)}” by {displayAuthor(similar.author)}.
            <span className="flex flex-wrap gap-[var(--space-sm)] mt-[var(--space-sm)]">
              <Button onClick={async () => { await addQuoteMemberships(similar.id, chosen, fav); onDone(); }}>Use existing and add collections</Button>
              <Button onClick={() => save(true)}>Save separately</Button>
            </span>
          </Alert>
        )}
        <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save to Quotes</Button><Button onClick={onDone}>Cancel</Button></div>
      </form>
    </Panel>
  );
}

// ---------- Cockpit selection ----------

function CockpitSelection({ quotes, collections, onDone }: { quotes: Quote[]; collections: QuoteCollection[]; onDone: () => void }) {
  const favSaved = useLive(() => getMeta(FAVOURITES_COCKPIT));
  const [draft, setDraft] = useState<Record<string, boolean> | null>(null);
  const [fav, setFav] = useState<boolean | null>(null);
  const sel = draft ?? Object.fromEntries(collections.map((c) => [c.id, c.cockpit]));
  const favOn = fav ?? favSaved.data === '1';
  const preview = eligibleQuotes(quotes, collections.map((c) => ({ ...c, cockpit: !!sel[c.id] })), favOn);
  async function save() {
    for (const c of collections) if (!!sel[c.id] !== c.cockpit) await updateQuoteCollection(c.id, { cockpit: !!sel[c.id] });
    await setMeta(FAVOURITES_COCKPIT, favOn ? '1' : '0');
    onDone();
  }
  const row = (key: string, name: ReactNode, on: boolean, flip: () => void, n: number) => (
    <li key={key}><Button aria-pressed={on} variant={on ? 'primary' : 'secondary'} onClick={flip}>{name} · {n}</Button></li>
  );
  return (
    <Panel title="Cockpit selection" description="Cockpit shows one quote per learning day from the collections you select. Quotes set to Always include are added; Exclude from Cockpit always wins.">
      <ul className="m-0 p-0 list-none flex flex-wrap gap-[var(--space-sm)]">
        {row('fav', <><span aria-hidden>⭐ </span>Favourites</>, favOn, () => setFav(!favOn), quotes.filter((q) => q.favourite).length)}
        {collections.map((c) => row(c.id, <><span aria-hidden>{c.emoji} </span>{c.name}</>, !!sel[c.id], () => setDraft({ ...sel, [c.id]: !sel[c.id] }), quotes.filter((q) => q.collections.includes(c.id)).length))}
      </ul>
      <p role="status" className="m-0">{preview.length} distinct quote{preview.length === 1 ? '' : 's'} will rotate. Quotes you add to a selected collection later will rotate too.</p>
      <div className="flex gap-[var(--space-sm)]"><Button variant="primary" onClick={save}>Save selection</Button><Button onClick={onDone}>Cancel</Button></div>
    </Panel>
  );
}

// ---------- manage collections ----------

function ManageCollections({ quotes, collections, onDone }: { quotes: Quote[]; collections: QuoteCollection[]; onDone: () => void }) {
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('');
  const [removing, setRemoving] = useState<QuoteCollection | null>(null);
  return (
    <Panel title="Manage collections" actions={<Button onClick={onDone}>Done</Button>}>
      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
        {collections.map((c) => (
          <li key={c.id} className="flex flex-wrap gap-[var(--space-sm)] items-end">
            <Field label="Emoji"><input className={`${inputClass} w-20`} defaultValue={c.emoji} onBlur={(e) => e.target.value !== c.emoji && updateQuoteCollection(c.id, { emoji: e.target.value })} /></Field>
            <Field label="Name"><input className={inputClass} defaultValue={c.name} onBlur={(e) => e.target.value.trim() && e.target.value !== c.name && updateQuoteCollection(c.id, { name: e.target.value })} /></Field>
            <Button onClick={() => setRemoving(c)}>Remove {c.name}</Button>
          </li>
        ))}
      </ul>
      {removing && (() => {
        const members = quotes.filter((q) => q.collections.includes(removing.id));
        const losing = removing.cockpit ? members.filter((q) => !eligibleQuotes([q], collections.filter((c) => c.id !== removing.id), false).length && q.cockpit === 'follow').length : 0;
        return (
          <Alert tone="warning">
            Remove {removing.name}? {members.length} membership{members.length === 1 ? '' : 's'} will be removed{removing.cockpit ? ` and ${losing} quote${losing === 1 ? '' : 's'} will leave Cockpit rotation (unless Favourites qualifies them)` : ''}. Every quote stays in All quotes.
            <span className="flex gap-[var(--space-sm)] mt-[var(--space-sm)]"><Button onClick={async () => { await deleteQuoteCollection(removing.id); setRemoving(null); }}>Remove collection</Button><Button onClick={() => setRemoving(null)}>Cancel</Button></span>
          </Alert>
        );
      })()}
      <form className="flex flex-wrap gap-[var(--space-sm)] items-end" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; await addQuoteCollection(name, emoji); setName(''); setEmoji(''); }}>
        <Field label="New collection emoji"><input className={`${inputClass} w-20`} value={emoji} onChange={(e) => setEmoji(e.target.value)} /></Field>
        <Field label="New collection name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Button type="submit">Add collection</Button>
      </form>
    </Panel>
  );
}

// ---------- import ----------

type MapChoice = { kind: 'existing'; id: string } | { kind: 'new'; name: string } | { kind: 'favourites' } | { kind: 'index' } | { kind: 'skip' };
const toChoice = (m: NoteMapping): MapChoice => (m.kind === 'collection' ? (m.collectionId ? { kind: 'existing', id: m.collectionId } : { kind: 'new', name: m.name }) : m);
const toMapping = (c: MapChoice): NoteMapping => (c.kind === 'existing' ? { kind: 'collection', collectionId: c.id, name: '' } : c.kind === 'new' ? { kind: 'collection', collectionId: null, name: c.name } : c);

function QuotesImport({ quotes, collections, onDone }: { quotes: Quote[]; collections: QuoteCollection[]; onDone: () => void }) {
  const [files, setFiles] = useState<QuoteSource[] | null>(null);
  const [choices, setChoices] = useState<Record<string, MapChoice>>({});
  const [include, setInclude] = useState<Record<string, boolean>>({});
  const [authors, setAuthors] = useState<Record<string, string>>({});
  const [exclude, setExclude] = useState(false);
  const favOn = useLive(() => getMeta(FAVOURITES_COCKPIT));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  const mappings = useMemo(() => Object.fromEntries(Object.entries(choices).map(([p, c]) => [p, toMapping(c)])), [choices]);
  const plan = useMemo(() => (files ? planQuoteImport(files, mappings, quotes) : null), [files, mappings, quotes]);
  const taken = (c: Candidate) => include[c.key] ?? !c.review;

  async function choose(list: FileList | null) {
    if (!list?.length) return;
    const out: QuoteSource[] = [];
    const unreadable: string[] = [];
    for (const f of Array.from(list)) {
      const rel = (f.webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name;
      if (!/\.md$/i.test(f.name) || f.size >= 2_000_000) continue;
      try { out.push({ path: rel, text: await f.text() }); } catch { unreadable.push(rel); }
    }
    setChoices(Object.fromEntries(out.map((f) => [f.path, toChoice(suggestMapping(f.path, collections, f.text))])));
    setFiles(out);
    setErr(unreadable.length ? `Couldn't read ${unreadable.join(', ')}. Those notes are left out; choose the folder again to retry.` : null);
  }

  if (done) return <Panel title="Import complete"><p role="status" className="m-0">{done}</p><Button className="self-start" onClick={onDone}>Back to quotes</Button></Panel>;
  if (!files || !plan) {
    return (
      <Panel title="Import quotes from Obsidian" description="Choose your quotes folder. Notes are read on this PC only and never changed. Each note can become a collection; Favourites.md sets the star; Quotes Index is treated as navigation.">
        <label className="btn-link self-start cursor-pointer">Choose folder<input type="file" multiple className="sr-only" {...{ webkitdirectory: '' }} onChange={(e) => void choose(e.target.files)} /></label>
        <Button className="self-start" onClick={onDone}>Cancel</Button>
      </Panel>
    );
  }
  const picked = plan.candidates.filter(taken);
  const effect = importEffect(plan, quotes, taken);
  const newCols = [...new Set(Object.values(choices).filter((c): c is { kind: 'new'; name: string } => c.kind === 'new' && !!c.name.trim()).map((c) => c.name.trim()))];
  const gain = importCockpitGain(plan, quotes, collections, favOn.data === '1', taken);
  const gained = new Set(gain.map((c) => c.key));
  const intoCockpit = gain.length;

  async function commit() {
    setBusy(true); setErr(null);
    try {
      await applyQuoteImport(
        newCols.map((n) => ({ key: `new:${n}`, name: n, emoji: '' })),
        picked.map((c) => ({ existingId: c.existingId, keepOutOfCockpit: exclude && gained.has(c.key), q: { title: suggestTitle(c.text), text: c.text, author: authors[c.key] ?? c.author, sourceTitle: c.sourceTitle, url: c.url, locator: c.locator, sourceItemId: null, collections: c.collections, favourite: c.favourite, cockpit: 'follow' } }))
      );
      setDone(`Imported ${effect.created} new quote${effect.created === 1 ? '' : 's'}, ${effect.memberships} collection membership${effect.memberships === 1 ? '' : 's'} and ${effect.favourites} favourite${effect.favourites === 1 ? '' : 's'}. ${effect.unchanged} already saved quote${effect.unchanged === 1 ? ' was' : 's were'} unchanged.`);
    } catch (e) { setErr(`Nothing was saved: ${(e as Error).message}. Your review is kept; try again.`); }
    finally { setBusy(false); }
  }

  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      <Panel title="Map notes to collections">
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
          {plan.notes.map((n) => {
            const c = choices[n.path]!;
            const v = c.kind === 'existing' ? `c:${c.id}` : c.kind;
            return (
              <li key={n.path} className="flex flex-wrap gap-[var(--space-sm)] items-end">
                <Field label={`${n.path} · ${n.found} quote${n.found === 1 ? '' : 's'}${n.review ? `, ${n.review} to review` : ''}`}>
                  <select className={inputClass} value={v} onChange={(e) => {
                    const x = e.target.value;
                    setChoices((all) => ({ ...all, [n.path]: x.startsWith('c:') ? { kind: 'existing', id: x.slice(2) } : x === 'new' ? { kind: 'new', name: n.title.replace(/\p{Extended_Pictographic}|️/gu, '').trim() } : { kind: x as 'favourites' | 'index' | 'skip' } }));
                  }}>
                    {collections.map((col) => <option key={col.id} value={`c:${col.id}`}>{col.emoji} {col.name}</option>)}
                    <option value="new">New collection…</option>
                    <option value="favourites">Mark as Favourites</option>
                    <option value="index">Navigation only (review its quotes)</option>
                    <option value="skip">Skip</option>
                  </select>
                </Field>
                {c.kind === 'new' && <Field label="New collection name"><input className={inputClass} value={c.name} onChange={(e) => setChoices((all) => ({ ...all, [n.path]: { kind: 'new', name: e.target.value } }))} /></Field>}
              </li>
            );
          })}
        </ul>
        {err && <Alert tone="warning">{err}</Alert>}
        {plan.skipped.length > 0 && <p className="m-0 text-text-muted">Skipped {plan.skipped.length} file{plan.skipped.length === 1 ? '' : 's'} that aren't Markdown notes.</p>}
      </Panel>
      <Panel title={`Quotes found · ${plan.candidates.length}`}>
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
          {plan.candidates.map((c) => (
            <li key={c.key} className="grid gap-[var(--space-sm)] md:grid-cols-2 border-b border-border pb-[var(--space-md)]">
              <div className="flex flex-col gap-[var(--space-xs)]">
                <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="checkbox" checked={taken(c)} onChange={(e) => setInclude((x) => ({ ...x, [c.key]: e.target.checked }))} />Import this quote</label>
                {c.review && <span style={{ color: 'var(--warning)' }}>Review: {c.review}</span>}
                <Field label="Author"><input className={inputClass} value={authors[c.key] ?? c.author} onChange={(e) => setAuthors((x) => ({ ...x, [c.key]: e.target.value }))} placeholder="Unknown author" /></Field>
                <blockquote className="m-0 rounded-control bg-surface-raised p-[var(--space-sm)] whitespace-pre-wrap">{c.text}</blockquote>
                <span className="text-text-muted text-[length:var(--size-caption)]">
                  {c.existingId ? 'Already saved: adds collections only' : 'New'}{c.favourite ? ' · Favourite' : ''}{c.sourceTitle ? ` · ${c.sourceTitle}` : ''}{c.locator ? ` · ${c.locator}` : ''} · from {c.paths.join(', ')}
                </span>
              </div>
              <pre className="m-0 whitespace-pre-wrap text-text-muted text-[length:var(--size-caption)]" aria-label="Source text">{c.raw}</pre>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel title="Review">
        <p className="m-0">{effect.created} new quote{effect.created === 1 ? '' : 's'}, {effect.memberships} membership{effect.memberships === 1 ? '' : 's'}, {effect.favourites} favourite{effect.favourites === 1 ? '' : 's'}, {effect.unchanged} unchanged, {plan.candidates.length - picked.length} left out{newCols.length ? `; new collections: ${newCols.join(', ')}` : ''}.</p>
        {intoCockpit === 0 ? <p className="m-0 text-text-muted">No quote joins Cockpit's rotation through this import.</p> : (
          <>
            <p className="m-0">{intoCockpit} quote{intoCockpit === 1 ? '' : 's'} will join Cockpit's rotation, because a collection they join is shown in Cockpit or they become favourites while Favourites is shown{gain.some((c) => c.existingId) ? ` (${gain.filter((c) => c.existingId).length} already saved)` : ''}.</p>
            <details><summary>Show them</summary><ul className="m-0 pl-[var(--space-lg)]">{gain.map((c) => <li key={c.key}>{c.text.length > 90 ? `${c.text.slice(0, 90)}…` : c.text}</li>)}</ul></details>
            <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="checkbox" checked={exclude} onChange={(e) => setExclude(e.target.checked)} />Keep these {intoCockpit} out of Cockpit</label>
          </>
        )}
        {err && <Alert>{err}</Alert>}
        <div className="flex gap-[var(--space-sm)]">
          <Button variant="primary" disabled={busy || effect.created + effect.memberships + effect.favourites === 0} onClick={commit}>{busy ? 'Importing…' : 'Apply import'}</Button>
          <Button onClick={onDone}>Cancel</Button>
        </div>
      </Panel>
    </div>
  );
}

