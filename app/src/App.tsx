import './ambient.css';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackupDue } from './ui/BackupDue';
import { Cockpit } from './routes/Cockpit';
import { Sanctuary } from './routes/Sanctuary';
import { Settings } from './routes/Settings';
import { Academy } from './routes/Academy';
import { Forge } from './routes/Forge';
import { Athena } from './routes/Athena';
import { Odyssey, XpHistory } from './routes/Odyssey';
import { ReviewSession } from './routes/Review';
import { Observatory, WeeklyReview } from './routes/Observatory';
import { ObservatoryCharts } from './routes/ObservatoryCharts';
import { Athlete } from './routes/Athlete';
import { Cortex } from './routes/Cortex';
import { MissionControl } from './routes/Mission';
import { Ascension } from './routes/Ascension';
import { Chronos } from './routes/Chronos';
import { Rhythm } from './routes/Rhythm';
import { Bushido } from './routes/Bushido';
import { Brain, CalendarClock, ChevronDown, Footprints, Gauge, GraduationCap, Telescope, Hammer, Inbox as InboxIcon, Library, Map as MapIcon, Search as SearchIcon, Moon, Settings as SettingsIcon, Swords, Target, Timer, TrendingUp, type LucideIcon } from 'lucide-react';

type Route = { id: string; title: string; heading: string; render: () => ReactNode; nav: boolean; icon: LucideIcon; group?: Group; parent?: string };
type Group = 'Command' | 'Knowledge' | 'Development' | 'Lifestyle' | 'Progression' | 'Intelligence';
// Visual v3 groups; only modules with a working route are listed.
const GROUPS: Group[] = ['Command', 'Knowledge', 'Development', 'Lifestyle', 'Progression', 'Intelligence'];

const ROUTES: Route[] = [
  { id: 'cockpit', title: 'Cockpit', heading: 'Today', render: () => <Cockpit />, nav: true, icon: Gauge, group: 'Command' },
  { id: 'chronos', title: 'Chronos', heading: 'Chronos', render: () => <Chronos />, nav: true, icon: CalendarClock, group: 'Command' },
  { id: 'mission', title: 'Mission Control', heading: 'Mission Control', render: () => <MissionControl />, nav: true, icon: Target, group: 'Command' },
  { id: 'sanctuary', title: 'Sanctuary', heading: 'Focus timer', render: () => <Sanctuary />, nav: true, icon: Timer, group: 'Command' },
  { id: 'cortex', title: 'Cortex', heading: 'Cortex', render: () => <Cortex />, nav: true, icon: Brain, group: 'Knowledge' },
  { id: 'academy', title: 'Academy', heading: 'Academy', render: () => <Academy />, nav: true, icon: GraduationCap, group: 'Knowledge' },
  { id: 'athena', title: 'Athena', heading: 'Library', render: () => <Athena />, nav: true, icon: Library, group: 'Knowledge' },
  { id: 'ascension', title: 'Ascension', heading: 'Ascension', render: () => <Ascension />, nav: true, icon: TrendingUp, group: 'Development' },
  { id: 'forge', title: 'Forge', heading: 'Forge', render: () => <Forge />, nav: true, icon: Hammer, group: 'Development' },
  { id: 'bushido', title: 'Bushido', heading: 'Bushido', render: () => <Bushido />, nav: true, icon: Swords, group: 'Development' },
  { id: 'athlete', title: 'Athlete', heading: 'Athlete', render: () => <Athlete />, nav: true, icon: Footprints, group: 'Lifestyle' },
  { id: 'rhythm', title: 'Rhythm', heading: 'Rhythm', render: () => <Rhythm />, nav: true, icon: Moon, group: 'Lifestyle' },
  { id: 'odyssey', title: 'Odyssey', heading: 'Odyssey', render: () => <Odyssey />, nav: true, icon: MapIcon, group: 'Progression' },
  { id: 'observatory', title: 'Observatory', heading: 'Observatory', render: () => <Observatory />, nav: true, icon: Telescope, group: 'Intelligence' },
  { id: 'review', title: 'Review session', heading: 'Review session', render: () => <Night name="review"><ReviewSession /></Night>, nav: false, icon: Timer, parent: 'sanctuary' },
  { id: 'observatory-charts', title: 'Charts', heading: 'Charts', render: () => <ObservatoryCharts />, nav: false, icon: Telescope, parent: 'observatory' },
  { id: 'weekly-review', title: 'Weekly review', heading: 'Weekly review', render: () => <WeeklyReview />, nav: false, icon: Telescope, parent: 'observatory' },
  { id: 'xp', title: 'XP history', heading: 'XP history', render: () => <Night name="xp"><XpHistory /></Night>, nav: false, icon: TrendingUp, parent: 'odyssey' },
  { id: 'inbox', title: 'Inbox', heading: 'Inbox', render: () => <InboxRedirect />, nav: false, icon: InboxIcon },
  { id: 'settings', title: 'Settings', heading: 'Settings', render: () => <Settings />, nav: false, icon: SettingsIcon }
];

/** Theme wrapper for screens whose component doesn't render its own view container. */
function Night({ name, children }: { name: string; children: ReactNode }) {
  return <div className={`euly-view euly-night ${name}-view flex flex-col gap-[var(--space-xl)]`}>{children}</div>;
}
/** The Inbox lives in Cortex now; the old address still works. */
function InboxRedirect() {
  useEffect(() => { location.replace('#/cortex?view=inbox'); }, []);
  return <p className="text-text-muted">Opening the Inbox in Cortex…</p>;
}

function useRoute(): Route {
  const get = () => ROUTES.find((r) => `#/${r.id}` === location.hash.split('?')[0]) ?? ROUTES[0]!;
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => setRoute(get());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return route;
}

const groupOf = (r: Route): Group | undefined => r.group ?? ROUTES.find((p) => p.id === r.parent)?.group;
const slug = (g: string) => `nav-${g.toLowerCase()}`;

/** Ctrl+K palette: every working route, filtered by name. Arrows move, Enter opens, Escape closes. */
function Search({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const hits = ROUTES.filter((r) => `${r.title} ${r.heading} ${groupOf(r) ?? ''}`.toLowerCase().includes(q.trim().toLowerCase()));
  const open = (r: Route | undefined) => {
    if (!r) return;
    onClose();
    location.hash = `#/${r.id}`;
  };
  const cur = Math.min(at, Math.max(0, hits.length - 1));
  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-start justify-center p-[var(--space-lg)]" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby="search-label" className="w-full max-w-[36rem] mt-[10vh] bg-surface rounded-panel border border-border p-[var(--space-lg)] flex flex-col gap-[var(--space-md)]" style={{ boxShadow: 'var(--shadow-overlay)' }} onClick={(e) => e.stopPropagation()}>
        <label id="search-label" htmlFor="search-input" className="text-[length:var(--size-caption)] text-text-muted">Go to</label>
        <input
          id="search-input"
          autoFocus
          role="combobox"
          aria-expanded="true"
          aria-controls="search-results"
          aria-activedescendant={hits[cur] ? `search-${hits[cur]!.id}` : undefined}
          autoComplete="off"
          value={q}
          placeholder="Search Euly"
          onChange={(e) => { setQ(e.target.value); setAt(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt((cur + 1) % Math.max(1, hits.length)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setAt((cur - 1 + hits.length) % Math.max(1, hits.length)); }
            else if (e.key === 'Enter') { e.preventDefault(); open(hits[cur]); }
            else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); onClose(); }
          }}
          className="min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control border border-border bg-canvas text-text"
        />
        <ul id="search-results" role="listbox" aria-label="Results" className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)] max-h-[50vh] overflow-y-auto">
          {hits.length === 0 && <li className="text-text-muted px-[var(--space-md)]">Nothing matches “{q}”.</li>}
          {hits.map((r, n) => (
            <li
              key={r.id}
              id={`search-${r.id}`}
              role="option"
              aria-selected={n === cur}
              onMouseMove={() => setAt(n)}
              onClick={() => open(r)}
              className={`flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control cursor-pointer ${n === cur ? 'bg-surface-raised text-text' : 'text-text-muted'}`}
            >
              <r.icon aria-hidden className="icon" />
              <span className="text-text">{r.title}</span>
              {r.heading !== r.title && <span className="text-[length:var(--size-caption)]">· {r.heading}</span>}
              {groupOf(r) && <span className="ml-auto text-[length:var(--size-caption)]">{groupOf(r)}</span>}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

export function App({ offline, update }: { offline: boolean; update: (() => void) | null }) {
  const route = useRoute();
  const [menu, setMenu] = useState(false);
  const [search, setSearch] = useState(false);
  const [closed, setClosed] = useState<Set<Group>>(() => new Set());
  const heading = useRef<HTMLHeadingElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const searchFrom = useRef<HTMLElement | null>(null);
  const group = groupOf(route);
  useEffect(() => {
    setMenu(false);
    if (group) setClosed((c) => (c.has(group) ? new Set([...c].filter((g) => g !== group)) : c));
    heading.current?.focus();
    document.title = `${route.title} · Euly`;
  }, [route]);
  const openSearch = () => {
    searchFrom.current = document.activeElement as HTMLElement | null;
    setMenu(false);
    setSearch(true);
  };
  const closeSearch = () => {
    setSearch(false);
    const back = searchFrom.current;
    requestAnimationFrame(() => (back?.isConnected ? back : heading.current)?.focus());
  };
  const closeMenu = () => {
    setMenu(false);
    requestAnimationFrame(() => menuButton.current?.focus());
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      }
    };
    addEventListener('keydown', on);
    return () => removeEventListener('keydown', on);
  }, []);

  const here = route.parent ?? route.id;
  const parent = route.parent ? ROUTES.find((r) => r.id === route.parent) : undefined;
  const link = (r: Route) => (
    <a
      key={r.id}
      href={`#/${r.id}`}
      aria-current={route.id === r.id ? 'page' : here === r.id ? 'location' : undefined}
      className={`flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control no-underline ${here === r.id ? 'bg-surface-raised text-text border-l-2 border-accent' : 'text-text-muted hover:text-text hover:bg-surface-raised'}`}
    >
      <r.icon aria-hidden className="icon" style={here === r.id ? { color: 'var(--accent)' } : undefined} />
      {r.title}
    </a>
  );
  const searchButton = (
    <button type="button" onClick={openSearch} aria-keyshortcuts="Control+K" className="flex items-center justify-between gap-[var(--space-sm)] min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control border border-border bg-transparent text-text-muted hover:text-text">
      <span>Search</span>
      <kbd className="text-[length:var(--size-caption)]">Ctrl+K</kbd>
    </button>
  );
  const nav = (
    <nav aria-label="Main" className="flex flex-col gap-[var(--space-md)] flex-1">
      {GROUPS.map((g) => {
        const open = !closed.has(g);
        return (
          <div key={g} role="group" aria-labelledby={slug(g)} className="flex flex-col gap-[var(--space-xs)]">
            <button
              type="button"
              id={slug(g)}
              aria-expanded={open}
              aria-controls={`${slug(g)}-links`}
              onClick={() => setClosed((c) => { const n = new Set(c); if (open) n.add(g); else n.delete(g); return n; })}
              className="flex items-center justify-between min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control bg-transparent border-0 text-[length:var(--size-caption)] text-text-muted uppercase tracking-wide hover:text-text"
            >
              {g}
              <ChevronDown aria-hidden className="icon icon-sm" style={{ transform: open ? undefined : 'rotate(-90deg)', transition: 'transform var(--motion-state)' }} />
            </button>
            <div id={`${slug(g)}-links`} hidden={!open} className="flex flex-col gap-[var(--space-xs)]">
              {ROUTES.filter((r) => r.nav && r.group === g).map(link)}
            </div>
          </div>
        );
      })}
      <div className="mt-auto">{link(ROUTES.find((r) => r.id === 'settings')!)}</div>
    </nav>
  );
  const wordmark = (
    <p className="m-0 font-[number:var(--weight-semibold)] text-[length:var(--size-section)] flex items-center gap-[var(--space-sm)]"><span aria-hidden className="inline-block h-3 w-3 rounded-full" style={{ background: 'var(--accent-gradient)' }} />Euly</p>
  );

  return (
    <div className="euly-shell min-h-full flex">
      <a href="#main" className="skip-link">Skip to main content</a>
      <aside className="hidden xl:flex flex-col gap-[var(--space-lg)] p-[var(--space-lg)] border-r border-surface-raised bg-surface sticky top-0 h-screen overflow-y-auto" style={{ width: 'var(--layout-rail)' }}>
        {wordmark}
        {searchButton}
        {nav}
      </aside>
      {menu && (
        <div className="xl:hidden fixed inset-0 z-40 bg-black/40" onClick={closeMenu} onKeyDown={(e) => e.key === 'Escape' && closeMenu()}>
          <aside role="dialog" aria-modal="true" aria-label="Menu" className="h-full overflow-y-auto bg-surface p-[var(--space-lg)] flex flex-col gap-[var(--space-lg)]" style={{ width: 'var(--layout-rail)', boxShadow: 'var(--shadow-overlay)' }} onClick={(e) => e.stopPropagation()}>
            {wordmark}
            {searchButton}
            {nav}
          </aside>
        </div>
      )}
      {search && <Search onClose={closeSearch} />}
      <main id="main" className="flex-1 min-w-0 p-[var(--space-lg)] xl:p-[var(--space-xxl)]">
        <div className="mx-auto flex flex-col gap-[var(--space-xl)]" style={{ maxWidth: 'var(--layout-reading)' }}>
          <header className="flex items-center gap-[var(--space-md)] flex-wrap">
            <button ref={menuButton} type="button" className="xl:hidden min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control border border-border bg-transparent text-text" onClick={() => setMenu(true)}>Menu</button>
            <div className="flex-1 min-w-0">
              <nav aria-label="Breadcrumb">
                <ol className="m-0 p-0 list-none flex flex-wrap gap-[var(--space-xs)] text-[length:var(--size-caption)] text-text-muted">
                  {group && <li>{group}</li>}
                  {parent && <li><span aria-hidden>/ </span><a href={`#/${parent.id}`} className="text-text-muted">{parent.title}</a></li>}
                  <li aria-current="page">{(group || parent) && <span aria-hidden>/ </span>}{route.title}</li>
                </ol>
              </nav>
              <h1 ref={heading} tabIndex={-1}>{route.heading}</h1>
            </div>
            <button type="button" onClick={openSearch} aria-label="Search (Ctrl+K)" className="xl:hidden min-h-[var(--layout-target)] min-w-[var(--layout-target)] px-[var(--space-md)] rounded-control border border-border bg-transparent text-text">
              <SearchIcon aria-hidden className="icon" />
            </button>
            <label className="hud-pause"><input type="checkbox" /> Pause motion</label>
          </header>
          {offline && <p role="status" className="m-0 rounded-control border border-warning text-warning p-[var(--space-sm)]">Offline. Everything is saved on this PC.</p>}
          {update && <button type="button" onClick={update} className="self-start rounded-control border border-accent text-accent bg-transparent px-[var(--space-md)] min-h-[var(--layout-target)]">A new version of Euly is ready. Reload to update.</button>}
          <BackupDue />
          <div key={route.id} className="route-content min-w-0 flex flex-col">
            {route.render()}
          </div>
        </div>
      </main>
    </div>
  );
}
