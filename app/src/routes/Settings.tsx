import { useEffect, useState } from 'react';
import { db } from '../db/client';
import { useLive } from '../ui/hooks';
import { Alert, Button, Panel } from '../ui/kit';
import { applyTheme, getTheme, type Theme } from '../ui/theme';

const LAST_BACKUP = 'euly-last-backup';

export function Settings() {
  const [theme, setTheme] = useState<Theme>(getTheme());
  const [status, setStatus] = useState<{ tone: 'success' | 'danger' | 'warning'; msg: string } | null>(null);
  const [storage, setStorage] = useState<{ persisted: boolean; usageMB: number; quotaMB: number } | null>(null);
  const info = useLive(() => db.info());
  const last = localStorage.getItem(LAST_BACKUP);

  useEffect(() => {
    void (async () => {
      const est = await navigator.storage.estimate();
      setStorage({ persisted: await navigator.storage.persisted(), usageMB: (est.usage ?? 0) / 1048576, quotaMB: (est.quota ?? 0) / 1048576 });
    })();
  }, []);

  async function backup() {
    const bytes = await db.export();
    const name = `euly-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.sqlite`;
    const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle> };
    try {
      if (w.showSaveFilePicker) {
        const h = await w.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Euly backup', accept: { 'application/x-sqlite3': ['.sqlite'] } }] });
        const out = await h.createWritable();
        await out.write(bytes as BufferSource);
        await out.close();
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([bytes as BufferSource]));
        a.download = name;
        a.click();
      }
      localStorage.setItem(LAST_BACKUP, new Date().toISOString());
      setStatus({ tone: 'success', msg: `Backup saved (${(bytes.length / 1024).toFixed(0)} KB).` });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setStatus({ tone: 'danger', msg: `Backup failed: ${(e as Error).message}` });
    }
  }

  async function restore(file: File) {
    if (!confirm(`Replace everything in Euly with the backup "${file.name}"? Make a backup first if you're not sure.`)) return;
    const r = await db.import(new Uint8Array(await file.arrayBuffer()));
    setStatus(r.accepted ? { tone: 'success', msg: `Restored ${file.name}.` } : { tone: 'danger', msg: `Restore refused: ${r.reason}` });
  }

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      {status && <Alert tone={status.tone}>{status.msg}</Alert>}
      <Panel title="Appearance">
        <fieldset className="border-0 p-0 m-0 flex gap-[var(--space-lg)]">
          <legend className="sr-only">Theme</legend>
          {(['dark', 'light', 'system'] as Theme[]).map((t) => (
            <label key={t} className="flex items-center gap-[var(--space-xs)] cursor-pointer">
              <input type="radio" name="theme" checked={theme === t} onChange={() => { setTheme(t); applyTheme(t); }} />
              {t[0]!.toUpperCase() + t.slice(1)}
            </label>
          ))}
        </fieldset>
      </Panel>
      <Panel title="Backups" description="Save a copy of everything, for example in your iCloud Drive folder." actions={
        <>
          <Button variant="primary" onClick={backup}>Back up now</Button>
          <label className="min-h-[var(--layout-target)] px-[var(--space-lg)] rounded-control border border-border inline-flex items-center cursor-pointer">
            Restore from file
            <input type="file" accept=".sqlite,.db" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void restore(f); }} />
          </label>
        </>
      }>
        <p className="m-0 text-text-muted">Last backup: {last ? new Date(last).toLocaleString('en-GB') : 'never'}</p>
      </Panel>
      <Panel title="Storage">
        <ul className="m-0 pl-[var(--space-lg)] text-text-muted">
          <li>Persistent storage: {storage ? (storage.persisted ? 'granted' : 'not granted') : '…'}</li>
          <li>Space used: {storage ? `${storage.usageMB.toFixed(1)} MB of ${Math.round(storage.quotaMB)} MB` : '…'}</li>
          <li>Database: {info.data ? `schema v${info.data.version}, integrity ${info.data.integrity}` : '…'}</li>
          <li>Build: {import.meta.env.VITE_BUILD ?? 'dev'}</li>
        </ul>
      </Panel>
      <Panel title="Google account" description="Sheets and Calendar connect in week 2.">
        <p className="m-0 text-text-muted">Not connected.</p>
      </Panel>
    </div>
  );
}
