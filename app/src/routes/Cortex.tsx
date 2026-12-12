// Cortex (design/screens/cortex.md, mockups-v3 cortex): a vault of linked notes. Vault list with
// full-text search and orphans at left; tabs with a source/preview split in the centre; backlinks,
// outgoing links, outline and a local graph at right. The Inbox (Cockpit quick capture, Sanctuary
// distraction pad) turns captures into notes. Functional styling only; ChatGPT owns the visual pass.
import './vault-graph.css';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import {
  baseName, captureTitle, cortexGraph, embedSize, imageRefs, isImageName, linkLabel, noteRefs, outline, planCortexImport, resolveTarget, searchNotes, backlinks,
  type CortexImport, type CortexNote, type WikiLink
} from '@euly/shared';
import {
  createCortexNote, deleteCapture, getMedia, importCortexNotes, listCaptures, listCortexNotes, restoreCortexNote, retireCortexNote, saveCortexNote, type Capture
} from '../db/repo';
import { useLive } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { Markdown, attachAll, imageFiles, type MdContext } from '../ui/Markdown';
import { attachImage, imageEmbed, useMediaUrl } from '../files/media';

type View = 'note' | 'graph' | 'inbox' | 'import';
const TABS = 'cortex.tabs';
const DRAFT = (id: string) => `cortex.draft.${id}`;
export const cortexHref = (id: string) => `#/cortex?note=${encodeURIComponent(id)}`;
const param = (k: string) => new URLSearchParams(location.hash.split('?')[1] ?? '').get(k);

export function Cortex() {
  const notes = useLive(listCortexNotes);
  const captures = useLive(listCaptures);
  const [tabs, setTabs] = useState<string[]>(() => JSON.parse(sessionStorage.getItem(TABS) ?? '[]') as string[]);
  const [active, setActive] = useState<string | null>(() => param('note') ?? tabs[0] ?? null);
  const [view, setView] = useState<View>(() => (param('view') as View) ?? 'note');
  const [q, setQ] = useState('');
  const [orphansOnly, setOrphansOnly] = useState(false);
  const [msg, setMsg] = useState<ReactNode>(null);
  useEffect(() => { sessionStorage.setItem(TABS, JSON.stringify(tabs)); }, [tabs]);
  // Opening #/cortex?note=… (from the Inbox page or a link) adds that tab.
  useEffect(() => { const onHash = () => { const id = param('note'); if (id) open(id); else if (param('view')) setView(param('view') as View); }; onHash(); addEventListener('hashchange', onHash); return () => removeEventListener('hashchange', onHash); }, []);

  const all = notes.data ?? [];
  const live = new Set(all.map((n) => n.id));
  const openTabs = tabs.filter((t) => live.has(t));
  function open(id: string) { setTabs((t) => (t.includes(id) ? t : [...t, id])); setActive(id); setView('note'); }
  function close(id: string) {
    const rest = tabs.filter((t) => t !== id);
    setTabs(rest);
    if (active === id) setActive(rest[rest.length - 1] ?? null);
  }
  async function newNote(title = 'Untitled', body = '', fromCapture?: string) {
    let t = title, i = 1;
    while (all.some((n) => n.title.toLowerCase() === t.toLowerCase())) t = `${title} ${i++}`;
    const r = await createCortexNote(t, body, { fromCapture });
    if (r.ok) { notes.reload(); open(r.id); } else setMsg(<Alert>{r.reason}</Alert>);
    return r;
  }

  if (notes.error) return <Alert>Cortex couldn't read your notes: {notes.error}</Alert>;
  if (!notes.data) return <p className="text-text-muted">Loading…</p>;
  const graph = cortexGraph(all);
  const orphanIds = new Set(graph.orphans.map((n) => n.id));
  const hits = searchNotes(orphansOnly ? all.filter((n) => orphanIds.has(n.id)) : all, q);
  const note = view === 'note' ? all.find((n) => n.id === active) ?? null : null;
  const inbox = captures.data ?? [];

  return (
    <div className="euly-view euly-night hud cortex-view grid gap-[var(--space-lg)] xl:grid-cols-[16rem_minmax(0,1fr)_18rem] lg:grid-cols-[16rem_minmax(0,1fr)]">
      <nav aria-label="Vault" className="cortex-vault flex flex-col gap-[var(--space-sm)]">
        <Panel title="Vault">
          <Field label="Search notes"><input type="search" className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Title or text" /></Field>
          <div className="flex flex-col gap-[var(--space-xs)]">
            <Button variant={view === 'graph' ? 'primary' : 'secondary'} aria-pressed={view === 'graph'} onClick={() => setView('graph')}>Graph</Button>
            <Button variant={orphansOnly ? 'primary' : 'secondary'} aria-pressed={orphansOnly} onClick={() => setOrphansOnly(!orphansOnly)}>Orphaned notes ({graph.orphans.length})</Button>
            <Button variant={view === 'inbox' ? 'primary' : 'secondary'} aria-pressed={view === 'inbox'} onClick={() => setView('inbox')}>Inbox ({inbox.length})</Button>
            <Button variant="secondary" onClick={() => void newNote()}>New note</Button>
            <Button variant={view === 'import' ? 'primary' : 'secondary'} aria-pressed={view === 'import'} onClick={() => setView('import')}>Import vault</Button>
          </div>
          {hits.length === 0 ? <p className="m-0 text-text-muted">{all.length === 0 ? 'No notes yet.' : q ? `No note matches “${q}”.` : 'No orphaned notes.'}</p> : (
            <ul aria-label="Notes" className="m-0 p-0 list-none flex flex-col">
              {hits.map((h) => (
                <li key={h.note.id}>
                  <button type="button" onClick={() => open(h.note.id)} aria-current={note?.id === h.note.id ? 'page' : undefined}
                    className={`w-full text-left min-h-[var(--layout-target)] px-[var(--space-sm)] rounded-control border-0 cursor-pointer text-text ${note?.id === h.note.id ? 'bg-surface-raised' : 'bg-transparent'}`}>
                    <span className="block">{h.note.title}</span>
                    {h.excerpt && <span className="block text-text-muted text-[length:var(--size-caption)]">{h.excerpt}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </nav>

      <section className="cortex-centre flex flex-col gap-[var(--space-md)] min-w-0" aria-label="Note">
        {msg}
        {openTabs.length > 0 && (
          <div role="tablist" aria-label="Open notes" className="flex flex-wrap gap-[var(--space-xs)]">
            {openTabs.map((id) => { const n = all.find((x) => x.id === id)!; return (
              <span key={id} className={`inline-flex items-center rounded-control border ${view === 'note' && active === id ? 'border-accent bg-surface-raised' : 'border-border'}`}>
                <button type="button" role="tab" aria-selected={view === 'note' && active === id} onClick={() => { setActive(id); setView('note'); }} className="min-h-[var(--layout-target)] px-[var(--space-sm)] bg-transparent border-0 cursor-pointer text-text">{n.title}</button>
                <button type="button" aria-label={`Close ${n.title}`} onClick={() => close(id)} className="min-h-[var(--layout-target)] px-[var(--space-sm)] bg-transparent border-0 cursor-pointer text-text-muted">×</button>
              </span>
            ); })}
          </div>
        )}
        {view === 'graph' ? <GraphView notes={all} onOpen={open} />
          : view === 'inbox' ? <InboxView captures={inbox} openNote={note ?? all.find((n) => n.id === active) ?? null} onMake={(c) => newNote(captureTitle(c.text), c.text, c.id)} onAppended={(id) => open(id)} />
          : view === 'import' ? <ImportView notes={all} onDone={(m) => { setMsg(<Alert tone="success">{m}</Alert>); setView('note'); notes.reload(); }} />
          : note ? <NoteEditor key={note.id} note={note} notes={all} onOpen={open} onCreate={(t) => void newNote(t)}
              onRetired={(n) => { close(n.id); setMsg(<Alert tone="success">Removed “{n.title}”. <button type="button" className="btn-inline" onClick={async () => { if (await restoreCortexNote(n.id)) { setMsg(null); notes.reload(); open(n.id); } else setMsg(<Alert>Couldn't restore: another note now uses that title.</Alert>); }}>Undo</button></Alert>); }} />
          : (
            <Panel title={all.length ? 'No note open' : 'Start your vault'}>
              <p className="m-0">{all.length ? 'Choose a note from the vault, or start a new one.' : 'Write your first note, or import an Obsidian folder.'}</p>
              <div className="flex flex-wrap gap-[var(--space-sm)]"><Button variant="primary" onClick={() => void newNote()}>New note</Button><Button onClick={() => setView('import')}>Import vault</Button></div>
            </Panel>
          )}
      </section>

      {note && <aside className="cortex-rail flex flex-col gap-[var(--space-md)] lg:col-start-2 xl:col-start-auto" aria-label="Links and outline"><Rail note={note} notes={all} onOpen={open} /></aside>}
    </div>
  );
}

// ---------------- editor ----------------

type Draft = { title: string; body: string };

function NoteEditor({ note, notes, onOpen, onCreate, onRetired }: { note: CortexNote; notes: CortexNote[]; onOpen: (id: string) => void; onCreate: (title: string) => void; onRetired: (n: CortexNote) => void }) {
  const stored = sessionStorage.getItem(DRAFT(note.id));
  const [base, setBase] = useState(note);
  const [d, setD] = useState<Draft>(() => (stored ? (JSON.parse(stored) as Draft) : { title: note.title, body: note.body }));
  const [mode, setMode] = useState<'split' | 'source' | 'preview'>('split');
  const [err, setErr] = useState<string | null>(null);
  const [conflict, setConflict] = useState<CortexNote | null>(null);
  const [saved, setSaved] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const dirty = d.title !== base.title || d.body !== base.body;
  useEffect(() => { if (dirty) sessionStorage.setItem(DRAFT(note.id), JSON.stringify(d)); else sessionStorage.removeItem(DRAFT(note.id)); }, [d, dirty, note.id]);
  // A save from another window while nothing is being edited here simply shows the new text.
  useEffect(() => { if (!dirty && note.version !== base.version) { setBase(note); setD({ title: note.title, body: note.body }); } }, [note]);

  async function save(over: CortexNote = base) {
    const r = await saveCortexNote(over, d);
    if (r.ok) { sessionStorage.removeItem(DRAFT(note.id)); setBase({ ...over, title: d.title.trim(), body: d.body, version: over.version + 1 }); setConflict(null); setErr(null); setSaved(true); setTimeout(() => setSaved(false), 2000); return; }
    setErr(r.reason);
    if (r.current) setConflict(r.current);
  }
  async function addImages(files: File[], at: number) {
    const r = await attachAll(attach, files);
    if (r.errors.length) setErr(r.errors.join(' '));
    if (!r.text) return;
    const ins = `${at > 0 && d.body[at - 1] !== '\n' ? '\n' : ''}${r.text}\n`;
    setD({ ...d, body: d.body.slice(0, at) + ins + d.body.slice(at) });
  }
  const ctx = useNoteCtx(notes, onOpen, onCreate);
  const lines = d.body.split('\n').length;
  return (
    <div className="flex flex-col gap-[var(--space-md)]" onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') { e.preventDefault(); void save(); } }}>
      <div className="flex flex-wrap items-end gap-[var(--space-sm)]">
        <Field label="Title"><input className={`${inputClass} min-w-[16rem]`} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></Field>
        <Button variant="primary" onClick={() => void save()} disabled={!dirty}>{dirty ? 'Save' : saved ? 'Saved' : 'Save'}</Button>
        {dirty && <Button onClick={() => { setD({ title: base.title, body: base.body }); setErr(null); }}>Discard changes</Button>}
        <div role="group" aria-label="Editor layout" className="seg flex gap-[var(--space-xs)] ml-auto">
          {(['split', 'source', 'preview'] as const).map((m) => <Button key={m} aria-pressed={mode === m} variant={mode === m ? 'primary' : 'secondary'} onClick={() => setMode(m)}>{{ split: 'Split', source: 'Source', preview: 'Preview' }[m]}</Button>)}
        </div>
      </div>
      {d.title.trim() !== base.title && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Saving the new title updates links to this note in other notes.</p>}
      {err && <Alert tone="warning">{err}</Alert>}
      {conflict && (
        <Panel title="Saved in another window">
          <div className="grid gap-[var(--space-md)] md:grid-cols-2">
            <div><p className="m-0 font-[number:var(--weight-medium)]">Your text</p><pre className="whitespace-pre-wrap m-0">{d.body}</pre></div>
            <div><p className="m-0 font-[number:var(--weight-medium)]">Saved version</p><pre className="whitespace-pre-wrap m-0">{conflict.body}</pre></div>
          </div>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button variant="primary" onClick={() => { const c = conflict; setBase(c); void save(c); }}>Keep my text</Button>
            <Button onClick={() => { setBase(conflict); setD({ title: conflict.title, body: conflict.body }); setConflict(null); setErr(null); }}>Use the saved version</Button>
          </div>
        </Panel>
      )}
      <div className={`grid gap-[var(--space-md)] ${mode === 'split' ? 'md:grid-cols-2' : ''}`}>
        {mode !== 'preview' && (
          <Panel title="Source">
            <div className="flex gap-[var(--space-sm)]">
              <ol aria-hidden className="cortex-lines m-0 p-0 list-none text-right text-text-muted font-mono text-[length:var(--size-body)] select-none pt-[var(--space-sm)]">{Array.from({ length: lines }, (_, i) => <li key={i}>{i + 1}</li>)}</ol>
              <textarea ref={area} aria-label="Note text (Markdown)" rows={Math.max(16, lines + 2)} wrap="off" spellCheck
                className={`${inputClass} flex-1 py-[var(--space-sm)] font-mono resize-y whitespace-pre overflow-x-auto`} value={d.body}
                onChange={(e) => setD({ ...d, body: e.target.value })}
                onPaste={(e) => { const f = imageFiles(e.clipboardData); if (f.length) { e.preventDefault(); void addImages(f, e.currentTarget.selectionStart); } }}
                onDrop={(e) => { const f = imageFiles(e.dataTransfer); if (f.length) { e.preventDefault(); void addImages(f, e.currentTarget.selectionStart); } }} />
            </div>
            <p className="m-0 text-text-muted text-[length:var(--size-caption)]">[[Note title]] links a note; [[Note|your words]] keeps your wording. Paste or drop an image to add it. Ctrl+S saves.</p>
          </Panel>
        )}
        {mode !== 'source' && (
          <Panel title="Preview">
            {d.body.trim() ? <Markdown source={d.body} ctx={ctx} /> : <p className="m-0 text-text-muted">Nothing written yet.</p>}
          </Panel>
        )}
      </div>
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        {!confirmRemove ? <Button onClick={() => setConfirmRemove(true)}>Remove note…</Button> : (
          <div role="alertdialog" aria-label="Remove note" className="flex flex-wrap items-center gap-[var(--space-sm)]">
            <span>Remove “{base.title}” from the vault? Links to it will show as missing. You can undo straight after.</span>
            <Button variant="primary" onClick={async () => { await retireCortexNote(base.id); sessionStorage.removeItem(DRAFT(base.id)); onRetired(base); }}>Remove</Button>
            <Button onClick={() => setConfirmRemove(false)}>Cancel</Button>
          </div>
        )}
      </div>
    </div>
  );
}

const attach: NonNullable<MdContext['attach']> = async (file) => { const r = await attachImage(file); return r.ok ? { ok: true, text: imageEmbed(r.name) } : r; };

function CortexImage({ link }: { link: WikiLink }) {
  const name = baseName(link.target);
  const url = useMediaUrl(name);
  const { width, alt } = embedSize(link.alias);
  if (url === undefined) return <span className="text-text-muted">Loading image…</span>;
  if (url === null) return <span className="text-text-muted">Image “{name}” isn't in Euly yet.</span>;
  return <img src={url} alt={alt ?? name} className="block max-w-full h-auto rounded-control" style={width ? { width: `min(100%, ${width}px)` } : undefined} />;
}

function useNoteCtx(notes: CortexNote[], onOpen: (id: string) => void, onCreate: (title: string) => void): MdContext {
  const refs = noteRefs(notes);
  return {
    link: (l, key) => {
      const r = resolveTarget(l.target, refs);
      if (r.kind === 'page') return <a key={key} href={cortexHref(r.id)} className="wikilink" onClick={(e) => { e.preventDefault(); onOpen(r.id); }}>{linkLabel(l)}</a>;
      return (
        <span key={key} className="inline-flex flex-wrap items-center gap-[var(--space-xs)]">
          <span className="text-text-muted underline decoration-dotted">{linkLabel(l)}</span>
          {r.kind === 'missing' ? <button type="button" className="btn-inline" onClick={() => onCreate(l.target.split('/').pop()!)}>Create “{l.target.split('/').pop()}”</button> : <span className="text-text-muted">(more than one note matches)</span>}
        </span>
      );
    },
    embed: (l, key) => (isImageName(baseName(l.target)) ? <CortexImage key={key} link={l} /> : <span key={key} className="text-text-muted">Embedded “{l.alias ?? l.target}” (kept as written)</span>),
    attach
  };
}

// ---------------- right rail ----------------

function Rail({ note, notes, onOpen }: { note: CortexNote; notes: CortexNote[]; onOpen: (id: string) => void }) {
  const refs = noteRefs(notes);
  const back = backlinks(note.id, refs);
  const g = cortexGraph(notes);
  const outIds = g.edges.filter((e) => e.from === note.id).map((e) => e.to);
  const missing = g.unresolved.filter((u) => u.from === note.id).map((u) => u.target);
  const heads = outline(note.body);
  const title = (id: string) => notes.find((n) => n.id === id)!.title;
  const neighbours = [...new Set([...back.map((b) => b.sourceId), ...outIds])];
  const link = (id: string) => <a href={cortexHref(id)} onClick={(e) => { e.preventDefault(); onOpen(id); }} className="inline-flex items-center min-h-[var(--layout-target)]">{title(id)}</a>;
  return (
    <>
      <Panel title="Linked from">
        {back.length === 0 ? <p className="m-0 text-text-muted">No backlinks yet.</p> : (
          <ul className="m-0 p-0 list-none flex flex-col">{back.map((b) => <li key={b.sourceId} className="flex flex-col">{link(b.sourceId)}<span className="text-text-muted text-[length:var(--size-caption)]">“{b.excerpt}”</span></li>)}</ul>
        )}
      </Panel>
      <Panel title="Links to">
        {outIds.length + missing.length === 0 ? <p className="m-0 text-text-muted">No links yet.</p> : (
          <ul className="m-0 p-0 list-none flex flex-col">
            {outIds.map((id) => <li key={id}>{link(id)}</li>)}
            {missing.map((t) => <li key={t} className="text-text-muted">{t} (no note yet)</li>)}
          </ul>
        )}
      </Panel>
      <Panel title="Graph">
        {neighbours.length === 0 ? <p className="m-0 text-text-muted">No links yet.</p> : (
          <>
            <LocalGraph centre={note} ids={neighbours} notes={notes} onOpen={onOpen} />
            <ul aria-label="Relationships" className="m-0 pl-[var(--space-lg)] text-[length:var(--size-caption)]">
              {back.map((b) => <li key={`in${b.sourceId}`}>{title(b.sourceId)} links here</li>)}
              {outIds.map((id) => <li key={`out${id}`}>Links to {title(id)}</li>)}
            </ul>
          </>
        )}
      </Panel>
      <Panel title="Outline">
        {heads.length === 0 ? <p className="m-0 text-text-muted">No headings.</p> : (
          <ul className="m-0 p-0 list-none">{heads.map((h, i) => <li key={i} style={{ paddingLeft: `${(h.level - 1) * 0.75}rem` }}>{h.text}</li>)}</ul>
        )}
      </Panel>
    </>
  );
}

function LocalGraph({ centre, ids, notes, onOpen }: { centre: CortexNote; ids: string[]; notes: CortexNote[]; onOpen: (id: string) => void }) {
  const shown = ids.slice(0, 10);
  const pos = (i: number) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / shown.length; return [50 + 36 * Math.cos(a), 50 + 36 * Math.sin(a)] as const; };
  return (
    <svg viewBox="-9 -4 118 108" className="w-full h-auto" role="group" aria-label={`Local graph of ${centre.title}`}>
      {shown.map((id, i) => { const [x, y] = pos(i); return <line key={id} x1={50} y1={50} x2={x} y2={y} stroke="var(--border)" strokeWidth="0.6" />; })}
      <Node x={50} y={50} label={centre.title} on />
      {shown.map((id, i) => { const [x, y] = pos(i); return <Node key={id} x={x} y={y} label={notes.find((n) => n.id === id)!.title} onClick={() => onOpen(id)} />; })}
    </svg>
  );
}

function Node({ x, y, label, on, onClick }: { x: number; y: number; label: string; on?: boolean; onClick?: () => void }) {
  const short = label.length > 16 ? `${label.slice(0, 15)}…` : label;
  return (
    <g {...(onClick ? { role: 'button', tabIndex: 0, 'aria-label': `Open ${label}`, onClick, onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onClick(); } }, className: 'cursor-pointer' } : {})}>
      <circle cx={x} cy={y} r={on ? 4 : 3} fill={on ? 'var(--accent)' : 'var(--surface-raised)'} stroke="var(--accent)" strokeWidth="0.6" />
      <text x={x} y={y + 7.5} textAnchor="middle" fontSize="3.6" fill="var(--text)">{short}</text>
    </g>
  );
}

// ---------------- graph view ----------------

function GraphView({ notes, onOpen }: { notes: CortexNote[]; onOpen: (id: string) => void }) {
  const [filter, setFilter] = useState('');
  const g = useMemo(() => cortexGraph(notes), [notes]);
  const title = (id: string) => notes.find((n) => n.id === id)!.title;
  const shown = notes.slice(0, 60);
  const idx = new Map(shown.map((n, i) => [n.id, i]));
  const pos = (i: number) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / Math.max(1, shown.length); return [50 + 40 * Math.cos(a), 50 + 40 * Math.sin(a)] as const; };
  const rel = g.edges.filter((e) => !filter || `${title(e.from)} ${title(e.to)}`.toLowerCase().includes(filter.toLowerCase()));
  return (
    <Panel title="Graph" description={`${notes.length} notes · ${g.edges.length} links · ${g.orphans.length} orphaned${notes.length > 60 ? ' · the first 60 notes are drawn; the list below has every link' : ''}`}>
      {notes.length === 0 ? <p className="m-0 text-text-muted">No notes yet.</p> : (
        <svg viewBox="-9 -4 118 108" className="w-full max-w-[40rem] h-auto mx-auto" role="group" aria-label="Vault graph">
          {g.edges.filter((e) => idx.has(e.from) && idx.has(e.to)).map((e) => { const [x1, y1] = pos(idx.get(e.from)!), [x2, y2] = pos(idx.get(e.to)!); return <line key={`${e.from}>${e.to}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--border)" strokeWidth="0.4" />; })}
          {shown.map((n, i) => { const [x, y] = pos(i); return <Node key={n.id} x={x} y={y} label={n.title} onClick={() => onOpen(n.id)} />; })}
        </svg>
      )}
      <Field label="Find a relationship"><input type="search" className={inputClass} value={filter} onChange={(e) => setFilter(e.target.value)} /></Field>
      <ul aria-label="All relationships" className="m-0 pl-[var(--space-lg)]">
        {rel.map((e) => <li key={`${e.from}>${e.to}`}><button type="button" className="btn-inline" onClick={() => onOpen(e.from)}>{title(e.from)}</button> links to <button type="button" className="btn-inline" onClick={() => onOpen(e.to)}>{title(e.to)}</button></li>)}
        {rel.length === 0 && <li className="text-text-muted">No links{filter ? ' match' : ' yet'}.</li>}
      </ul>
      {g.orphans.length > 0 && <p className="m-0 text-text-muted">Orphaned: {g.orphans.map((n) => n.title).join(', ')}.</p>}
    </Panel>
  );
}

// ---------------- inbox ----------------

function InboxView({ captures, openNote, onMake, onAppended }: { captures: Capture[]; openNote: CortexNote | null; onMake: (c: Capture) => Promise<unknown>; onAppended: (id: string) => void }) {
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel title="Inbox" description="Captures from Cockpit's quick capture and Sanctuary's distraction pad. Make one a note, add it to the open note, or delete it.">
      {err && <Alert>{err}</Alert>}
      {captures.length === 0 ? <p className="m-0 text-text-muted">Nothing captured yet.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
          {captures.map((c) => (
            <li key={c.id} className="rounded-control bg-surface-raised p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
              <p className="m-0 whitespace-pre-wrap">{c.text}</p>
              <div className="flex flex-wrap items-center gap-[var(--space-sm)] text-[length:var(--size-caption)]">
                <span className="flex-1 text-text-muted">{new Date(c.createdAt).toLocaleString('en-GB')}</span>
                <Button variant="primary" onClick={() => void onMake(c)} aria-label={`Make a note from: ${c.text.slice(0, 40)}`}>Make note</Button>
                {openNote && <Button onClick={async () => {
                  const r = await saveCortexNote(openNote, { title: openNote.title, body: `${openNote.body.replace(/\s+$/, '')}${openNote.body.trim() ? '\n\n' : ''}${c.text}\n` });
                  if (!r.ok) { setErr(r.reason); return; }
                  await deleteCapture(c.id); onAppended(openNote.id);
                }} aria-label={`Add to ${openNote.title}: ${c.text.slice(0, 40)}`}>Add to “{openNote.title}”</Button>}
                <Button onClick={() => deleteCapture(c.id)} aria-label={`Delete capture: ${c.text.slice(0, 40)}`}>Delete</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

// ---------------- import ----------------

function ImportView({ notes, onDone }: { notes: CortexNote[]; onDone: (msg: string) => void }) {
  const [files, setFiles] = useState<Array<{ path: string; text: string }> | null>(null);
  const [images, setImages] = useState<Map<string, File>>(new Map());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const plan: CortexImport | null = useMemo(() => (files ? planCortexImport(files, notes) : null), [files, notes]);
  async function choose(list: FileList | null) {
    if (!list?.length) return;
    setBusy(true); setErr(null);
    try {
      const out: Array<{ path: string; text: string }> = [], imgs = new Map<string, File>();
      for (const f of Array.from(list)) {
        const rel = (f.webkitRelativePath || f.name).split('/').slice(1).join('/') || f.name;
        if (/\.md$/i.test(f.name) && f.size <= 2_000_000) out.push({ path: rel, text: await f.text() });
        else if (isImageName(f.name)) imgs.set(f.name.toLowerCase(), f);
      }
      setFiles(out); setImages(imgs);
    } catch (e) { setErr(`Couldn't read the folder: ${(e as Error).message}`); } finally { setBusy(false); }
  }
  async function apply() {
    if (!plan) return;
    setBusy(true);
    try {
      const n = await importCortexNotes(plan.create);
      const wanted = new Set(plan.create.flatMap((c) => imageRefs(c.body)).map((x) => x.toLowerCase()));
      let added = 0;
      for (const name of wanted) { const f = images.get(name); if (f && !(await getMedia(f.name))) { const r = await attachImage(f, { name: f.name, keepExisting: true }); if (r.ok) added++; } }
      onDone(`Imported ${n} note${n === 1 ? '' : 's'}${added ? ` and ${added} image${added === 1 ? '' : 's'}` : ''}. Your source files were not changed.`);
    } catch (e) { setErr(`Nothing more was imported: ${(e as Error).message}`); } finally { setBusy(false); }
  }
  return (
    <Panel title="Import vault" description="Choose an Obsidian vault or a folder of Markdown notes. Files are read on this PC only and never changed. Existing notes are never overwritten.">
      <label className="inline-flex self-start">
        <span className="btn-like inline-flex items-center min-h-[var(--layout-target)] px-[var(--space-lg)] rounded-control border border-border cursor-pointer">{busy ? 'Reading…' : 'Choose folder'}</span>
        <input type="file" multiple className="sr-only" {...{ webkitdirectory: '' }} onChange={(e) => void choose(e.target.files)} aria-label="Choose a folder to import" />
      </label>
      {err && <Alert>{err}</Alert>}
      {plan && (
        <>
          <p className="m-0">{plan.create.length} new note{plan.create.length === 1 ? '' : 's'} · {plan.unchanged.length} unchanged (skipped) · {plan.collisions.length} name collision{plan.collisions.length === 1 ? '' : 's'} (left alone)</p>
          {plan.create.length > 0 && <details><summary className="cursor-pointer min-h-[var(--layout-target)] flex items-center">Notes to add</summary><ul className="m-0 pl-[var(--space-lg)]">{plan.create.map((c) => <li key={c.title}>{c.title}</li>)}</ul></details>}
          {plan.collisions.length > 0 && <details><summary className="cursor-pointer min-h-[var(--layout-target)] flex items-center">Collisions: a note with that name already has different text</summary><ul className="m-0 pl-[var(--space-lg)]">{plan.collisions.map((c) => <li key={c}>{c}</li>)}</ul></details>}
          <Button variant="primary" className="self-start" disabled={busy || plan.create.length === 0} onClick={() => void apply()}>{plan.create.length ? `Import ${plan.create.length} note${plan.create.length === 1 ? '' : 's'}` : 'Nothing new to import'}</Button>
        </>
      )}
    </Panel>
  );
}
