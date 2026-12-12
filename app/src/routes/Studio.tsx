// Forge studio v2 (design/screens/forge-studio-v2.md): sections and linked pages beside one
// reading pane, a quick switcher, a studio graph with an equivalent connections list, daily
// practice pages derived from Sanctuary, Athena embeds and wikilinks with backlinks.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  PAGE_TYPE_LABEL, PRACTICE_SECTION, TYPE_LABEL, athenaEmbed, athenaId, backlinks, learningDayStart, linkGraph, linkLabel, londonDate, nextLearningDayStart,
  pageTags, pagesFrom, resolveTarget, sectionForFolder, skillStatuses, spaceFor, SKILL_LABEL, titleTaken, type PageType, type WikiLink, baseName, embedSize, isImageName
} from '@euly/shared';
import {
  addSection, createPage, dayPractice, ensureDaily, listItems, listPages, listSections, retirePage, savePage, seedStarterPages, studioEvidence,
  type Item, type Page, type Studio, type StudioSection
} from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { Markdown, attachAll, embedText, imageFiles, type MdContext } from '../ui/Markdown';
import { attachImage, imageEmbed, useMediaUrl } from '../files/media';
import { duration, time } from '../ui/format';
import { StudioImport } from './StudioImport';

// ---------- navigation (hash: #/forge?studio=<id>&view=<view>) ----------

export type View = 'home' | 'graph' | 'import' | `page:${string}` | `tag:${string}` | `section:${string}` | 'today';
const params = () => new URLSearchParams(location.hash.split('?')[1] ?? '');
export const studioHref = (studioId: string, view: View = 'home', extra: Record<string, string> = {}) =>
  `#/forge?${new URLSearchParams({ studio: studioId, ...(view === 'home' ? {} : { view }), ...extra }).toString()}`;
export function useStudioView(): { studioId: string | null; view: View; from: string | null } {
  const read = () => { const p = params(); return { studioId: p.get('studio'), view: (p.get('view') ?? 'home') as View, from: p.get('from') }; };
  const [v, setV] = useState(read);
  useEffect(() => {
    const on = () => setV(read());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return v;
}
const go = (href: string) => { if (location.hash !== href) location.hash = href; };

const RECENT = (studioId: string) => `euly-forge-recent:${studioId}`;
const recent = (studioId: string): string[] => JSON.parse(sessionStorage.getItem(RECENT(studioId)) ?? '[]') as string[];
function pushRecent(studioId: string, pageId: string) {
  sessionStorage.setItem(RECENT(studioId), JSON.stringify([pageId, ...recent(studioId).filter((x) => x !== pageId)].slice(0, 8)));
  localStorage.setItem(`euly-forge-last:${studioId}`, pageId);
}

/** Reading position per view, restored when Back returns to it. */
function useScrollMemory(key: string) {
  useEffect(() => {
    const y = Number(sessionStorage.getItem(`euly-scroll:${key}`) ?? 0);
    requestAnimationFrame(() => window.scrollTo(0, y));
    const save = () => sessionStorage.setItem(`euly-scroll:${key}`, String(window.scrollY));
    addEventListener('scroll', save, { passive: true });
    return () => { save(); removeEventListener('scroll', save); };
  }, [key]);
}

// ---------- the space ----------

export function StudioSpace({ studio, header, home }: { studio: Studio; header: ReactNode; home: ReactNode }) {
  const { view, from } = useStudioView();
  const pages = useLive(() => listPages(studio.id), [studio.id]);
  const sections = useLive(() => listSections(studio), [studio.id]);
  const [sheet, setSheet] = useState<'nav' | 'find' | null>(null);
  const findBtn = useRef<HTMLButtonElement>(null);
  useScrollMemory(`${studio.id}:${view}`);
  const now = useNow(60_000);
  const today = londonDate(learningDayStart(now));

  useEffect(() => {
    if (view !== 'today') return;
    void ensureDaily(studio, today).then((id) => go(studioHref(studio.id, `page:${id}`)));
  }, [view, studio, today]);

  const list = pages.data ?? [];
  const secs = sections.data ?? [];
  const current = view.startsWith('page:') ? list.find((p) => p.id === view.slice(5)) ?? null : null;
  const openSection = current?.section ?? (view.startsWith('section:') ? view.slice(8) : null);

  const nav = <StudioNav studio={studio} pages={list} sections={secs} view={view} open={openSection} onPick={() => setSheet(null)} />;
  let pane: ReactNode;
  if (!pages.data || !sections.data) pane = <p className="text-text-muted">Loading pages…</p>;
  else if (view === 'graph') pane = <StudioGraph studio={studio} pages={list} sections={secs} />;
  else if (view === 'import') pane = <StudioImport studio={studio} pages={list} sections={secs} />;
  else if (view === 'today') pane = <p className="text-text-muted">Opening today's practice…</p>;
  else if (view.startsWith('tag:')) pane = <TagView studio={studio} tag={view.slice(4)} pages={list} sections={secs} />;
  else if (view.startsWith('section:')) pane = <SectionView studio={studio} section={secs.find((s) => s.key === view.slice(8)) ?? null} pages={list} sections={secs} />;
  else if (view.startsWith('page:')) pane = current ? <PageView key={current.id} studio={studio} page={current} pages={list} sections={secs} from={from} /> : <Alert tone="warning">This page was retired or doesn't exist. <a href={studioHref(studio.id)}>Studio home</a></Alert>;
  else pane = <StudioLanding studio={studio} pages={list} sections={secs} home={home} />;

  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      {header}
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button className="xl:hidden" onClick={() => setSheet('nav')}>Studio pages</Button>
        <Button ref={findBtn} onClick={() => setSheet('find')}>Find page</Button>
        <a className="btn-link" href={studioHref(studio.id, 'graph')}>Studio graph</a>
        <a className="btn-link" href={studioHref(studio.id, 'import')}>Import Markdown</a>
      </div>
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-[minmax(12rem,16rem)_minmax(0,1fr)]">
        <aside className="hidden xl:block">{nav}</aside>
        <div className="min-w-0">{pane}</div>
      </div>
      <Sheet open={sheet === 'nav'} title="Studio pages" onClose={() => setSheet(null)}>{nav}</Sheet>
      <Sheet open={sheet === 'find'} title="Find page" onClose={() => { setSheet(null); findBtn.current?.focus(); }}>
        <FindPage studio={studio} pages={list} sections={secs} onPick={() => setSheet(null)} />
      </Sheet>
    </div>
  );
}

/** A modal side sheet (native <dialog>: focus is kept inside, Escape closes). */
export function Sheet({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      d.showModal();
      // Initial focus goes to the first field (the query in Find page), not the Close button.
      d.querySelector<HTMLElement>('input, select, textarea')?.focus();
    }
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} aria-label={title} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className="m-0 ml-auto h-full max-h-none w-[min(100vw,28rem)] bg-surface text-text border-0 p-[var(--space-lg)]" style={{ boxShadow: 'var(--shadow-overlay)' }}>
      {open && (
        <div className="flex flex-col gap-[var(--space-md)]">
          <div className="flex items-center justify-between gap-[var(--space-md)]">
            <h2 className="m-0 text-[length:var(--size-section)]">{title}</h2>
            <Button onClick={onClose}>Close</Button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

function StudioNav({ studio, pages, sections, view, open, onPick }: { studio: Studio; pages: Page[]; sections: StudioSection[]; view: View; open: string | null; onPick: () => void }) {
  const [expanded, setExpanded] = useState<string | null>(open);
  useEffect(() => setExpanded(open), [open]);
  const link = (href: string, label: ReactNode, current: boolean, key?: string) => (
    <a key={key} href={href} onClick={onPick} aria-current={current ? 'page' : undefined}
      className={`flex items-center min-h-[var(--layout-target)] px-[var(--space-sm)] rounded-control no-underline ${current ? 'bg-surface-raised text-text border-l-2 border-accent' : 'text-text-muted hover:text-text'}`}>
      {label}{current && <span className="sr-only"> (current page)</span>}
    </a>
  );
  return (
    <nav aria-label="Studio pages" className="flex flex-col gap-[var(--space-xs)]">
      {link(studioHref(studio.id), 'Studio home', view === 'home')}
      {link(studioHref(studio.id, 'today'), "Today's practice", false)}
      {sections.map((s) => {
        const mine = pages.filter((p) => p.section === s.key);
        const isOpen = expanded === s.key;
        return (
          <div key={s.key} className="flex flex-col">
            <button type="button" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : s.key)}
              className="flex items-center justify-between min-h-[var(--layout-target)] px-[var(--space-sm)] bg-transparent border-0 text-text cursor-pointer text-left font-[number:var(--weight-medium)]">
              <span>{s.name}</span><span className="text-text-muted text-[length:var(--size-caption)]">{mine.length ? <>{mine.length}<span className="sr-only"> page{mine.length === 1 ? '' : 's'}</span></> : <span className="sr-only">empty</span>}</span>
            </button>
            {isOpen && (
              <div className="pl-[var(--space-md)] flex flex-col">
                {link(studioHref(studio.id, `section:${s.key}`), <span className="text-[length:var(--size-caption)]">All in {s.name}</span>, view === `section:${s.key}`)}
                {(s.key === PRACTICE_SECTION.key ? [...mine].sort((a, b) => (b.day ?? '').localeCompare(a.day ?? '')).slice(0, 14) : mine).map((p) => link(studioHref(studio.id, `page:${p.id}`), p.title, view === `page:${p.id}`, p.id))}
              </div>
            )}
          </div>
        );
      })}
    </nav>
  );
}

// ---------- landing, section and tag views ----------

function StudioLanding({ studio, pages, sections, home }: { studio: Studio; pages: Page[]; sections: StudioSection[]; home: ReactNode }) {
  const last = pages.find((p) => p.id === localStorage.getItem(`euly-forge-last:${studio.id}`));
  const [seeded, setSeeded] = useState<string | null>(null);
  const writable = pages.filter((p) => p.section !== PRACTICE_SECTION.key);
  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      <div className="grid gap-[var(--space-xl)] md:grid-cols-2">
        <Panel title="Today's practice">
          <p className="m-0 text-text-muted">One note for this learning day (from 04:00), with the sessions Sanctuary credited to this studio.</p>
          <a href={studioHref(studio.id, 'today')} className="btn-link self-start">Open today's practice</a>
        </Panel>
        <Panel title="Last opened page">
          {last ? <a href={studioHref(studio.id, `page:${last.id}`)}>{last.title}</a> : <p className="m-0 text-text-muted">Nothing opened yet.</p>}
        </Panel>
      </div>
      <Panel title="Sections" actions={<AddSection studio={studio} />}>
        {writable.length === 0 && (
          <Alert tone="warning">
            This studio has no pages yet.{' '}
            <Button onClick={async () => { const n = await seedStarterPages(studio); setSeeded(n ? `Added ${n} starter page${n === 1 ? '' : 's'}.` : 'No template pages to add.'); }}>Add starter pages</Button>{' '}
            <a href={studioHref(studio.id, 'import')}>Import Markdown</a>
          </Alert>
        )}
        {seeded && <p role="status" className="m-0">{seeded}</p>}
        <ul className="m-0 p-0 list-none grid gap-[var(--space-sm)] sm:grid-cols-2">
          {sections.map((s) => (
            <li key={s.key}><a href={studioHref(studio.id, `section:${s.key}`)} className="flex min-h-[var(--layout-target)] items-center">{s.name}</a>
              <span className="text-text-muted text-[length:var(--size-caption)]">{(() => { const n = pages.filter((p) => p.section === s.key).length; return `${n} page${n === 1 ? '' : 's'}`; })()} · {PAGE_TYPE_LABEL[s.type]}</span></li>
          ))}
        </ul>
      </Panel>
      {home}
    </div>
  );
}

function AddSection({ studio }: { studio: Studio }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  if (!open) return <Button onClick={() => setOpen(true)}>Add section</Button>;
  return (
    <form className="flex flex-wrap gap-[var(--space-sm)] items-end" onSubmit={async (e) => { e.preventDefault(); if (!name.trim()) return; await addSection(studio, name, 'page'); setName(''); setOpen(false); }}>
      <Field label="Section name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
      <Button variant="primary" type="submit">Add</Button><Button onClick={() => setOpen(false)}>Cancel</Button>
    </form>
  );
}

function SectionView({ studio, section, pages, sections }: { studio: Studio; section: StudioSection | null; pages: Page[]; sections: StudioSection[] }) {
  const [adding, setAdding] = useState(false);
  if (!section) return <Alert tone="warning">That section doesn't exist.</Alert>;
  const mine = pages.filter((p) => p.section === section.key);
  if (adding) return <AddPage studio={studio} sections={sections} pages={pages} section={section.key} onCancel={() => setAdding(false)} />;
  return (
    <Panel title={section.name} actions={section.key !== PRACTICE_SECTION.key && <Button variant="primary" onClick={() => setAdding(true)}>Add page</Button>}>
      {mine.length === 0 ? <p className="m-0 text-text-muted">No pages in {section.name} yet.{section.key !== PRACTICE_SECTION.key && ' Add page starts a ' + PAGE_TYPE_LABEL[section.type].toLowerCase() + '.'}</p> : (
        <ul className="m-0 p-0 list-none flex flex-col">
          {mine.map((p) => <li key={p.id}><a href={studioHref(studio.id, `page:${p.id}`)} className="flex min-h-[var(--layout-target)] items-center gap-[var(--space-sm)]">{p.title}<span className="text-text-muted text-[length:var(--size-caption)]">· {PAGE_TYPE_LABEL[p.type]}</span></a></li>)}
        </ul>
      )}
    </Panel>
  );
}

function TagView({ studio, tag, pages, sections }: { studio: Studio; tag: string; pages: Page[]; sections: StudioSection[] }) {
  const hits = pages.filter((p) => pageTags(p).includes(tag));
  return (
    <Panel title={`Tag #${tag}`} description={`${hits.length} page${hits.length === 1 ? '' : 's'} in ${studio.name}`}>
      <ul className="m-0 p-0 list-none flex flex-col">
        {hits.map((p) => <li key={p.id}><a href={studioHref(studio.id, `page:${p.id}`)} className="flex min-h-[var(--layout-target)] items-center gap-[var(--space-sm)]">{p.title}<span className="text-text-muted text-[length:var(--size-caption)]">· {sections.find((s) => s.key === p.section)?.name} · {PAGE_TYPE_LABEL[p.type]}</span></a></li>)}
      </ul>
    </Panel>
  );
}

// ---------- quick switcher ----------

function FindPage({ studio, pages, sections, onPick }: { studio: Studio; pages: Page[]; sections: StudioSection[]; onPick: () => void }) {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase().replace(/^#/, '');
  const results = t
    ? pages.filter((p) => p.title.toLowerCase().includes(t) || p.aliases.some((a) => a.toLowerCase().includes(t))).slice(0, 30)
    : recent(studio.id).map((id) => pages.find((p) => p.id === id)).filter((p): p is Page => !!p);
  const open = (p: Page) => { onPick(); go(studioHref(studio.id, `page:${p.id}`)); };
  return (
    <div className="flex flex-col gap-[var(--space-sm)]">
      <Field label="Search page titles">
        <input className={inputClass} value={q} autoFocus onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && results[0]) { e.preventDefault(); open(results[0]); } }} />
      </Field>
      <p role="status" className="m-0 text-text-muted text-[length:var(--size-caption)]">{t ? `${results.length} match${results.length === 1 ? '' : 'es'}` : 'Recent pages'}</p>
      <ul className="m-0 p-0 list-none flex flex-col">
        {results.map((p) => (
          <li key={p.id}><a href={studioHref(studio.id, `page:${p.id}`)} onClick={onPick} className="flex flex-col justify-center min-h-[var(--layout-target)]">
            <span>{p.title}</span><span className="text-text-muted text-[length:var(--size-caption)]">{sections.find((s) => s.key === p.section)?.name} · {PAGE_TYPE_LABEL[p.type]}</span>
          </a></li>
        ))}
      </ul>
    </div>
  );
}

// ---------- page ----------

const DRAFT = (id: string) => `euly-forge-draft:${id}`;
type Draft = { title: string; section: string; type: PageType; aliases: string; tags: string; body: string };
const draftOf = (p: Page): Draft => ({ title: p.title, section: p.section, type: p.type, aliases: p.aliases.join(', '), tags: p.tags.join(', '), body: p.body });
const splitList = (s: string) => s.split(',').map((x) => x.trim().replace(/^#/, '')).filter(Boolean);

function PageView({ studio, page, pages, sections, from }: { studio: Studio; page: Page; pages: Page[]; sections: StudioSection[]; from: string | null }) {
  const stored = sessionStorage.getItem(DRAFT(page.id));
  const [editing, setEditing] = useState(!!stored);
  const [retiring, setRetiring] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const items = useLive(listItems);
  useEffect(() => { pushRecent(studio.id, page.id); }, [studio.id, page.id]);
  useEffect(() => {
    if (from) {
      const a = document.querySelector<HTMLElement>(`[data-target="${CSS.escape(from)}"]`);
      if (a) { a.scrollIntoView({ block: 'center' }); a.focus(); return; }
    }
    heading.current?.focus();
  }, [page.id, from]);
  const back = useMemo(() => backlinks(page.id, pages), [page.id, pages]);
  const section = sections.find((s) => s.key === page.section);
  const ctx = useMdContext(studio, page, pages, items.data ?? null);
  const [clash, setClash] = useState<{ mine: string } | null>(null);
  const [saveErr, setSaveErr] = useState<string | null>(null);
  // Live editing saves one block at a time against the version on screen (guarded, as in the editor).
  // Saves run one after another, each against the version this window wrote last, so two quick
  // edits in a row never look like an edit from another window.
  const mine = useRef<{ updatedAt: number; body: string } | null>(null);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const [pending, setPending] = useState(0);
  const [savedOnce, setSavedOnce] = useState(false);
  function saveBody(body: string) {
    setSaveErr(null);
    setPending((n) => n + 1);
    queue.current = queue.current.then(async () => {
      const own = mine.current && mine.current.updatedAt > page.updatedAt ? mine.current : null;
      const base = own ? { ...page, updatedAt: own.updatedAt, body: own.body } : page;
      const r = await savePage(base, { title: page.title, section: page.section, type: page.type, aliases: page.aliases, tags: page.tags, body });
      if (r.ok) { if (r.updatedAt) mine.current = { updatedAt: r.updatedAt, body }; setSavedOnce(true); }
      else if (r.current) setClash({ mine: body }); else setSaveErr(r.reason);
    }).catch((e: Error) => setSaveErr(`Not saved: ${e.message}`)).finally(() => setPending((n) => n - 1));
    return queue.current;
  }

  if (editing) return <PageEditor studio={studio} page={page} pages={pages} sections={sections} items={items.data ?? []} onDone={() => setEditing(false)} />;
  return (
    <article className="flex flex-col gap-[var(--space-lg)]">
      <header className="flex flex-wrap items-start justify-between gap-[var(--space-md)]">
        <div>
          <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{section?.name ?? page.section} · {PAGE_TYPE_LABEL[page.type]}</p>
          <h2 ref={heading} tabIndex={-1} className="m-0">{page.title}</h2>
          {page.aliases.length > 0 && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Also called {page.aliases.join(', ')}</p>}
        </div>
        <div className="flex flex-wrap gap-[var(--space-sm)]">
          <Button onClick={() => setEditing(true)}>Page details</Button>
          {page.type !== 'daily' && <Button onClick={() => setRetiring(true)}>Retire page</Button>}
        </div>
      </header>
      {retiring && <RetirePage page={page} pages={pages} back={back} onCancel={() => setRetiring(false)} onDone={() => go(studioHref(studio.id, `section:${page.section}`))} />}
      {page.type === 'daily' && page.day && <DailySessions studio={studio} day={page.day} />}
      {page.type === 'roadmap' && <DefinitionRoadmap studio={studio} />}
      <Markdown key={clash ? "clash" : "live"} source={page.body} ctx={ctx} title={page.title} onEdit={saveBody} />
      <p role="status" className="m-0 min-h-[1.25em] text-text-muted text-[length:var(--size-caption)]">{pending ? 'Saving…' : savedOnce ? 'All changes saved' : ''}</p>
      {clash && (
        <Panel title="This page changed in another window">
          <p className="m-0">Your edit wasn't saved over it. Choose which text to keep.</p>
          <div className="grid gap-[var(--space-md)] md:grid-cols-2">
            <div><p className="m-0 font-[number:var(--weight-medium)]">Your edit</p><pre className="whitespace-pre-wrap m-0">{clash.mine}</pre></div>
            <div><p className="m-0 font-[number:var(--weight-medium)]">Saved version</p><pre className="whitespace-pre-wrap m-0">{page.body}</pre></div>
          </div>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button variant="primary" onClick={() => { const mine = clash.mine; setClash(null); void saveBody(mine); }}>Keep my edit</Button>
            <Button onClick={() => setClash(null)}>Keep the saved version</Button>
          </div>
        </Panel>
      )}
      {saveErr && <Alert>{saveErr}</Alert>}
      <Panel title="Linked from">
        {back.length === 0 ? <p className="m-0 text-text-muted">No backlinks yet.</p> : (
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
            {back.map((b) => {
              const src = pages.find((p) => p.id === b.sourceId)!;
              return (
                <li key={b.sourceId} className="flex flex-col">
                  <a href={studioHref(studio.id, `page:${src.id}`, { from: page.id })} className="flex items-center min-h-[var(--layout-target)]">{src.title}</a>
                  <span className="text-text-muted text-[length:var(--size-caption)]">{sections.find((s) => s.key === src.section)?.name} · {PAGE_TYPE_LABEL[src.type]} · “{b.excerpt}”</span>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </article>
  );
}

function useMdContext(studio: Studio, page: Page, pages: Page[], items: Item[] | null): MdContext {
  const [choosing, setChoosing] = useState<string | null>(null);
  return {
    link: (l, key) => {
      const r = resolveTarget(l.target, pages);
      if (r.kind === 'page') {
        return <a key={key} data-target={r.id} href={studioHref(studio.id, `page:${r.id}`)} className="wikilink">{linkLabel(l)}</a>;
      }
      return choosing === `${key}` ? (
        <BrokenLink key={key} studio={studio} page={page} pages={pages} link={l} onClose={() => setChoosing(null)} />
      ) : (
        <span key={key} className="inline-flex flex-wrap items-center gap-[var(--space-xs)]">
          <span className="text-text-muted underline decoration-dotted">{linkLabel(l)}</span>
          <button type="button" className="btn-inline" onClick={() => setChoosing(key)} aria-label={`Choose target for ${linkLabel(l)}`}>{r.kind === 'ambiguous' ? 'Choose target (more than one match)' : 'Choose target'}</button>
        </span>
      );
    },
    embed: (l, key) => <Embed key={key} link={l} items={items} />,
    attach,
    // Dataview `LIST FROM "folder"`: notes imported from that folder, plus pages made in Euly in
    // the section that folder maps to (the Game Log for Games/). Index pages and this page are left out.
    pagesFrom: (from, newestFirst, key) => {
      const sec = sectionForFolder(spaceFor(studio.template), from);
      const found = new Map<string, Page>();
      for (const p of pagesFrom(from, pages)) found.set(p.id, p);
      if (sec) for (const p of pages) if (p.section === sec && p.type !== 'index' && p.type !== 'daily') found.set(p.id, p);
      found.delete(page.id);
      const list = [...found.values()].sort((a, b) => (newestFirst ? b.createdAt - a.createdAt : a.title.localeCompare(b.title)));
      const name = from.split('/').filter(Boolean).pop() ?? from;
      if (!list.length) return <p key={key} className="m-0 md-plugin">No pages here yet. Pages you add to this section, or import from your “{name}” folder, are listed here automatically.</p>;
      return (
        <ul key={key} className="m-0 pl-[var(--space-lg)] flex flex-col gap-[var(--space-xs)]" aria-label={`Pages from ${name}`}>
          {list.map((p) => <li key={p.id}><a className="wikilink" href={studioHref(studio.id, `page:${p.id}`)}>{p.title}</a></li>)}
        </ul>
      );
    }
  };
}

/** Store an image for a page and give back its embed. */
const attach: NonNullable<MdContext['attach']> = async (file) => {
  const r = await attachImage(file);
  return r.ok ? { ok: true, text: imageEmbed(r.name) } : r;
};

function PageImage({ link }: { link: WikiLink }) {
  const name = baseName(link.target);
  const url = useMediaUrl(name);
  const { width, alt } = embedSize(link.alias);
  if (url === undefined) return <span className="text-text-muted">Loading image…</span>;
  if (url === null) return <span className="text-text-muted">Image “{name}” isn't in Euly yet. Import it with your notes, or paste it again.</span>;
  return <img src={url} alt={alt ?? name} loading="lazy" className="md-img block max-w-full h-auto rounded-control" style={width ? { width: `min(100%, ${width}px)` } : undefined} />;
}

function Embed({ link, items }: { link: WikiLink; items: Item[] | null }) {
  if (isImageName(baseName(link.target))) return <PageImage link={link} />;
  const id = athenaId(link);
  if (!id) return <span className="text-text-muted">Embedded file “{embedText(link)}” (not supported yet; kept as written)</span>;
  if (!items) return <span className="text-text-muted">Loading {link.alias ?? 'resource'}…</span>;
  const it = items.find((i) => i.id === id);
  if (!it) return <Alert tone="warning">{link.alias ?? 'Athena resource'} · Source unavailable. It may have been deleted in Athena. Edit the page to reconnect or remove it.</Alert>;
  return (
    <aside aria-label={`Resource: ${it.title}`} className="rounded-control border border-border p-[var(--space-md)] flex flex-col gap-[var(--space-xs)]">
      <span className="font-[number:var(--weight-medium)]">{it.title}</span>
      <span className="text-text-muted text-[length:var(--size-caption)]">{TYPE_LABEL[it.type]}{it.author ? ` · ${it.author}` : ''}{it.url ? ` · ${(() => { try { return new URL(it.url).hostname; } catch { return it.url; } })()}` : ''}{it.fileRef ? ` · ${it.fileRef}` : ''}</span>
      <a href={`#/athena?item=${it.id}`} className="self-start inline-flex items-center min-h-[var(--layout-target)]">Open in Athena</a>
    </aside>
  );
}

function BrokenLink({ studio, page, pages, link, onClose }: { studio: Studio; page: Page; pages: Page[]; link: WikiLink; onClose: () => void }) {
  const [pick, setPick] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const section = page.section === PRACTICE_SECTION.key ? (pages.find((p) => p.section !== PRACTICE_SECTION.key)?.section ?? page.section) : page.section;
  async function create() {
    const r = await createPage(studio, { section, type: 'page', title: link.target, body: '' });
    if (!r.ok) setErr(r.reason); else go(studioHref(studio.id, `page:${r.id}`));
  }
  async function choose() {
    const target = pages.find((p) => p.id === pick);
    if (!target) return;
    const replacement = `[[${target.title}${link.heading ? `#${link.heading}` : ''}|${link.alias ?? link.target}]]`;
    const r = await savePage(page, { ...page, body: page.body.replace(link.raw, replacement) });
    if (!r.ok) setErr(r.reason); else onClose();
  }
  return (
    <span className="inline-flex flex-col gap-[var(--space-xs)] rounded-control border border-border p-[var(--space-sm)]">
      <span>“{linkLabel(link)}” has no page.</span>
      <Button onClick={create}>Create page “{link.target}”</Button>
      <select aria-label="Choose existing page" className={inputClass} value={pick} onChange={(e) => setPick(e.target.value)}>
        <option value="">Choose existing…</option>
        {pages.filter((p) => p.id !== page.id).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
      </select>
      <span className="flex gap-[var(--space-sm)]"><Button variant="primary" disabled={!pick} onClick={choose}>Link to this page</Button><Button onClick={onClose}>Cancel</Button></span>
      {err && <Alert>{err}</Alert>}
    </span>
  );
}

function RetirePage({ page, pages, back, onCancel, onDone }: { page: Page; pages: Page[]; back: ReturnType<typeof backlinks>; onCancel: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<'leave' | 'redirect'>('leave');
  const [to, setTo] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel title={`Retire “${page.title}”?`}>
      {err && <Alert>{err}</Alert>}
      {back.length === 0 ? <p className="m-0">No pages link here.</p> : (
        <>
          <p className="m-0">{back.length} page{back.length === 1 ? ' links' : 's link'} here: {back.map((b) => pages.find((p) => p.id === b.sourceId)?.title).join(', ')}.</p>
          <fieldset className="flex flex-col gap-[var(--space-xs)] border-0 p-0 m-0">
            <legend className="sr-only">What happens to those links</legend>
            <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="radio" checked={mode === 'leave'} onChange={() => setMode('leave')} />Leave them as named links with no page</label>
            <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="radio" checked={mode === 'redirect'} onChange={() => setMode('redirect')} />Point them at another page</label>
          </fieldset>
          {mode === 'redirect' && (
            <select aria-label="Redirect links to" className={inputClass} value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">Choose a page…</option>
              {pages.filter((p) => p.id !== page.id).map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
            </select>
          )}
        </>
      )}
      <div className="flex gap-[var(--space-sm)]">
        <Button variant="primary" disabled={mode === 'redirect' && !to} onClick={async () => {
          if (await retirePage(page, mode === 'redirect' ? pages.find((p) => p.id === to) ?? null : null, pages)) onDone();
          else setErr('This page or a page that links here changed in another window. Nothing was retired. Check the list above and press Retire page again.');
        }}>Retire page</Button>
        <Button onClick={onCancel}>Cancel</Button>
      </div>
    </Panel>
  );
}

function DailySessions({ studio, day }: { studio: Studio; day: string }) {
  const start = learningDayStart(Date.parse(`${day}T12:00:00Z`));
  const end = nextLearningDayStart(start);
  const list = useLive(() => (studio.activityId ? dayPractice(studio.activityId, start, end) : Promise.resolve([])), [studio.activityId, start]);
  return (
    <Panel title="Sessions this learning day" description="From Sanctuary's credited time for this studio's activity, 04:00 to 04:00. Mentioning a session in your notes adds no minutes or XP.">
      {!list.data ? <p className="m-0 text-text-muted">Loading sessions…</p> : list.data.length === 0 ? <p className="m-0 text-text-muted">No practice recorded on this day.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
          {list.data.map((s) => (
            <li key={s.sessionId} className="flex flex-wrap gap-x-[var(--space-sm)]">
              <span>{time(s.from)}–{s.running ? 'now' : time(s.to)}</span>
              <span className="clock">{duration(s.creditedMs)}</span>
              {s.breakMs > 0 && <span className="text-text-muted">· break {duration(s.breakMs)} (not counted)</span>}
              {s.running && <span className="text-text-muted">· running, provisional</span>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function DefinitionRoadmap({ studio }: { studio: Studio }) {
  const ev = useLive(() => studioEvidence(studio), [studio.id, studio.defVersion]);
  const statuses = useMemo(() => skillStatuses(studio.def, ev.data?.current ?? []), [studio.def, ev.data]);
  return (
    <Panel title={`Definition roadmap · version ${studio.defVersion}`} description="Read from the published definition and evidence. Text on this page explains; it can't set a threshold or award a skill.">
      <ol className="m-0 pl-[var(--space-lg)] flex flex-col gap-[var(--space-sm)]">
        {studio.def.stages.map((st) => (
          <li key={st.key}><span className="font-[number:var(--weight-medium)]">{st.name}</span>
            <ul className="m-0 pl-[var(--space-lg)]">{st.skills.map((sk) => <li key={sk.key}>{sk.name} <span className="text-text-muted text-[length:var(--size-caption)]">· {SKILL_LABEL[statuses.get(sk.key) ?? 'blocked']}</span></li>)}</ul>
          </li>
        ))}
      </ol>
      <a href={studioHref(studio.id)} className="self-start">Record evidence on Studio home</a>
    </Panel>
  );
}

// ---------- add and edit ----------

function AddPage({ studio, sections, pages, section, onCancel }: { studio: Studio; sections: StudioSection[]; pages: Page[]; section: string; onCancel: () => void }) {
  const [title, setTitle] = useState('');
  const [sec, setSec] = useState(section);
  const [type, setType] = useState<PageType>(sections.find((s) => s.key === section)?.type ?? 'page');
  const [err, setErr] = useState<string | null>(null);
  const taken = title.trim() ? titleTaken(title, pages) : null;
  return (
    <Panel title="Add page">
      <form className="flex flex-col gap-[var(--space-md)]" onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim()) { setErr('Give the page a title.'); return; }
        const r = await createPage(studio, { section: sec, type, title, body: '' });
        if (!r.ok) setErr(r.reason); else { sessionStorage.setItem(DRAFT(r.id), JSON.stringify({ title: title.trim(), section: sec, type, aliases: '', tags: '', body: '' })); go(studioHref(studio.id, `page:${r.id}`)); }
      }}>
        <Field label="Title" error={taken ? `“${taken.title}” already uses that name.` : err}><input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} autoFocus /></Field>
        <SectionAndType sections={sections} section={sec} type={type} onSection={(k) => { setSec(k); setType(sections.find((s) => s.key === k)?.type ?? 'page'); }} onType={setType} />
        <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit" disabled={!!taken}>Create and edit</Button><Button onClick={onCancel}>Cancel</Button></div>
      </form>
    </Panel>
  );
}

function SectionAndType({ sections, section, type, onSection, onType }: { sections: StudioSection[]; section: string; type: PageType; onSection: (k: string) => void; onType: (t: PageType) => void }) {
  return (
    <div className="grid gap-[var(--space-md)] sm:grid-cols-2">
      <Field label="Section"><select className={inputClass} value={section} onChange={(e) => onSection(e.target.value)}>{sections.filter((s) => s.key !== PRACTICE_SECTION.key || section === PRACTICE_SECTION.key).map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</select></Field>
      <Field label="Page type"><select className={inputClass} value={type} onChange={(e) => onType(e.target.value as PageType)}>{(Object.keys(PAGE_TYPE_LABEL) as PageType[]).filter((t) => t !== 'daily' || type === 'daily').map((t) => <option key={t} value={t}>{PAGE_TYPE_LABEL[t]}</option>)}</select></Field>
    </div>
  );
}

function PageEditor({ studio, page, pages, sections, items, onDone }: { studio: Studio; page: Page; pages: Page[]; sections: StudioSection[]; items: Item[]; onDone: () => void }) {
  const stored = sessionStorage.getItem(DRAFT(page.id));
  const [base, setBase] = useState(page);
  const [d, setD] = useState<Draft>(() => (stored ? (JSON.parse(stored) as Draft) : draftOf(page)));
  const [tab, setTab] = useState<'edit' | 'preview'>('edit');
  const [err, setErr] = useState<string | null>(null);
  const [conflict, setConflict] = useState<Page | null>(null);
  const [embedding, setEmbedding] = useState(false);
  const [caret, setCaret] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const restored = useRef(!!stored && JSON.stringify(JSON.parse(stored)) !== JSON.stringify(draftOf(page)));
  const dirty = JSON.stringify(d) !== JSON.stringify(draftOf(base));
  useEffect(() => { if (dirty) sessionStorage.setItem(DRAFT(page.id), JSON.stringify(d)); else sessionStorage.removeItem(DRAFT(page.id)); }, [d, dirty, page.id]);

  const typing = /\[\[([^\]|#\n]*)$/.exec(d.body.slice(0, caret));
  const suggestions = typing ? pages.filter((p) => p.id !== page.id && (p.title.toLowerCase().includes(typing[1]!.toLowerCase()) || p.aliases.some((a) => a.toLowerCase().includes(typing[1]!.toLowerCase())))).slice(0, 6) : [];
  function insert(text: string, replaceFrom = caret) {
    const body = d.body.slice(0, replaceFrom) + text + d.body.slice(caret);
    setD({ ...d, body });
    const at = replaceFrom + text.length;
    requestAnimationFrame(() => { area.current?.focus(); area.current?.setSelectionRange(at, at); setCaret(at); });
  }
  const taken = titleTaken(d.title, pages, page.id);

  async function save(over: Page = base) {
    if (!d.title.trim()) { setErr('Give the page a title.'); return; }
    const r = await savePage(over, { title: d.title, section: d.section, type: d.type, aliases: splitList(d.aliases), tags: splitList(d.tags), body: d.body });
    if (r.ok) { sessionStorage.removeItem(DRAFT(page.id)); onDone(); return; }
    setErr(r.reason);
    if (r.current) setConflict(r.current);
  }
  const ctx: MdContext = {
    link: (l, k) => { const r = resolveTarget(l.target, pages); return r.kind === 'page' ? <span key={k} className="text-accent">{linkLabel(l)}</span> : <span key={k} className="text-text-muted underline decoration-dotted">{linkLabel(l)} (no page)</span>; },
    embed: (l, k) => <Embed key={k} link={l} items={items} />
  };
  const [imgErr, setImgErr] = useState<string | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  async function addImages(files: File[], at = caret) {
    if (!files.length) return;
    const r = await attachAll(attach, files);
    setImgErr(r.errors.length ? r.errors.join(' ') : null);
    if (r.text) { setCaret(at); insert(`${at > 0 && d.body[at - 1] !== '\n' ? '\n' : ''}${r.text}\n`, at); }
  }

  return (
    <form className="flex flex-col gap-[var(--space-md)]" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h2 className="m-0">Edit “{page.title}”</h2>
      {restored.current && <Alert tone="warning">Unsaved draft restored. Save it or Discard to go back to the saved page.</Alert>}
      <Field label="Title" error={taken ? `“${taken.title}” already uses that name.` : null}><input className={inputClass} value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} /></Field>
      {d.title.trim() !== page.title && !taken && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Renaming updates links to this page; links with their own wording keep it.</p>}
      <SectionAndType sections={sections} section={d.section} type={d.type} onSection={(k) => setD({ ...d, section: k })} onType={(t) => setD({ ...d, type: t })} />
      <div className="grid gap-[var(--space-md)] sm:grid-cols-2">
        <Field label="Aliases (comma separated)"><input className={inputClass} value={d.aliases} onChange={(e) => setD({ ...d, aliases: e.target.value })} /></Field>
      </div>
      <div role="tablist" aria-label="Editor" className="flex gap-[var(--space-sm)]">
        {(['edit', 'preview'] as const).map((t) => <button key={t} role="tab" type="button" aria-selected={tab === t} onClick={() => setTab(t)} className={`min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control border cursor-pointer text-text ${tab === t ? 'border-accent bg-surface-raised' : 'border-border bg-transparent'}`}>{t === 'edit' ? 'Edit' : 'Preview'}</button>)}
        <Button onClick={() => setEmbedding((v) => !v)}>Embed Athena resource</Button>
        <Button onClick={() => picker.current?.click()}>Add image</Button>
        <input ref={picker} type="file" accept="image/*" multiple className="sr-only" aria-label="Choose images to add" tabIndex={-1}
          onChange={(e) => { const f = Array.from(e.target.files ?? []); e.target.value = ''; void addImages(f); }} />
      </div>
      {imgErr && <Alert tone="warning">{imgErr}</Alert>}
      {embedding && <AthenaPicker items={items} onPick={(it) => { insert(`\n${athenaEmbed(it.id, it.title)}\n`); setEmbedding(false); }} onCancel={() => setEmbedding(false)} />}
      {tab === 'edit' ? (
        <>
          <Field label="Page text (Markdown)">
            <textarea ref={area} rows={18} className={`${inputClass} py-[var(--space-sm)] font-mono`} value={d.body}
              onChange={(e) => { setD({ ...d, body: e.target.value }); setCaret(e.target.selectionStart); }}
              onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
              onPaste={(e) => { const f = imageFiles(e.clipboardData); if (f.length) { e.preventDefault(); void addImages(f, e.currentTarget.selectionStart); } }}
              onDrop={(e) => { const f = imageFiles(e.dataTransfer); if (f.length) { e.preventDefault(); void addImages(f, e.currentTarget.selectionStart); } }} />
          </Field>
          <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Type [[ to link a page in this studio. [[Page|your words]] keeps your wording. Paste or drop an image to add it.</p>
          {typing && (
            <div aria-label="Link suggestions" role="group" className="flex flex-wrap gap-[var(--space-sm)]">
              {suggestions.length === 0 ? <span className="text-text-muted">No page matches “{typing[1]}”. Saving keeps it as a link with no page yet.</span> : suggestions.map((p) => (
                <Button key={p.id} onClick={() => insert(`${p.title}]]`, caret - typing[1]!.length)}>{p.title} · {sections.find((s) => s.key === p.section)?.name}</Button>
              ))}
            </div>
          )}
        </>
      ) : <div className="rounded-control border border-border p-[var(--space-md)]"><Markdown source={d.body} ctx={ctx} /></div>}
      {err && <Alert>{err}</Alert>}
      {conflict && (
        <Panel title="Saved in another window">
          <div className="grid gap-[var(--space-md)] md:grid-cols-2">
            <div><p className="m-0 font-[number:var(--weight-medium)]">Your draft</p><pre className="whitespace-pre-wrap m-0">{d.body}</pre></div>
            <div><p className="m-0 font-[number:var(--weight-medium)]">Saved version · {conflict.title}</p><pre className="whitespace-pre-wrap m-0">{conflict.body}</pre></div>
          </div>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button variant="primary" onClick={() => { setBase(conflict); setConflict(null); setErr(null); void save(conflict); }}>Keep my draft</Button>
            <Button onClick={() => { setBase(conflict); setD(draftOf(conflict)); setConflict(null); setErr(null); }}>Use the saved version</Button>
          </div>
        </Panel>
      )}
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button variant="primary" type="submit" disabled={!!taken || !!conflict}>Save</Button>
        <Button onClick={() => { sessionStorage.removeItem(DRAFT(page.id)); onDone(); }}>{dirty ? 'Discard' : 'Close'}</Button>
      </div>
    </form>
  );
}

function AthenaPicker({ items, onPick, onCancel }: { items: Item[]; onPick: (it: Item) => void; onCancel: () => void }) {
  const [q, setQ] = useState('');
  const hits = items.filter((i) => `${i.title} ${i.author} ${i.url}`.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 12);
  return (
    <div className="rounded-control border border-border p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
      <Field label="Search your Athena library"><input className={inputClass} value={q} onChange={(e) => setQ(e.target.value)} autoFocus /></Field>
      {items.length === 0 ? <p className="m-0 text-text-muted">Your library is empty. Add items in <a href="#/athena">Athena</a> first.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col">
          {hits.map((i) => <li key={i.id}><button type="button" className="btn-inline min-h-[var(--layout-target)] text-left" onClick={() => onPick(i)}>{i.title} · {TYPE_LABEL[i.type]}</button></li>)}
        </ul>
      )}
      <Button className="self-start" onClick={onCancel}>Cancel</Button>
    </div>
  );
}

// ---------- graph ----------

const NODE_W = 168, NODE_H = 44, COL_GAP = 56, ROW_GAP = 12;

function StudioGraph({ studio, pages, sections }: { studio: Studio; pages: Page[]; sections: StudioSection[] }) {
  const [sectionFilter, setSectionFilter] = useState('');
  const [focus, setFocus] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  // Links are resolved against every page, daily notes included; daily notes are only hidden from
  // the view (graph and list alike) unless "Include daily notes" is on.
  const [daily, setDaily] = useState(false);
  const { edges: allEdges, unresolved: allUnresolved } = useMemo(() => linkGraph(pages), [pages]);
  const graphPages = daily ? pages : pages.filter((p) => p.section !== PRACTICE_SECTION.key);
  const inView = new Set(graphPages.map((p) => p.id));
  const edges = allEdges.filter((e) => inView.has(e.from) && inView.has(e.to));
  const unresolved = allUnresolved.filter((u) => inView.has(u.from));
  const hiddenDaily = daily ? 0 : allEdges.filter((e) => !inView.has(e.from) || !inView.has(e.to)).length;
  const byId = new Map(graphPages.map((p) => [p.id, p]));
  const neighbours = (id: string) => new Set([id, ...edges.filter((e) => e.from === id).map((e) => e.to), ...edges.filter((e) => e.to === id).map((e) => e.from)]);
  let shown = graphPages;
  if (focus) { const n = neighbours(focus); shown = shown.filter((p) => n.has(p.id)); }
  if (sectionFilter) shown = shown.filter((p) => p.section === sectionFilter);
  const dense = !focus && !sectionFilter && shown.length > 36;
  if (dense && expanded) shown = shown.filter((p) => p.section === expanded);
  const cols = sections.filter((s) => shown.some((p) => p.section === s.key));
  const pos = new Map<string, { x: number; y: number }>();
  cols.forEach((s, ci) => shown.filter((p) => p.section === s.key).forEach((p, ri) => pos.set(p.id, { x: ci * (NODE_W + COL_GAP), y: 32 + ri * (NODE_H + ROW_GAP) })));
  const width = Math.max(1, cols.length) * (NODE_W + COL_GAP);
  const height = 32 + Math.max(1, ...cols.map((s) => shown.filter((p) => p.section === s.key).length)) * (NODE_H + ROW_GAP);
  const visibleEdges = edges.filter((e) => pos.has(e.from) && pos.has(e.to));
  const sel = selected ? byId.get(selected) : null;
  const reset = () => { setFocus(''); setSectionFilter(''); setExpanded(null); setSelected(null); };

  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      <h2 className="m-0">Studio graph</h2>
      <p className="m-0 text-text-muted">Pages grouped by section. Arrows mean “links to”. The connections list below has the same links without the diagram.</p>
      <div className="flex flex-wrap gap-[var(--space-md)] items-end">
        <Field label="Section"><select className={inputClass} value={sectionFilter} onChange={(e) => setSectionFilter(e.target.value)}><option value="">All sections</option>{sections.filter((s) => daily || s.key !== PRACTICE_SECTION.key).map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</select></Field>
        <Field label="Focus on a page and its neighbours"><select className={inputClass} value={focus} onChange={(e) => setFocus(e.target.value)}><option value="">No focus</option>{graphPages.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
        <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="checkbox" checked={daily} onChange={(e) => setDaily(e.target.checked)} />Include daily notes</label>
        <Button onClick={reset}>Reset</Button>
      </div>
      {hiddenDaily > 0 && <p className="m-0 text-text-muted">Daily notes are hidden: {hiddenDaily} link{hiddenDaily === 1 ? '' : 's'} to or from them {hiddenDaily === 1 ? 'is' : 'are'} not shown in the graph or the list. Tick Include daily notes to see them.</p>}
      {dense && !expanded ? (
        <Panel title="Sections" description="This studio has many pages. Choose a section to show its pages.">
          <ul className="m-0 p-0 list-none flex flex-wrap gap-[var(--space-sm)]">
            {sections.filter((s) => shown.some((p) => p.section === s.key)).map((s) => <li key={s.key}><Button onClick={() => setExpanded(s.key)}>{s.name} · {shown.filter((p) => p.section === s.key).length}</Button></li>)}
          </ul>
        </Panel>
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <div className="relative" style={{ width, height }}>
              <svg aria-hidden width={width} height={height} className="absolute inset-0">
                <defs><marker id="arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0 0L8 4L0 8z" fill="var(--border)" /></marker></defs>
                {visibleEdges.map((e) => {
                  const a = pos.get(e.from)!, b = pos.get(e.to)!;
                  const hi = selected && (e.from === selected || e.to === selected);
                  const [x1, x2] = a.x === b.x ? [a.x + NODE_W, b.x + NODE_W] : a.x < b.x ? [a.x + NODE_W, b.x] : [a.x, b.x + NODE_W];
                  const y1 = a.y + NODE_H / 2, y2 = b.y + NODE_H / 2;
                  const d = a.x === b.x ? `M${x1} ${y1} C${x1 + 40} ${y1} ${x2 + 40} ${y2} ${x2} ${y2}` : `M${x1} ${y1} C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
                  return <path key={`${e.from}>${e.to}`} d={d} fill="none" stroke={hi ? 'var(--accent)' : 'var(--border)'} strokeWidth={hi ? 2 : 1} markerEnd="url(#arrow)" />;
                })}
              </svg>
              {cols.map((s, ci) => <p key={s.key} className="absolute m-0 text-text-muted text-[length:var(--size-caption)]" style={{ left: ci * (NODE_W + COL_GAP), top: 0 }}>{s.name}</p>)}
              {shown.map((p) => {
                const q = pos.get(p.id)!;
                return (
                  <button key={p.id} type="button" aria-pressed={selected === p.id} onClick={() => setSelected(p.id)}
                    className={`absolute truncate rounded-control border px-[var(--space-sm)] text-left cursor-pointer text-text ${selected === p.id ? 'border-accent bg-surface-raised' : 'border-border bg-surface'}`}
                    style={{ left: q.x, top: q.y, width: NODE_W, height: NODE_H }} title={p.title}>{p.title}</button>
                );
              })}
            </div>
          </div>
        </Panel>
      )}
      {sel && (
        <Panel title={sel.title}>
          <p className="m-0">Links to: {edges.filter((e) => e.from === sel.id).map((e) => byId.get(e.to)?.title).join(', ') || 'nothing'}</p>
          <p className="m-0">Linked from: {edges.filter((e) => e.to === sel.id).map((e) => byId.get(e.from)?.title).join(', ') || 'nothing'}</p>
          <div className="flex gap-[var(--space-sm)]"><a className="btn-link" href={studioHref(studio.id, `page:${sel.id}`)}>Open page</a><Button onClick={() => { setFocus(sel.id); setSectionFilter(''); }}>Show neighbours</Button></div>
        </Panel>
      )}
      <Panel title="Connections">
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
          {shown.map((p) => {
            const out = edges.filter((e) => e.from === p.id);
            const inc = edges.filter((e) => e.to === p.id);
            return (
              <li key={p.id} className="flex flex-wrap gap-x-[var(--space-sm)] items-center">
                <a href={studioHref(studio.id, `page:${p.id}`)} className="inline-flex items-center min-h-[var(--layout-target)] font-[number:var(--weight-medium)]">{p.title}</a>
                <span className="text-text-muted">{out.length === 0 && inc.length === 0 ? 'No links (isolated)' : `links to ${out.map((e) => byId.get(e.to)?.title).join(', ') || 'nothing'}; linked from ${inc.map((e) => byId.get(e.from)?.title).join(', ') || 'nothing'}`}</span>
              </li>
            );
          })}
        </ul>
        {unresolved.length > 0 && (
          <>
            <h3 className="m-0 text-[length:var(--size-body)]">Links with no page</h3>
            <ul className="m-0 pl-[var(--space-lg)]">{unresolved.filter((u) => pos.has(u.from) || !focus).map((u) => <li key={`${u.from}>${u.target}`}>“{u.target}” in <a href={studioHref(studio.id, `page:${u.from}`)}>{byId.get(u.from)?.title}</a></li>)}</ul>
          </>
        )}
      </Panel>
    </div>
  );
}

