import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from './App';
import { ready, startDb, type OpenStatus } from './db/client';
import { startAutoBackup } from './files/backup';
import { cleanImportedQuotes } from './db/repo';
import { applyTheme } from './ui/theme';
import { Settings } from './routes/Settings';
import './styles/app.css';

applyTheme();
startDb();
// The weekly backup starts once the database has opened cleanly.
void ready.then((s) => {
  if (!s.ok) return;
  startAutoBackup();
  void cleanImportedQuotes().catch(() => undefined); // retried on the next start
});
void navigator.storage?.persist?.();

let triggerUpdate: (() => void) | null = null;
const listeners = new Set<() => void>();
const updateSW = registerSW({
  onNeedRefresh() {
    // Never update silently: show the new version and wait for Dan's tap.
    triggerUpdate = () => void updateSW(true);
    listeners.forEach((f) => f());
  }
});

function Root() {
  const [status, setStatus] = useState<OpenStatus | null>(null);
  const [offline, setOffline] = useState(!navigator.onLine);
  const [, force] = useState(0);
  useEffect(() => {
    void ready.then(setStatus);
    const on = () => setOffline(!navigator.onLine);
    addEventListener('online', on);
    addEventListener('offline', on);
    const l = () => force((n) => n + 1);
    listeners.add(l);
    return () => {
      removeEventListener('online', on);
      removeEventListener('offline', on);
      listeners.delete(l);
    };
  }, []);
  if (!status) return <p className="p-[var(--space-xl)] text-text-muted">Opening Euly…</p>;
  if (!status.ok)
    return (
      <div className="p-[var(--space-xl)] flex flex-col gap-[var(--space-lg)] max-w-3xl">
        <h1>Euly can't open its data</h1>
        <p>{status.damaged ? 'The database failed its safety check, so Euly will not write to it. Restore your latest backup below.' : status.error}</p>
        {/* A fix may already be waiting: offer the new version here too, not only inside the app. */}
        {triggerUpdate && (
          <p className="flex flex-wrap items-center gap-[var(--space-sm)]">A new version of Euly is ready and may fix this. <button type="button" className="min-h-[var(--layout-target)] px-[var(--space-lg)] rounded-control border border-accent bg-accent text-on-accent cursor-pointer" onClick={() => triggerUpdate?.()}>Update now</button></p>
        )}
        <Settings />
      </div>
    );
  return <App offline={offline} update={triggerUpdate} />;
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Root />
  </StrictMode>
);
