import { nightSky } from '../ui/NightSky';
import { useEffect, useMemo, useState } from 'react';
import {
  ITEM_TYPES, STATUSES, STATUS_TEXT, SUBJECT_TABS, TYPE_LABEL, UNITS_FOR, formatTimestamp, matches, newId, parseTimestamp,
  progressError, progressText, spokenTimestamp, urlKey, videoAt, type Filters, type ItemStatus, type ItemType, type ProgressUnit
} from '@euly/shared';
import { BookOpen, BookPlus, ExternalLink, Folders, ListFilter, Plus } from 'lucide-react';
import {
  addGroup, addItem, addLink, addMember, addNote, deleteItem, deleteNote, findByUrl, listGroups, listItems, listLinks, listNotes, listStudios,
  removeLink, removeMember, setNoteFlags, swapMembers, updateItem, type Item, type Link
} from '../db/repo';
import { useLive } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { QuotesView } from './Quotes';
import { canRemember, chooseFile, forgetHandle, getHandle, openFile } from '../files/handles';

// Reading lists were removed from the UI (Dan, 2026-12-11). Existing list rows stay in the database untouched.
type View = 'library' | 'collections' | 'quotes';
const VIEWS: Array<{ id: View; label: string }> = [{ id: 'library', label: 'Library' }, { id: 'collections', label: 'Collections' }, { id: 'quotes', label: 'Quotes' }];
const NO_FILTERS: Filters = { type: null, status: null, tag: null, studio: null };
const UNIT_LABEL: Record<ProgressUnit, string> = { pages: 'Pages', chapters: 'Chapters', time: 'Time (h:mm:ss)', lessons: 'Lessons', percent: 'Percent' };
const safeHref = (u: string) => (/^https?:\/\//i.test(u) ? u : undefined);

export function Athena() {
  const [view, setView] = useState<View>('library');
  const [filters, setFilters] = useState<Filters>(NO_FILTERS);
  const itemInHash = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('item');
  const [open, setOpen] = useState<string | null>(itemInHash);
  // Follow links to an item (or back to Athena) while Athena is already showing.
  useEffect(() => { const f = () => { setOpen(itemInHash()); setAdding(false); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  const [adding, setAdding] = useState(false);
  const items = useLive(listItems);
  const links = useLive(listLinks);

  if (!items.data || !links.data) return <p className="text-text-muted">Loading…</p>;
  const item = items.data.find((i) => i.id === open);
  if (adding) return <QuickAdd onDone={(id) => { setAdding(false); if (id) setOpen(id); }} />;
  if (item) return <ItemDetail item={item} links={links.data.filter((l) => l.itemId === item.id)} onBack={() => setOpen(null)} />;

  return (
    <div className="euly-view euly-night hud athena-view flex flex-col gap-[var(--space-xl)]">
      <div className="flex flex-wrap items-center gap-[var(--space-md)] justify-between">
        <nav aria-label="Athena views" className="seg">
          {VIEWS.map((v) => (
            <button key={v.id} type="button" aria-current={view === v.id ? 'page' : undefined} onClick={() => setView(v.id)}>{v.label}</button>
          ))}
        </nav>
        <Button variant="primary" icon={<Plus aria-hidden className="icon icon-sm" />} onClick={() => setAdding(true)}>Quick add</Button>
      </div>
      {view === 'library' && <Library items={items.data} links={links.data} filters={filters} setFilters={setFilters} onOpen={setOpen} />}
      {view === 'collections' && <Groups kind="collection" items={items.data} onOpen={setOpen} />}
      {view === 'quotes' && <QuotesView items={items.data} onOpenItem={setOpen} />}
    </div>
  );
}

// ---------------- library ----------------

function ItemRow({ item, onOpen, extra }: { item: Item; onOpen: (id: string) => void; extra?: React.ReactNode }) {
  const p = progressText(item.progress);
  return (
    <div className="flex flex-col">
      <button type="button" onClick={() => onOpen(item.id)} className="self-start text-left bg-transparent border-0 p-0 text-accent cursor-pointer hover:underline font-[number:var(--weight-medium)]">{item.title}</button>
      <span className="text-text-muted text-[length:var(--size-caption)]">{[TYPE_LABEL[item.type], item.author, STATUS_TEXT[item.status], p, item.tags.join(', ')].filter(Boolean).join(' · ')}</span>
      {extra}
    </div>
  );
}

function Library({ items, links, filters, setFilters, onOpen }: { items: Item[]; links: Link[]; filters: Filters; setFilters: (f: Filters) => void; onOpen: (id: string) => void }) {
  const studios = useLive(listStudios);
  const tags = [...new Set(items.flatMap((i) => i.tags))].sort();
  const rows = items.filter((i) => matches({ ...i, studios: links.filter((l) => l.itemId === i.id && l.targetType === 'studio').map((l) => l.targetId) }, filters));
  const group = <K extends keyof Filters>(key: K, label: string, options: Array<[NonNullable<Filters[K]>, string]>) => (
    <fieldset className="border-0 p-0 m-0 flex flex-col gap-[var(--space-xs)]">
      <legend className="text-text-muted text-[length:var(--size-caption)]">{label}</legend>
      <select aria-label={label} className={inputClass} value={(filters[key] as string | null) ?? ''} onChange={(e) => setFilters({ ...filters, [key]: e.target.value || null })}>
        <option value="">All</option>
        {options.map(([v, l]) => <option key={v as string} value={v as string}>{l}</option>)}
      </select>
    </fieldset>
  );
  if (items.length === 0) return <Panel icon={<BookOpen aria-hidden className="icon text-accent" />} className="scene onboarding library-intro min-h-[20rem] justify-center" title="Your library is empty" description="Use Quick add to save a book, article, paper, video, podcast, course, website or quotation.">{nightSky}
      <svg aria-hidden="true" className="illustration book" viewBox="0 0 400 300" fill="none">
        <defs><linearGradient id="page-light" x2="0" y2="1"><stop stopColor="#f9f1ff"/><stop offset="1" stopColor="#9baafc"/></linearGradient></defs>
        <path fill="#222057" stroke="#acabff" strokeWidth="3" d="M21 159 167 169 200 185 233 169 379 159 391 238 214 260 200 269 186 260 9 238Z"/>
        <path fill="url(#page-light)" d="M200 188Q111 141 31 146L19 226Q98 215 200 252Q302 215 381 226L369 146Q289 141 200 188"/>
        <path fill="#5155bf" d="M200 188Q122 138 53 144L33 212Q116 208 200 251Q284 208 367 212L347 144Q278 138 200 188"/>
        <path fill="url(#page-light)" d="M200 188Q141 129 77 123L49 198Q126 200 200 251Q274 200 351 198L323 123Q259 129 200 188"/>
        <path d="M200 248V188M94 144Q141 154 179 186M86 158Q137 170 179 201M81 173Q136 185 179 215M306 144Q259 154 221 186M314 158Q263 170 221 201M319 173Q264 185 221 215" stroke="#6f75c5" strokeWidth="3"/>
        <path fill="#fff4cb" d="M200 44 208 82 234 91 208 99 200 137 192 99 166 91 192 82ZM145 69l4 14 11 4-11 4-4 14-4-14-11-4 11-4ZM259 10l5 20 16 6-16 5-5 20-5-20-16-5 16-6ZM244 105l3 10 10 4-10 3-3 10-3-10-10-3 10-4Z"/>
      </svg></Panel>;
  return (
    <div className="grid gap-[var(--space-xl)] lg:grid-cols-[18rem_minmax(0,1fr)]">
      <Panel icon={<ListFilter aria-hidden className="icon text-accent" />} className="self-start" title="Filter library">
        {group('type', 'Type', ITEM_TYPES.map((t) => [t, TYPE_LABEL[t]]))}
        {group('status', 'Status', STATUSES.map((s) => [s, STATUS_TEXT[s]]))}
        {group('tag', 'Tag', tags.map((t) => [t, t]))}
        {group('studio', 'Linked studio', (studios.data ?? []).map((s) => [s.id, s.name]))}
        <Button onClick={() => setFilters(NO_FILTERS)}>Clear filters</Button>
      </Panel>
      <Panel title={`${rows.length} matching item${rows.length === 1 ? '' : 's'}`}>
        {rows.length === 0 ? <p className="m-0 text-text-muted">Nothing matches these filters.</p> : (
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">{rows.map((i) => <li key={i.id} className="book-entry euly-tile rounded-control bg-surface-raised p-[var(--space-md)]"><ItemRow item={i} onOpen={onOpen} /></li>)}</ul>
        )}
      </Panel>
    </div>
  );
}

// ---------------- quick add ----------------

export function QuickAdd({ onDone }: { onDone: (id: string | null) => void }) {
  const [id] = useState(newId);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [type, setType] = useState<ItemType>('article');
  const [quote, setQuote] = useState('');
  const [tags, setTags] = useState('');
  const [dupe, setDupe] = useState<Item | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const domain = (() => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return null; } })();

  async function save(allowDupe = false) {
    if (url.trim() && !urlKey(url)) return setErr('Enter a full web link starting with https://, or leave it empty.');
    if (!title.trim()) return setErr('Enter a title.');
    if (type === 'quotation' && !quote.trim()) return setErr('Enter the quoted text.');
    if (url.trim() && !allowDupe) {
      const d = await findByUrl(url);
      if (d) return setDupe(d);
    }
    try {
      await addItem(id, { type, title, author, url, fileRef: '', status: 'want', rating: null, progress: { unit: UNITS_FOR[type][0] ?? null, value: null, total: null }, tags: tags.split(',').map((t) => t.trim()).filter(Boolean), quoteText: quote, inCockpit: false });
      onDone(id);
    } catch (e) { setErr(`Not saved: ${(e as Error).message}. Your entry is still here.`); }
  }

  return (
    <Panel icon={<BookPlus aria-hidden className="icon text-accent" />} title="Quick add" description="Euly doesn't fetch pages, so fill in what you know. Everything except the title and type can wait.">
      <form className="flex flex-col gap-[var(--space-md)]" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <Field label="Web link (optional)"><input className={inputClass} value={url} onChange={(e) => { setUrl(e.target.value); setDupe(null); }} placeholder="https://…" autoFocus /></Field>
        {domain && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Source: {domain}</p>}
        <Field label="Title" error={err}><input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <div className="grid gap-[var(--space-md)] sm:grid-cols-2">
          <Field label="Type"><select className={inputClass} value={type} onChange={(e) => setType(e.target.value as ItemType)}>{ITEM_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}</select></Field>
          <Field label="Author or source"><input className={inputClass} value={author} onChange={(e) => setAuthor(e.target.value)} /></Field>
        </div>
        {type === 'quotation' && <Field label="Quoted text"><textarea rows={3} className={`${inputClass} py-[var(--space-sm)]`} value={quote} onChange={(e) => setQuote(e.target.value)} /></Field>}
        <Field label="Tags, separated by commas (optional)"><input className={inputClass} value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
        {dupe && (
          <Alert tone="warning">
            You already saved this link as “{dupe.title}”.
            <span className="flex gap-[var(--space-sm)] mt-[var(--space-sm)]"><Button onClick={() => onDone(dupe.id)}>Open existing</Button><Button onClick={() => save(true)}>Save separately</Button></span>
          </Alert>
        )}
        <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save</Button><Button onClick={() => onDone(null)}>Cancel</Button></div>
      </form>
    </Panel>
  );
}

// ---------------- item detail ----------------

function ItemDetail({ item, links, onBack }: { item: Item; links: Link[]; onBack: () => void }) {
  const [tab, setTab] = useState<'notes' | 'links'>('notes');
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      <Button variant="link" className="self-start" onClick={onBack}>Back to list</Button>
      <Panel>
        <div className="flex flex-wrap items-start gap-[var(--space-md)] justify-between">
          <div>
            <h2 className="text-[length:var(--size-page)]">{item.title}</h2>
            <p className="m-0 text-text-muted">{[TYPE_LABEL[item.type], item.author].filter(Boolean).join(' · ')}</p>
          </div>
          <div className="flex gap-[var(--space-sm)]">
            {safeHref(item.url) && <a className="inline-flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]" href={safeHref(item.url)} target="_blank" rel="noreferrer"><ExternalLink aria-hidden className="icon icon-sm" />Open source</a>}
            {!editing && <Button onClick={() => setEditing(true)}>Edit</Button>}
            {!editing && !confirming && <Button onClick={() => setConfirming(true)}>Delete</Button>}
          </div>
        </div>
        {confirming && (
          <Alert tone="warning">
            Delete “{item.title}”? It is also removed from linked studios and subjects, collections and Quotes. Its notes and highlights go with it.
            <span className="flex gap-[var(--space-sm)] mt-[var(--space-sm)]">
              <Button variant="primary" onClick={async () => { await deleteItem(item.id); await forgetHandle(item.id); onBack(); }}>Delete item</Button>
              <Button onClick={() => setConfirming(false)}>Cancel</Button>
            </span>
          </Alert>
        )}
        {!editing && <FileRow item={item} />}
        {editing ? <ItemEditor item={item} onDone={() => setEditing(false)} /> : (
          <p className="m-0">{STATUS_TEXT[item.status]} · {progressText(item.progress) ?? 'No progress'} · {item.rating ? `${item.rating}/5` : 'Unrated'}{item.tags.length > 0 && ` · ${item.tags.join(', ')}`}</p>
        )}
        {item.type === 'quotation' && <blockquote className="m-0 border-l-2 border-border pl-[var(--space-md)] whitespace-pre-wrap">{item.quoteText}</blockquote>}
        {item.type === 'quotation' && <a href="#/athena" onClick={() => onBack()}>Collections, Favourites and Cockpit are in Quotes</a>}
      </Panel>
      <nav aria-label="Item sections" className="flex flex-wrap gap-[var(--space-sm)]">
        {(['notes', 'links'] as const).map((t) => (
          <button key={t} type="button" aria-current={tab === t ? 'true' : undefined} onClick={() => setTab(t)}
            className={`min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control border cursor-pointer text-text ${tab === t ? 'border-accent bg-surface-raised' : 'border-border bg-transparent'}`}>{t === 'notes' ? 'Notes & highlights' : 'Links & organisation'}</button>
        ))}
      </nav>
      {tab === 'notes' ? <Notes item={item} /> : <Links item={item} links={links} />}
    </div>
  );
}

const baseName = (ref: string) => ref.split(/[\\/]/).pop()!.trim();

/**
 * The item's iCloud file. The name or path is the portable reference (in backups); the right to
 * open the file is remembered by this browser on this PC only, so another PC or a restored backup
 * shows Locate until the file is chosen there. Choosing again rebinds the same item.
 */
function FileRow({ item }: { item: Item }) {
  const [bound, setBound] = useState<boolean | null>(null);
  const [msg, setMsg] = useState<{ text: string; url?: string } | null>(null);
  useEffect(() => { let live = true; getHandle(item.id).then((h) => live && setBound(!!h), () => live && setBound(false)); return () => { live = false; }; }, [item.id]);
  if (bound === null) return null;
  if (!item.fileRef && !bound && !canRemember()) return null;

  async function locate() {
    setMsg(null);
    try {
      const r = await chooseFile(item.id);
      if (!r) return;
      setBound(true);
      // Keep a path the user wrote unless the file itself has a different name now.
      if (baseName(item.fileRef) !== r.name) await updateItem(item, { ...item, fileRef: r.name });
    } catch (e) { setMsg({ text: `Couldn't use that file: ${(e as Error).message}` }); }
  }
  async function open() {
    setMsg(null);
    const r = await openFile(item.id);
    if (r.ok) { if (r.blockedUrl) setMsg({ text: 'Edge blocked the new tab.', url: r.blockedUrl }); return; }
    if (r.reason === 'none') return setBound(false);
    setMsg({ text: r.reason === 'missing' ? "Euly can't find this file any more. It may have been moved, renamed or not downloaded from iCloud yet. Locate it to reconnect this item." : 'Edge did not allow access to the file. Choose Open file again, or Locate it.' });
  }
  return (
    <div className="flex flex-col gap-[var(--space-xs)]">
      <p className="m-0 flex flex-wrap items-center gap-x-[var(--space-md)] gap-y-[var(--space-xs)]">
        <span>{item.fileRef ? <>iCloud file: <span className="break-all">{item.fileRef}</span></> : 'No file linked.'}</span>
        {canRemember() ? (bound ? (
          <>
            <Button onClick={open}>Open file</Button>
            <Button variant="link" onClick={locate}>Choose a different file</Button>
            <Button variant="link" onClick={async () => { await forgetHandle(item.id); setBound(false); setMsg(null); }}>Forget on this PC</Button>
          </>
        ) : <Button onClick={locate}>{item.fileRef ? 'Locate file' : 'Link a file on this PC'}</Button>)
          : <span className="text-text-muted text-[length:var(--size-caption)]">This browser can't open saved files. Use Euly in Edge to locate it.</span>}
      </p>
      {canRemember() && !bound && item.fileRef && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Not connected on this PC yet. The file stays on your PC: Euly only remembers permission to open it, and never copies it into backups.</p>}
      {msg && <Alert tone="warning">{msg.text}{msg.url && <> <a href={msg.url} target="_blank" rel="noreferrer">Open {baseName(item.fileRef) || 'file'}</a></>}</Alert>}
    </div>
  );
}

const EDIT_FIELDS = ['type', 'title', 'author', 'url', 'fileRef', 'status', 'rating', 'progress', 'tags', 'quoteText', 'inCockpit'] as const;
type EditField = (typeof EDIT_FIELDS)[number];
const EDIT_LABEL: Record<EditField, string> = { type: 'Type', title: 'Title', author: 'Author', url: 'Web link', fileRef: 'iCloud file', status: 'Status', rating: 'Rating', progress: 'Progress', tags: 'Tags', quoteText: 'Quotation', inCockpit: 'Cockpit rotation' };
const sameValue = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y);
const shown = (f: EditField, i: Item): string => {
  const v = i[f];
  if (f === 'progress') return progressText(i.progress) ?? 'none';
  if (f === 'status') return STATUS_TEXT[i.status];
  if (Array.isArray(v)) return v.join(', ') || 'none';
  return v === null || v === '' ? 'none' : String(v);
};

function ItemEditor({ item, onDone }: { item: Item; onDone: () => void }) {
  // The values this draft started from: saving changes only the fields edited here, and only
  // if another window hasn't changed them meanwhile. After a conflict the draft is rebased:
  // fields Dan didn't touch take the other window's values, and each clash is his to decide.
  const [base, setBase] = useState(item);
  const [d, setD] = useState(item);
  const [clashes, setClashes] = useState<Array<{ field: EditField; theirs: Item }>>([]);
  const rawOf = (i: Item) => ({ value: i.progress.value === null ? '' : i.progress.unit === 'time' ? formatTimestamp(i.progress.value) : String(i.progress.value), total: i.progress.total === null ? '' : i.progress.unit === 'time' ? formatTimestamp(i.progress.total) : String(i.progress.total) });
  const [raw, setRaw] = useState(rawOf(item));
  const [tags, setTags] = useState(item.tags.join(', '));
  const [err, setErr] = useState<string | null>(null);
  const units = UNITS_FOR[d.type];
  const num = (s: string, unit: ProgressUnit | null) => (s.trim() === '' ? null : unit === 'time' ? parseTimestamp(s) ?? NaN : Number(s));
  const takeTheirs = (field: EditField, theirs: Item) => {
    const next = { ...d, [field]: theirs[field] } as Item;
    setD(next);
    if (field === 'progress') setRaw(rawOf(theirs));
    if (field === 'tags') setTags(theirs.tags.join(', '));
    setClashes(clashes.filter((c) => c.field !== field));
  };
  return (
    <form className="flex flex-col gap-[var(--space-md)]" onSubmit={async (e) => {
      e.preventDefault();
      if (!d.title.trim()) return setErr('Enter a title.');
      const progress = { unit: d.progress.unit, value: num(raw.value, d.progress.unit), total: num(raw.total, d.progress.unit) };
      if (Number.isNaN(progress.value) || Number.isNaN(progress.total)) return setErr(d.progress.unit === 'time' ? 'Enter times like 18:42 or 1:02:15.' : 'Enter whole numbers.');
      const pe = progressError(progress);
      if (pe) return setErr(pe);
      if (d.url.trim() && !urlKey(d.url)) return setErr('Enter a full web link starting with https://.');
      try {
        const mine: Item = { ...d, progress, tags: tags.split(',').map((t) => t.trim()).filter(Boolean) };
        const r = await updateItem(base, mine);
        if (r.ok) return onDone();
        if (!r.current) return setErr('This item was deleted in another window. Your draft was not saved.');
        const theirs = r.current;
        const rebased = { ...theirs } as Item;
        const found: Array<{ field: EditField; theirs: Item }> = [];
        for (const f of EDIT_FIELDS) {
          if (sameValue(mine[f], base[f])) continue; // untouched here: keep the newer value
          (rebased as Record<string, unknown>)[f] = mine[f];
          if (!sameValue(theirs[f], base[f]) && !sameValue(theirs[f], mine[f])) found.push({ field: f, theirs });
        }
        setErr(null);
        setBase(theirs);
        setD(rebased);
        setRaw(rawOf(rebased));
        setTags(rebased.tags.join(', '));
        setClashes(found);
      } catch (x) { setErr((x as Error).message); }
    }}>
      {err && <Alert>{err}</Alert>}
      {clashes.length > 0 && (
        <Alert tone="warning">
          <span className="block">Another window changed {clashes.length === 1 ? 'a field' : 'fields'} you also edited. Other changes from that window are already in your draft. For each one below, keep yours or use theirs, then save.</span>
          <ul className="m-0 pl-[var(--space-lg)]">
            {clashes.map((c) => (
              <li key={c.field}>{EDIT_LABEL[c.field]}: yours “{shown(c.field, d)}”, theirs “{shown(c.field, c.theirs)}” <Button variant="link" onClick={() => takeTheirs(c.field, c.theirs)}>Use theirs</Button></li>
            ))}
          </ul>
        </Alert>
      )}
      <div className="grid gap-[var(--space-md)] sm:grid-cols-2">
        <Field label="Title"><input className={inputClass} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></Field>
        <Field label="Author or source"><input className={inputClass} value={d.author} onChange={(e) => setD({ ...d, author: e.target.value })} /></Field>
        <Field label="Web link"><input className={inputClass} value={d.url} onChange={(e) => setD({ ...d, url: e.target.value })} /></Field>
        <Field label="iCloud file (name or path, for your reference)"><input className={inputClass} value={d.fileRef} onChange={(e) => setD({ ...d, fileRef: e.target.value })} /></Field>
      </div>
      <fieldset className="border-0 p-0 m-0 flex flex-wrap gap-[var(--space-lg)]">
        <legend className="text-text-muted text-[length:var(--size-caption)]">Status</legend>
        {STATUSES.map((s) => <label key={s} className="flex items-center gap-[var(--space-xs)]"><input type="radio" name="status" checked={d.status === s} onChange={() => setD({ ...d, status: s as ItemStatus })} />{STATUS_TEXT[s]}</label>)}
      </fieldset>
      <fieldset className="border-0 p-0 m-0 flex flex-wrap items-center gap-[var(--space-md)]">
        <legend className="text-text-muted text-[length:var(--size-caption)]">Rating</legend>
        {[1, 2, 3, 4, 5].map((n) => <label key={n} className="flex items-center gap-[var(--space-xs)]"><input type="radio" name="rating" checked={d.rating === n} onChange={() => setD({ ...d, rating: n })} />{n}</label>)}
        <Button variant="link" onClick={() => setD({ ...d, rating: null })}>Clear rating</Button>
      </fieldset>
      {units.length > 0 && (
        <div className="grid gap-[var(--space-md)] sm:grid-cols-3">
          <Field label="Progress unit"><select className={inputClass} value={d.progress.unit ?? ''} onChange={(e) => setD({ ...d, progress: { ...d.progress, unit: (e.target.value || null) as ProgressUnit | null } })}><option value="">None</option>{units.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}</select></Field>
          <Field label="Current"><input className={inputClass} value={raw.value} onChange={(e) => setRaw({ ...raw, value: e.target.value })} /></Field>
          {d.progress.unit !== 'percent' && <Field label="Total (optional)"><input className={inputClass} value={raw.total} onChange={(e) => setRaw({ ...raw, total: e.target.value })} /></Field>}
        </div>
      )}
      <Field label="Tags, separated by commas"><input className={inputClass} value={tags} onChange={(e) => setTags(e.target.value)} /></Field>
      <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save changes</Button><Button onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

function Notes({ item }: { item: Item }) {
  const notes = useLive(() => listNotes(item.id), [item.id]);
  const [draft, setDraft] = useState<'note' | 'highlight' | null>(null);
  const timed = (notes.data ?? []).filter((n) => n.seconds !== null);
  const untimed = (notes.data ?? []).filter((n) => n.seconds === null);
  const isMedia = item.type === 'video' || item.type === 'podcast';
  const render = (list: typeof timed) => (
    <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
      {list.map((n) => {
        const deep = n.seconds !== null ? videoAt(item.url, n.seconds) : null;
        return (
          <li key={n.id} className="flex flex-col gap-[var(--space-xs)]">
            <span className="text-text-muted text-[length:var(--size-caption)]">{n.kind === 'highlight' ? 'Highlight' : 'Note'}{n.seconds !== null && ` · ${formatTimestamp(n.seconds)}`}{n.locator && ` · ${n.locator}`}</span>
            {n.excerpt && <blockquote className="m-0 border-l-2 border-border pl-[var(--space-md)] whitespace-pre-wrap">{n.excerpt}</blockquote>}
            {n.text && <p className="m-0 whitespace-pre-wrap">{n.text}</p>}
            <span className="flex flex-wrap gap-[var(--space-md)] text-[length:var(--size-caption)]">
              {n.seconds !== null && (deep ? <a href={deep} target="_blank" rel="noreferrer" aria-label={`Open video at ${spokenTimestamp(n.seconds)}`}>Open video at {formatTimestamp(n.seconds)}</a> : safeHref(item.url) && <a href={safeHref(item.url)} target="_blank" rel="noreferrer">Open video</a>)}
              {n.kind === 'highlight' && <label className="flex items-center gap-[var(--space-xs)]"><input type="checkbox" checked={n.inQuotes} onChange={(e) => setNoteFlags(n.id, { inQuotes: e.target.checked })} />Save to Quotes</label>}
              {n.inQuotes && <span className="text-text-muted text-[length:var(--size-caption)]">In Quotes: choose collections and Cockpit there</span>}
              <Button variant="link" onClick={() => deleteNote(n.id)}>Delete</Button>
            </span>
          </li>
        );
      })}
    </ul>
  );
  return (
    <Panel title="Notes & highlights" actions={!draft && <><Button onClick={() => setDraft('note')}>Add note</Button><Button onClick={() => setDraft('highlight')}>Add highlight</Button></>}>
      {draft && <NoteForm item={item} kind={draft} isMedia={isMedia} onDone={() => setDraft(null)} />}
      {!notes.data?.length && !draft && <p className="m-0 text-text-muted">No notes yet.</p>}
      {timed.length > 0 && render(timed)}
      {untimed.length > 0 && <>{timed.length > 0 && <h3 className="text-[length:var(--size-body)] text-text-muted">Without a timestamp</h3>}{render(untimed)}</>}
    </Panel>
  );
}

function NoteForm({ item, kind, isMedia, onDone }: { item: Item; kind: 'note' | 'highlight'; isMedia: boolean; onDone: () => void }) {
  const [id] = useState(newId);
  const [text, setText] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const [locator, setLocator] = useState('');
  const [ts, setTs] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="flex flex-col gap-[var(--space-sm)] rounded-control bg-canvas p-[var(--space-md)]" onSubmit={async (e) => {
      e.preventDefault();
      if (kind === 'highlight' && !excerpt.trim()) return setErr('Paste the excerpt you are highlighting.');
      if (kind === 'note' && !text.trim()) return setErr('Write your note.');
      const seconds = ts.trim() ? parseTimestamp(ts) : null;
      if (ts.trim() && seconds === null) return setErr('Enter a time like 18:42 or 1:02:15.');
      if (seconds !== null && item.progress.unit === 'time' && item.progress.total !== null && seconds > item.progress.total) return setErr('That time is past the end of the video.');
      try { await addNote(id, { itemId: item.id, kind, text, excerpt, locator, seconds, inQuotes: false, inCockpit: false }); onDone(); } catch (x) { setErr((x as Error).message); }
    }}>
      {err && <Alert>{err}</Alert>}
      {kind === 'highlight' && <Field label="Excerpt"><textarea rows={3} className={`${inputClass} py-[var(--space-sm)]`} value={excerpt} onChange={(e) => setExcerpt(e.target.value)} autoFocus /></Field>}
      <Field label={kind === 'highlight' ? 'Your comment (optional)' : 'Note'}><textarea rows={3} className={`${inputClass} py-[var(--space-sm)]`} value={text} onChange={(e) => setText(e.target.value)} autoFocus={kind === 'note'} /></Field>
      <div className="grid gap-[var(--space-sm)] sm:grid-cols-2">
        {isMedia ? <Field label="Timestamp (optional, e.g. 18:42)"><input className={inputClass} value={ts} onChange={(e) => setTs(e.target.value)} /></Field>
          : <Field label="Page, section or location (optional)"><input className={inputClass} value={locator} onChange={(e) => setLocator(e.target.value)} /></Field>}
      </div>
      <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save</Button><Button onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

function Links({ item, links }: { item: Item; links: Link[] }) {
  const studios = useLive(listStudios);
  const groups = useLive(listGroups);
  const [target, setTarget] = useState('');
  const targets = [
    ...(studios.data ?? []).map((s) => ({ key: `studio:${s.id}`, type: 'studio' as const, id: s.id, label: s.name, group: 'Forge studios' })),
    ...SUBJECT_TABS.map((s) => ({ key: `subject:${s.key}`, type: 'subject' as const, id: s.key, label: `${s.title} / ${s.board}`, group: 'Academy subjects' }))
  ];
  const linked = new Set(links.map((l) => `${l.targetType}:${l.targetId}`));
  const memberOf = (groups.data ?? []).filter((g) => g.kind === 'collection' && g.items.some((m) => m.itemId === item.id));
  return (
    <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
      <Panel title="Linked to">
        {links.length === 0 ? <p className="m-0 text-text-muted">Not linked to a studio or subject.</p> : (
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
            {links.map((l) => {
              const live = targets.find((t) => t.key === `${l.targetType}:${l.targetId}`);
              return <li key={l.id} className="flex items-center gap-[var(--space-md)]"><span className="flex-1">{live?.label ?? `${l.label} (unavailable)`} <span className="text-text-muted text-[length:var(--size-caption)]">{l.targetType === 'studio' ? 'Forge' : 'Academy'}</span></span><Button variant="link" onClick={() => removeLink(l.id)}>Remove link</Button></li>;
            })}
          </ul>
        )}
        <div className="flex flex-wrap gap-[var(--space-sm)] items-end">
          <Field label="Add a link"><select className={inputClass} value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="">Choose…</option>
            {['Forge studios', 'Academy subjects'].map((g) => <optgroup key={g} label={g}>{targets.filter((t) => t.group === g).map((t) => <option key={t.key} value={t.key} disabled={linked.has(t.key)}>{t.label}{linked.has(t.key) ? ' (already linked)' : ''}</option>)}</optgroup>)}
          </select></Field>
          <Button disabled={!target} onClick={async () => { const t = targets.find((x) => x.key === target)!; await addLink(item.id, t.type, t.id, t.label); setTarget(''); }}>Link item</Button>
        </div>
        <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Goal links arrive with goals.</p>
      </Panel>
      <Panel icon={<Folders aria-hidden className="icon text-accent" />} title="Collections">
        {memberOf.length === 0 ? <p className="m-0 text-text-muted">Not in any collection.</p> : (
          <ul className="m-0 p-0 list-none">{memberOf.map((g) => <li key={g.id}>{g.name} <span className="text-text-muted text-[length:var(--size-caption)]">{g.kind === 'list' ? 'Reading list' : 'Collection'}</span></li>)}</ul>
        )}
        <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Add items from the Collections view.</p>
      </Panel>
    </div>
  );
}

// ---------------- collections and reading lists ----------------

function Groups({ kind, items, onOpen }: { kind: 'collection' | 'list'; items: Item[]; onOpen: (id: string) => void }) {
  const groups = useLive(listGroups);
  const [name, setName] = useState('');
  const [newGid] = useState(newId);
  const [gid, setGid] = useState(newGid);
  const [adding, setAdding] = useState<string | null>(null);
  const [pick, setPick] = useState('');
  const mine = (groups.data ?? []).filter((g) => g.kind === kind);
  const byId = new Map(items.map((i) => [i.id, i]));
  const noun = kind === 'list' ? 'reading list' : 'collection';
  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      <form className="flex flex-wrap gap-[var(--space-sm)] items-end" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; await addGroup(gid, kind, name); setName(''); setGid(newId()); }}>
        <Field label={`New ${noun}`}><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === 'list' ? 'e.g. Before exams' : 'e.g. Neural networks'} /></Field>
        <Button type="submit">Create</Button>
      </form>
      {mine.length === 0 && <p className="m-0 text-text-muted">No {noun}s yet.</p>}
      {mine.map((g) => {
        const members = kind === 'collection' ? [...g.items].sort((a, b) => (byId.get(a.itemId)?.title ?? '').localeCompare(byId.get(b.itemId)?.title ?? '')) : g.items;
        const options = items.filter((i) => !g.items.some((m) => m.itemId === i.id));
        return (
          <Panel key={g.id} title={g.name} actions={adding === g.id ? (
            <>
              <select aria-label={`Item to add to ${g.name}`} className={inputClass} value={pick} onChange={(e) => setPick(e.target.value)}><option value="">Choose an item…</option>{options.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}</select>
              <Button disabled={!pick} onClick={async () => { await addMember(g.id, pick); setPick(''); setAdding(null); }}>Add</Button>
              <Button onClick={() => setAdding(null)}>Cancel</Button>
            </>
          ) : <Button onClick={() => setAdding(g.id)}>Add existing items</Button>}>
            {members.length === 0 ? <p className="m-0 text-text-muted">Empty.</p> : (
              <ol className={`m-0 flex flex-col gap-[var(--space-sm)] ${kind === 'list' ? 'pl-[var(--space-lg)]' : 'p-0 list-none'}`}>
                {members.map((m, idx) => {
                  const it = byId.get(m.itemId)!;
                  return (
                    <li key={m.memberId}>
                      <ItemRow item={it} onOpen={onOpen} extra={
                        <span className="flex gap-[var(--space-md)] text-[length:var(--size-caption)]">
                          {kind === 'list' && <Button variant="link" disabled={idx === 0} aria-label={`Move ${it.title} up`} onClick={() => swapMembers(m, members[idx - 1]!)}>Move up</Button>}
                          {kind === 'list' && <Button variant="link" disabled={idx === members.length - 1} aria-label={`Move ${it.title} down`} onClick={() => swapMembers(m, members[idx + 1]!)}>Move down</Button>}
                          <Button variant="link" aria-label={`Remove ${it.title} from ${g.name}`} onClick={() => removeMember(m.memberId)}>Remove</Button>
                        </span>
                      } />
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
        );
      })}
    </div>
  );
}

// ---------------- resources panel for Forge studios and Academy subjects ----------------

export function LinkedResources({ targetType, targetId, label }: { targetType: 'studio' | 'subject'; targetId: string; label: string }) {
  const items = useLive(listItems);
  const links = useLive(listLinks);
  const [picking, setPicking] = useState(false);
  const [pick, setPick] = useState('');
  const mine = useMemo(() => (links.data ?? []).filter((l) => l.targetType === targetType && l.targetId === targetId), [links.data, targetType, targetId]);
  const byId = new Map((items.data ?? []).map((i) => [i.id, i]));
  return (
    <Panel title="Resources from Athena" actions={!picking && <Button onClick={() => setPicking(true)}>Link resource</Button>}>
      {picking && (
        <div className="flex flex-col gap-[var(--space-sm)]">
          <p className="m-0">Link resource to {label}</p>
          <select aria-label="Resource" className={inputClass} value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">Choose from your library…</option>
            {(items.data ?? []).map((i) => { const has = mine.some((l) => l.itemId === i.id); return <option key={i.id} value={i.id} disabled={has}>{i.title} · {TYPE_LABEL[i.type]}{has ? ' (already linked)' : ''}</option>; })}
          </select>
          <div className="flex gap-[var(--space-sm)]">
            <Button variant="primary" disabled={!pick} onClick={async () => { await addLink(pick, targetType, targetId, label); setPick(''); setPicking(false); }}>Link item</Button>
            <Button onClick={() => setPicking(false)}>Cancel</Button>
          </div>
          {(items.data ?? []).length === 0 && <p className="m-0 text-text-muted">Your library is empty. Add items in <a href="#/athena">Athena</a> first.</p>}
        </div>
      )}
      {mine.length === 0 ? !picking && <p className="m-0 text-text-muted">No linked resources.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
          {mine.map((l) => {
            const it = byId.get(l.itemId);
            return (
              <li key={l.id} className="flex flex-wrap items-baseline gap-x-[var(--space-md)]">
                {it ? <>
                  <a href={`#/athena?item=${encodeURIComponent(it.id)}`}>{it.title}</a>
                  <span className="text-text-muted text-[length:var(--size-caption)]">{[TYPE_LABEL[it.type], STATUS_TEXT[it.status], it.fileRef && 'File'].filter(Boolean).join(' · ')}</span>
                  {safeHref(it.url) && <a className="text-[length:var(--size-caption)]" href={safeHref(it.url)} target="_blank" rel="noreferrer">Open source</a>}
                </> : <span className="text-text-muted">A resource that isn't on this PC</span>}
                <Button variant="link" aria-label={`Unlink ${it?.title ?? 'resource'} from ${label}`} onClick={() => removeLink(l.id)}>Unlink</Button>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
