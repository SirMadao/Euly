// A small, safe Markdown renderer for studio pages: builds React elements (never HTML strings).
// Supports headings, lists with checkboxes, blockquotes and Obsidian callouts, fenced code,
// tables (with tickable [ ] cells), paragraphs, **bold**, *italic*, `code`, http(s) links,
// [[wikilinks]] and ![[athena:id|Title]] embeds. Obsidian plugin blocks (Dataview and others) become
// native equivalents where Euly has one, or a quiet note; their text is always kept as written.
//
// With `onEdit`, it behaves like Obsidian's live preview: click a block to edit its Markdown in
// place (saved when focus leaves, Escape cancels), tick checkboxes directly, and add text at the end.
import { Fragment, useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from 'react';
import { parseLinks, pluginBlock, sameTitle, type WikiLink } from '@euly/shared';

export type MdContext = {
  link: (l: WikiLink, key: string) => ReactNode;
  embed: (l: WikiLink, key: string) => ReactNode;
  /** Native list for a Dataview `LIST FROM "folder"` block. */
  pagesFrom?: (from: string, newestFirst: boolean, key: string) => ReactNode;
  /** Store a pasted, dropped or chosen image; returns the text to insert (![[name]]) or why not. */
  attach?: (file: File) => Promise<{ ok: true; text: string } | { ok: false; reason: string }>;
};

/** Images in a paste or drop, if any. */
export const imageFiles = (dt: DataTransfer | null) => Array.from(dt?.files ?? []).filter((f) => f.type.startsWith('image/'));

/** Attach every file in order; returns the joined embed text and any refusals. */
export async function attachAll(attach: NonNullable<MdContext['attach']>, files: File[]): Promise<{ text: string; errors: string[] }> {
  const texts: string[] = [], errors: string[] = [];
  for (const f of files) {
    try { const r = await attach(f); if (r.ok) texts.push(r.text); else errors.push(r.reason); }
    catch (e) { errors.push(`Couldn't save “${f.name || 'the image'}”: ${(e as Error).message}`); }
  }
  return { text: texts.join('\n'), errors };
}

type Item = { text: string; line: number; checked: boolean | null };
type Block = { start: number; end: number } & (
  | { k: 'h'; level: number; text: string }
  | { k: 'p'; text: string }
  | { k: 'ul' | 'ol'; items: Item[] }
  | { k: 'quote'; title: string | null; lines: string[] }
  | { k: 'code'; lang: string; text: string }
  | { k: 'table'; head: Cell[]; align: Array<'left' | 'center' | 'right' | undefined>; rows: Array<{ line: number; cells: Cell[] }> }
  | { k: 'embed'; text: string }
);

type Cell = { text: string; checked: boolean | null };

const LIST = /^\s*([-*+]|\d+[.)])(?:\s+(.*))?$/;
const ROW = /^\s*\|/;
const SEP = /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)*\|?\s*$/;
const CELL_BOX = /^\[( |x|X)\](?=\s|$)\s*/;
const isTableStart = (lines: string[], i: number) => ROW.test(lines[i]!) && i + 1 < lines.length && lines[i + 1]!.includes('|') && SEP.test(lines[i + 1]!);

/** Cell spans of a table row: split on | that is not escaped and not inside [[...]]. */
function cellSpans(line: string): Array<{ from: number; to: number }> {
  const out: Array<{ from: number; to: number }> = [];
  let i = line.indexOf('|') + 1, from = i, depth = 0;
  for (; i < line.length; i++) {
    if (line.startsWith('[[', i)) { depth++; i++; continue; }
    if (line.startsWith(']]', i) && depth) { depth--; i++; continue; }
    if (line[i] === '\\') { i++; continue; }
    if (line[i] === '|' && !depth) { out.push({ from, to: i }); from = i + 1; }
  }
  if (line.slice(from).trim()) out.push({ from, to: line.length });
  return out;
}
const toCell = (raw: string): Cell => {
  const t = raw.trim().replace(/\\\|/g, '|');
  const cb = CELL_BOX.exec(t);
  return { text: cb ? t.slice(cb[0].length) : t, checked: cb ? cb[1] !== ' ' : null };
};
const rowCells = (line: string) => cellSpans(line).map((c) => toCell(line.slice(c.from, c.to)));
const splitLines = (src: string) => src.replace(/\r\n/g, '\n').split('\n');

export function blocks(src: string): Block[] {
  const lines = splitLines(src);
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const start = i;
    const line = lines[i]!;
    const fence = /^\s*```\s*([\w-]*)/.exec(line);
    if (fence) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i]!)) buf.push(lines[i++]!);
      i = Math.min(i + 1, lines.length);
      out.push({ k: 'code', lang: fence[1] ?? '', text: buf.join('\n'), start, end: i });
      continue;
    }
    if (isTableStart(lines, i)) {
      const head = rowCells(line);
      const align = rowCells(lines[i + 1]!).map((c) => { const t = c.text; return t.startsWith(':') && t.endsWith(':') ? 'center' as const : t.endsWith(':') ? 'right' as const : t.startsWith(':') ? 'left' as const : undefined; });
      i += 2;
      const rows: Array<{ line: number; cells: Cell[] }> = [];
      while (i < lines.length && ROW.test(lines[i]!)) { rows.push({ line: i, cells: rowCells(lines[i]!) }); i++; }
      out.push({ k: 'table', head, align, rows, start, end: i });
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { i++; out.push({ k: 'h', level: h[1]!.length, text: h[2]!, start, end: i }); continue; }
    if (/^\s*!\[\[[^\]]+\]\]\s*$/.test(line)) { i++; out.push({ k: 'embed', text: line.trim(), start, end: i }); continue; }
    if (/^\s*>/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!)) buf.push(lines[i++]!.replace(/^\s*>\s?/, ''));
      const c = /^\[!(\w+)\][-+]?\s*(.*)$/.exec(buf[0] ?? '');
      out.push({ k: 'quote', title: c ? c[2] || c[1]!.charAt(0).toUpperCase() + c[1]!.slice(1) : null, lines: c ? buf.slice(1) : buf, start, end: i });
      continue;
    }
    const li = LIST.exec(line);
    if (li) {
      const ordered = /\d/.test(li[1]!);
      const items: Item[] = [];
      while (i < lines.length) {
        const m = LIST.exec(lines[i]!);
        if (!m || /\d/.test(m[1]!) !== ordered) break;
        const body = m[2] ?? '';
        const cb = /^\[( |x|X)\]\s*/.exec(body);
        items.push({ text: cb ? body.slice(cb[0].length) : body, line: i, checked: cb ? cb[1] !== ' ' : null });
        i++;
      }
      out.push({ k: ordered ? 'ol' : 'ul', items, start, end: i });
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const buf: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,6}\s|\s*>|\s*([-*+]|\d+[.)])\s|\s*```)/.test(lines[i]!) && !(buf.length && isTableStart(lines, i))) buf.push(lines[i++]!);
    out.push({ k: 'p', text: buf.join('\n'), start, end: i });
  }
  return out;
}

/** Toggle the checkbox on one line of the source; everything else is kept byte for byte. */
export function toggleCheckbox(src: string, line: number): string {
  const lines = splitLines(src);
  lines[line] = lines[line]!.replace(/^(\s*(?:[-*+]|\d+[.)])\s+)\[( |x|X)\]/, (_, pre: string, x: string) => `${pre}[${x === ' ' ? 'x' : ' '}]`);
  return lines.join('\n');
}
/** Toggle the [ ] at the start of one table cell; the rest of the line is kept byte for byte. */
export function toggleCell(src: string, line: number, col: number): string {
  const lines = splitLines(src);
  const l = lines[line]!;
  const c = cellSpans(l)[col];
  if (!c) return src;
  const cell = l.slice(c.from, c.to).replace(/^(\s*)\[( |x|X)\]/, (_, pre: string, x: string) => `${pre}[${x === ' ' ? 'x' : ' '}]`);
  lines[line] = l.slice(0, c.from) + cell + l.slice(c.to);
  return lines.join('\n');
}
/** Tasks on the page, as Dataview's file.tasks counts them (list checkboxes; table boxes if there are none). */
export function taskCounts(src: string): { done: number; total: number } {
  const bs = blocks(src);
  const items = bs.flatMap((b) => (b.k === 'ul' || b.k === 'ol' ? b.items : [])).filter((x) => x.checked !== null);
  const boxes = items.length ? items : bs.flatMap((b) => (b.k === 'table' ? b.rows.flatMap((r) => r.cells) : [])).filter((x) => x.checked !== null);
  return { done: boxes.filter((x) => x.checked).length, total: boxes.length };
}

/** Replace lines [start, end) with `text`. */
export function replaceLines(src: string, start: number, end: number, text: string): string {
  const lines = splitLines(src);
  return [...lines.slice(0, start), ...(text === '' ? [] : text.split('\n')), ...lines.slice(end)].join('\n');
}

// Obsidian tag links (#[[chess]]) are dropped; plain #tags stay as ordinary text.
const INLINE = /(#\[\[[^[\]\n]+?\]\])|(!?\[\[[^[\]\n]+?\]\])|(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\((https?:\/\/[^)\s]+)\))|(https?:\/\/[^\s)]+)/g;

export function inline(text: string, ctx: MdContext, kp: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0, n = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const k = `${kp}-${n++}`;
    if (m[1]) { /* tag link: not shown */ }
    else if (m[2]) { const l = parseLinks(m[2])[0]!; out.push(l.embed ? ctx.embed(l, k) : ctx.link(l, k)); }
    else if (m[3]) out.push(<code key={k}>{m[3].slice(1, -1)}</code>);
    else if (m[4]) out.push(<strong key={k}>{inline(m[4].slice(2, -2), ctx, k)}</strong>);
    else if (m[5]) out.push(<em key={k}>{inline(m[5].slice(1, -1), ctx, k)}</em>);
    else if (m[6]) out.push(<a key={k} href={m[7]} target="_blank" rel="noreferrer">{/^\[([^\]]+)\]/.exec(m[6])![1]}</a>);
    else if (m[8]) out.push(<a key={k} href={m[8]} target="_blank" rel="noreferrer">{m[8]}</a>);
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const withBreaks = (text: string, ctx: MdContext, kp: string) => text.split('\n').map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l, ctx, `${kp}-${i}`)}</Fragment>);
const plain = (s: string) => s.replace(/#\[\[[^\]]+\]\]/g, '').trim().replace(/!?\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, t: string, a?: string) => a ?? t).replace(/[*_`]/g, '');

type Toggles = { line: (line: number) => void; cell: (line: number, col: number) => void };

function renderBlock(b: Block, ctx: MdContext, k: string, source: string, onToggle?: Toggles): ReactNode {
  switch (b.k) {
    case 'h': {
      const H = (`h${Math.min(6, b.level + 2)}`) as 'h3';
      return <H className="m-0">{inline(b.text, ctx, k)}</H>;
    }
    case 'p': return <p className="m-0">{withBreaks(b.text, ctx, k)}</p>;
    case 'ul': case 'ol': {
      const L = b.k;
      const tasks = b.items.some((it) => it.checked !== null);
      return (
        <L className={`m-0 flex flex-col gap-[var(--space-xs)] ${tasks ? 'list-none pl-0' : 'pl-[var(--space-lg)]'}`}>
          {b.items.map((it, j) => (
            <li key={j}>
              {it.checked === null ? inline(it.text, ctx, `${k}-${j}`) : (
                <label className="inline-flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)] cursor-pointer" style={{ textDecoration: it.checked ? 'line-through' : undefined, color: it.checked ? 'var(--text-muted)' : undefined }}>
                  <input type="checkbox" className="h-5 w-5" checked={it.checked} disabled={!onToggle} onChange={() => onToggle?.line(it.line)} aria-label={plain(it.text)} />
                  <span>{inline(it.text, ctx, `${k}-${j}`)}</span>
                </label>
              )}
            </li>
          ))}
        </L>
      );
    }
    case 'code': {
      const pb = pluginBlock(b.lang, b.text);
      if (!pb) return <pre className="m-0 p-[var(--space-md)] rounded-control bg-surface-raised overflow-x-auto"><code>{b.text}</code></pre>;
      // A partly translated query says what's missing and keeps the original to read.
      const partial = 'partial' in pb && pb.partial ? (
        <details className="md-plugin">
          <summary>Partly shown: {pb.partial}.</summary>
          <pre className="m-0 whitespace-pre-wrap"><code>{b.text}</code></pre>
        </details>
      ) : null;
      if (pb.kind === 'pages' && ctx.pagesFrom) return partial ? <div className="flex flex-col gap-[var(--space-xs)]">{ctx.pagesFrom(pb.from, pb.newestFirst, k)}{partial}</div> : ctx.pagesFrom(pb.from, pb.newestFirst, k);
      if (pb.kind === 'progress') {
        const { done, total } = taskCounts(source);
        if (!total) return <p className="m-0 md-plugin">No checkboxes on this page yet, so there is no progress to show.</p>;
        const pct = Math.round((done / total) * 100);
        return (
          <div className="flex items-center gap-[var(--space-md)]">
            <progress className="md-progress flex-1" value={done} max={total} aria-label={`Tasks done on this page: ${done} of ${total}`} />
            <span><strong>{pct}%</strong> <span className="text-text-muted">({done}/{total})</span></span>
            {partial}
          </div>
        );
      }
      return <p className="m-0 md-plugin">Obsidian {pb.kind === 'other' ? pb.plugin : 'Dataview'} block, kept as written. Euly doesn't run it.</p>;
    }
    case 'table': {
      // Each checkbox is named by its row (the first text cell, else the row number) and its column heading.
      const label = (cells: Cell[], j: number, ri: number) => plain(cells.find((c, x) => x !== j && c.checked === null && c.text)?.text ?? '') || `Row ${ri + 1}`;
      const cell = (c: Cell, j: number, line: number, cells: Cell[], kk: string, ri: number) => (c.checked === null ? inline(c.text, ctx, kk) : (
        <label className="inline-flex items-center justify-center gap-[var(--space-sm)] min-h-[var(--layout-target)] min-w-[var(--layout-target)] cursor-pointer">
          <input type="checkbox" className="h-5 w-5" checked={c.checked} disabled={!onToggle} onChange={() => onToggle?.cell(line, j)} aria-label={`${plain(b.head[j]?.text ?? '') || `Column ${j + 1}`}: ${label(cells, j, ri)}`} />
          {c.text && <span>{inline(c.text, ctx, kk)}</span>}
        </label>
      ));
      return (
        <div className="overflow-x-auto">
          <table className="md-table">
            <thead><tr>{b.head.map((h, j) => <th key={j} style={{ textAlign: b.align[j] }}>{inline(h.text, ctx, `${k}h${j}`)}</th>)}</tr></thead>
            <tbody>{b.rows.map((r, ri) => (
              <tr key={ri} style={r.cells.some((c) => c.checked) && r.cells.every((c) => c.checked !== false) ? { color: 'var(--text-muted)' } : undefined}>
                {b.head.map((_, j) => { const c = r.cells[j] ?? { text: '', checked: null }; return <td key={j} style={{ textAlign: b.align[j] }}>{cell(c, j, r.line, r.cells, `${k}-${ri}-${j}`, ri)}</td>; })}
              </tr>
            ))}</tbody>
          </table>
        </div>
      );
    }
    case 'embed': return ctx.embed(parseLinks(b.text)[0]!, k);
    case 'quote':
      return (
        <blockquote className="m-0 rounded-control bg-surface-raised p-[var(--space-md)] flex flex-col gap-[var(--space-xs)]" style={{ borderLeft: '3px solid var(--accent)' }}>
          {b.title && <p className="m-0 font-[number:var(--weight-medium)]">{inline(b.title, ctx, `${k}t`)}</p>}
          {b.lines.length > 0 && <p className="m-0">{withBreaks(b.lines.join('\n'), ctx, k)}</p>}
        </blockquote>
      );
  }
}

const INTERACTIVE = 'a, button, input, textarea, select, label, summary';

export function Markdown({ source: saved, ctx, onEdit: save, title }: { source: string; ctx: MdContext; onEdit?: (body: string) => void; title?: string }) {
  // Show an edit at once while it saves; the saved text replaces it when the page reloads.
  const [optimistic, setOptimistic] = useState<string | null>(null);
  useEffect(() => setOptimistic(null), [saved]);
  const source = optimistic ?? saved;
  const onEdit = save ? (body: string) => { setOptimistic(body); save(body); } : undefined;
  // What was opened for editing: the page text at that moment and the block's own lines. If the
  // page changes underneath (another window), the edit goes back to the same block only when that
  // block is still there, unchanged and unique; otherwise Dan's text is kept and he chooses.
  const [editing, setEditing] = useState<{ base: string; at: number | 'new'; original: string; unique: boolean } | null>(null);
  const [draft, setDraft] = useState('');
  const [imgErr, setImgErr] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  let list = blocks(source);
  // A note that starts with its own title (# Caro-Kann Defence) doesn't repeat it under the page heading.
  const first = list[0];
  const hidden = title && first?.k === 'h' && first.level === 1 && sameTitle(first.text, title) ? first : null;
  if (hidden) list = list.slice(1);
  const lines = splitLines(source);
  const textOf = (i: number) => lines.slice(list[i]!.start, list[i]!.end).join('\n');
  // Where the open edit belongs in the page as it is now: a block index, 'new', or -1 if it can't be placed.
  const where: number | 'new' | -1 | null = !editing ? null : editing.at === 'new' ? 'new'
    : editing.base === source ? editing.at
    // Relocated only when the block was unique in the page as it was opened and is unique now:
    // with an identical twin, a changed first copy could send the edit to the other one.
    : !editing.unique ? -1
    : (() => { const hits = list.map((_, i) => i).filter((i) => textOf(i) === editing.original); return hits.length === 1 ? hits[0]! : -1; })();

  const open = (i: number | 'new') => {
    const original = i === 'new' ? '' : textOf(i);
    setDraft(original);
    const unique = i === 'new' || list.filter((_, j) => textOf(j) === original).length === 1;
    setEditing({ base: source, at: i, original, unique });
  };
  const commit = () => {
    if (!editing || !onEdit || where === -1) return;
    let next = source;
    if (where === 'new') { if (draft.trim()) next = `${source.replace(/\s+$/, '')}${source.trim() ? '\n\n' : ''}${draft}\n`; }
    else if (where !== null) { const b = list[where]!; next = replaceLines(source, b.start, b.end, draft); }
    setEditing(null);
    if (next !== source) onEdit(next);
  };
  const addAtEnd = () => {
    if (!onEdit) return;
    setEditing(null);
    if (draft.trim()) onEdit(`${source.replace(/\s+$/, '')}${source.trim() ? '\n\n' : ''}${draft}\n`);
  };
  const keys = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Escape') { e.preventDefault(); setEditing(null); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && where !== -1) { e.preventDefault(); commit(); }
  };
  // Paste or drop images into the open block: stored, then embedded where the caret is.
  const files = ctx.attach && onEdit ? async (list: File[], at: number, el: HTMLTextAreaElement) => {
    const r = await attachAll(ctx.attach!, list);
    setImgErr(r.errors.length ? r.errors.join(' ') : null);
    if (!r.text) return;
    const v = el.value, ins = `${at > 0 && v[at - 1] !== '\n' ? '\n' : ''}${r.text}\n`;
    setDraft(v.slice(0, at) + ins + v.slice(at));
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(at + ins.length, at + ins.length); });
  } : undefined;
  const addImages = async (list: File[]) => {
    if (!ctx.attach || !onEdit || !list.length) return;
    const r = await attachAll(ctx.attach, list);
    setImgErr(r.errors.length ? r.errors.join(' ') : null);
    if (r.text) onEdit(`${source.replace(/\s+$/, '')}${source.trim() ? '\n\n' : ''}${r.text}\n`);
  };
  const click = (i: number) => (e: MouseEvent) => { if (onEdit && !(e.target as HTMLElement).closest(INTERACTIVE)) open(i); };

  return (
    <div className="md flex flex-col gap-[var(--space-md)]">
      {where === -1 && (
        <div role="alert" className="rounded-control border border-warning p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
          <p className="m-0">This page changed in another window, so Euly can’t be sure which block your edit belongs to. Your text is kept here: add it at the end, or copy it into the right place yourself.</p>
          <BlockEditor value={draft} onChange={setDraft} onBlur={() => {}} onKeyDown={keys} />
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <button type="button" className="md-add" onClick={addAtEnd}>Add my text at the end of the page</button>
            <button type="button" className="md-add" onClick={() => setEditing(null)}>Discard my text</button>
          </div>
        </div>
      )}
      {list.map((b, i) => (where === i ? (
        <BlockEditor key={`e${i}`} value={draft} onChange={setDraft} onBlur={commit} onKeyDown={keys} onFiles={files} />
      ) : (
        <div key={`b${i}`} onClick={click(i)} className={onEdit ? 'md-block' : undefined}
          {...(onEdit ? { tabIndex: 0, onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' && e.target === e.currentTarget) { e.preventDefault(); open(i); } } } : {})}>
          {renderBlock(b, ctx, `b${i}`, source, onEdit ? { line: (line) => onEdit(toggleCheckbox(source, line)), cell: (line, col) => onEdit(toggleCell(source, line, col)) } : undefined)}
        </div>
      )))}
      {onEdit && (where === 'new' ? (
        <BlockEditor value={draft} onChange={setDraft} onBlur={commit} onKeyDown={keys} onFiles={files} />
      ) : (
        <div className="flex flex-wrap gap-[var(--space-sm)]"
          onDragOver={ctx.attach ? (e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); } : undefined}
          onDrop={ctx.attach ? (e) => { const f = imageFiles(e.dataTransfer); if (f.length) { e.preventDefault(); void addImages(f); } } : undefined}>
          <button type="button" className="md-add flex-1" onClick={() => open('new')}>{list.length ? 'Click to add text' : 'This page is empty. Click to write.'}</button>
          {ctx.attach && (
            <>
              <button type="button" className="md-add" onClick={() => picker.current?.click()}>Add image</button>
              <input ref={picker} type="file" accept="image/*" multiple className="sr-only" aria-label="Choose images to add" tabIndex={-1}
                onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void addImages(f); }} />
            </>
          )}
        </div>
      ))}
      {imgErr && <p role="alert" className="m-0 text-warning">{imgErr}</p>}
    </div>
  );
}

type OnFiles = ((files: File[], at: number, el: HTMLTextAreaElement) => Promise<void>) | undefined;
function BlockEditor({ value, onChange, onBlur, onKeyDown, onFiles }: { value: string; onChange: (v: string) => void; onBlur: () => void; onKeyDown: (e: KeyboardEvent<HTMLTextAreaElement>) => void; onFiles?: OnFiles }) {
  // While an image is being saved, leaving the box must not close it (the embed lands in the draft).
  const busy = useRef(false);
  const take = (list: File[], el: HTMLTextAreaElement, at: number) => { busy.current = true; void onFiles!(list, at, el).finally(() => { busy.current = false; }); };
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const t = ref.current!;
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  }, []);
  useEffect(() => { const t = ref.current!; t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; }, [value]);
  return (
    <textarea ref={ref} aria-label="Edit text (Markdown). Click away to save, Escape to cancel." value={value} onChange={(e) => onChange(e.target.value)} onBlur={() => { if (!busy.current) onBlur(); }} onKeyDown={onKeyDown}
      onPaste={onFiles ? (e) => { const f = imageFiles(e.clipboardData); if (f.length) { e.preventDefault(); take(f, e.currentTarget, e.currentTarget.selectionStart); } } : undefined}
      onDrop={onFiles ? (e) => { const f = imageFiles(e.dataTransfer); if (f.length) { e.preventDefault(); take(f, e.currentTarget, e.currentTarget.selectionStart); } } : undefined}
      className="w-full rounded-control border border-accent bg-canvas text-text p-[var(--space-sm)] font-mono text-[length:var(--size-body)] resize-none" />
  );
}

/** Label of an embed that isn't an Athena item (attachments, plugin embeds). */
export const embedText = (l: WikiLink) => (l.target.startsWith('athena:') ? null : l.alias ?? l.target);
