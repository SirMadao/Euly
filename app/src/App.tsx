import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BackupDue } from './ui/BackupDue';
import { Cockpit } from './routes/Cockpit';
import { Sanctuary } from './routes/Sanctuary';
import { Settings } from './routes/Settings';
import { Inbox } from './routes/Inbox';
import { Academy } from './routes/Academy';
import { Forge } from './routes/Forge';
import { Athena } from './routes/Athena';
import { Odyssey, XpHistory } from './routes/Odyssey';
import { ReviewSession } from './routes/Review';
import { Observatory, WeeklyReview } from './routes/Observatory';
import { MissionControl } from './routes/Mission';
import { Ascension } from './routes/Ascension';
import { Chronos } from './routes/Chronos';
import { Rhythm } from './routes/Rhythm';
import { Bushido } from './routes/Bushido';
import { Gauge, GraduationCap, Telescope, Hammer, Inbox as InboxIcon, Library, Settings as SettingsIcon, Timer, type LucideIcon } from 'lucide-react';

type Route = { id: string; title: string; heading: string; render: () => ReactNode; nav: boolean; icon: LucideIcon };

const ROUTES: Route[] = [
  { id: 'cockpit', title: 'Cockpit', heading: 'Today', render: () => <Cockpit />, nav: true, icon: Gauge },
  { id: 'sanctuary', title: 'Sanctuary', heading: 'Focus timer', render: () => <Sanctuary />, nav: true, icon: Timer },
  { id: 'academy', title: 'Academy', heading: 'Academy', render: () => <Academy />, nav: true, icon: GraduationCap },
  { id: 'forge', title: 'Forge', heading: 'Forge', render: () => <Forge />, nav: true, icon: Hammer },
  { id: 'athena', title: 'Athena', heading: 'Library', render: () => <Athena />, nav: true, icon: Library },
  { id: 'observatory', title: 'Observatory', heading: 'Observatory', render: () => <Observatory />, nav: true, icon: Telescope },
  { id: 'mission', title: 'Mission Control', heading: 'Mission Control', render: () => <MissionControl />, nav: false, icon: Gauge },
  { id: 'chronos', title: 'Chronos', heading: 'Chronos', render: () => <Chronos />, nav: false, icon: Gauge },
  { id: 'rhythm', title: 'Rhythm', heading: 'Rhythm', render: () => <Rhythm />, nav: false, icon: Gauge },
  { id: 'bushido', title: 'Bushido', heading: 'Bushido', render: () => <Bushido />, nav: false, icon: Gauge },
  { id: 'ascension', title: 'Ascension', heading: 'Ascension', render: () => <Ascension />, nav: false, icon: Gauge },
  { id: 'odyssey', title: 'Odyssey', heading: 'Odyssey', render: () => <Odyssey />, nav: false, icon: Gauge },
  { id: 'review', title: 'Review session', heading: 'Review session', render: () => <ReviewSession />, nav: false, icon: Timer },
  { id: 'weekly-review', title: 'Observatory', heading: 'Weekly review', render: () => <WeeklyReview />, nav: false, icon: Telescope },
  { id: 'xp', title: 'XP history', heading: 'XP history', render: () => <XpHistory />, nav: false, icon: Gauge },
  { id: 'inbox', title: 'Inbox', heading: 'Inbox', render: () => <Inbox />, nav: false, icon: InboxIcon },
  { id: 'settings', title: 'Settings', heading: 'Settings', render: () => <Settings />, nav: false, icon: SettingsIcon }
];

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

export function App({ offline, update }: { offline: boolean; update: (() => void) | null }) {
  const route = useRoute();
  const [menu, setMenu] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    setMenu(false);
    heading.current?.focus();
    document.title = `${route.title} · Euly`;
  }, [route]);

  const link = (r: Route) => (
    <a
      key={r.id}
      href={`#/${r.id}`}
      aria-current={route.id === r.id ? 'page' : undefined}
      className={`flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control no-underline ${route.id === r.id ? 'bg-surface-raised text-text border-l-2 border-accent' : 'text-text-muted hover:text-text hover:bg-surface-raised'}`}
    >
      <r.icon aria-hidden className="icon" style={route.id === r.id ? { color: 'var(--accent)' } : undefined} />
      {r.title}
    </a>
  );
  const nav = (
    <nav aria-label="Main" className="flex flex-col gap-[var(--space-xs)] h-full">
      {ROUTES.filter((r) => r.nav).map(link)}
      <div className="mt-auto">{link(ROUTES.find((r) => r.id === 'settings')!)}</div>
    </nav>
  );

  return (
    <div className="min-h-full flex">
      <a href="#main" className="skip-link">Skip to main content</a>
      <aside className="hidden xl:flex flex-col gap-[var(--space-lg)] p-[var(--space-lg)] border-r border-surface-raised bg-surface sticky top-0 h-screen overflow-y-auto" style={{ width: 'var(--layout-rail)' }}>
        <p className="m-0 font-[number:var(--weight-semibold)] text-[length:var(--size-section)] flex items-center gap-[var(--space-sm)]"><span aria-hidden className="inline-block h-3 w-3 rounded-full" style={{ background: 'var(--accent-gradient)' }} />Euly</p>
        {nav}
      </aside>
      {menu && (
        <div className="xl:hidden fixed inset-0 z-40 bg-black/40" onClick={() => setMenu(false)} onKeyDown={(e) => e.key === 'Escape' && setMenu(false)}>
          <aside className="h-full bg-surface p-[var(--space-lg)] flex flex-col gap-[var(--space-lg)]" style={{ width: 'var(--layout-rail)', boxShadow: 'var(--shadow-overlay)' }} onClick={(e) => e.stopPropagation()}>
            <p className="m-0 font-[number:var(--weight-semibold)]">Euly</p>
            {nav}
          </aside>
        </div>
      )}
      <main id="main" className="flex-1 min-w-0 p-[var(--space-lg)] xl:p-[var(--space-xxl)]">
        <div className="mx-auto flex flex-col gap-[var(--space-lg)]" style={{ maxWidth: 'var(--layout-reading)' }}>
          <div className="flex items-center gap-[var(--space-md)]">
            <button type="button" className="xl:hidden min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control border border-border bg-transparent text-text" onClick={() => setMenu(true)}>Menu</button>
            <div>
              <p className="m-0 text-text-muted">{route.title}</p>
              <h1 ref={heading} tabIndex={-1}>{route.heading}</h1>
            </div>
          </div>
          {offline && <p role="status" className="m-0 rounded-control border border-warning text-warning p-[var(--space-sm)]">Offline. Everything is saved on this PC.</p>}
          {update && <button type="button" onClick={update} className="self-start rounded-control border border-accent text-accent bg-transparent px-[var(--space-md)] min-h-[var(--layout-target)]">A new version of Euly is ready. Reload to update.</button>}
          <BackupDue />
          {route.render()}
        </div>
      </main>
    </div>
  );
}
