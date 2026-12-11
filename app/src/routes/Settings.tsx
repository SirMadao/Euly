import { CAL_CACHE, CAL_SELECTED } from './CalendarPanel';
import { duration } from '../ui/format';
import { useEffect, useState } from 'react';
import { db } from '../db/client';
import type { BackupSummary } from '../db/protocol';
import { useLive } from '../ui/hooks';
import { Alert, Button, Panel } from '../ui/kit';
import { gameOn, getMeta, setGame, setMeta } from '../db/repo';
import { signOut } from '../google/auth';
import { applyTheme, getStyle, getTheme, type Style, type Theme } from '../ui/theme';

const LAST_BACKUP = 'euly-last-backup';

export function Settings() {
  const [theme, setTheme] = useState<Theme>(getTheme());
  const [style, setStyle] = useState<Style>(getStyle());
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

  const [candidate, setCandidate] = useState<{ name: string; bytes: Uint8Array; summary: BackupSummary } | null>(null);

  async function chooseRestore(file: File) {
    setStatus(null);
    const bytes = new Uint8Array(await file.arrayBuffer());
    try {
      const r = await db.inspect(bytes);
      if (!r.ok) return setStatus({ tone: 'danger', msg: `This file can't be restored: ${r.reason}` });
      setCandidate({ name: file.name, bytes, summary: r.summary });
    } catch (e) {
      setStatus({ tone: 'danger', msg: (e as Error).message });
    }
  }

  async function confirmRestore() {
    if (!candidate) return;
    const r = await db.import(candidate.bytes);
    setCandidate(null);
    setStatus(r.accepted ? { tone: 'success', msg: `Restored ${candidate.name}.` } : { tone: 'danger', msg: `Restore refused: ${r.reason}` });
  }

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      {status && <Alert tone={status.tone}>{status.msg}</Alert>}
      <Panel title="Appearance">
        <fieldset className="border-0 p-0 m-0 flex flex-col gap-[var(--space-sm)]">
          <legend className="text-text-muted mb-[var(--space-xs)]">Style</legend>
          <div className="grid gap-[var(--space-md)] sm:grid-cols-2">
            {([['cockpit', 'Futuristic cockpit', 'Cool surfaces, ice-blue accent, coloured active session.'], ['minimal', 'Minimal', 'The original calm palette with light tints.']] as [Style, string, string][]).map(([s, label, hint]) => (
              <label key={s} data-style={s} data-theme={document.documentElement.dataset.theme} className={`flex gap-[var(--space-sm)] items-start cursor-pointer rounded-panel border p-[var(--space-md)] bg-surface text-text ${style === s ? 'border-accent' : 'border-border'}`}>
                <input type="radio" name="style" className="mt-1" checked={style === s} onChange={() => { setStyle(s); applyTheme(theme, s); }} />
                <span className="flex flex-col gap-[var(--space-xs)]">
                  <span>{label}</span>
                  <span className="text-text-muted text-[length:var(--size-caption)]">{hint}</span>
                  <span aria-hidden className="flex gap-1 mt-1">
                    {['blue', 'violet', 'forest', 'amber', 'rose'].map((c) => <span key={c} className="h-2 w-6 rounded-full" style={{ background: `var(--tint-selected-${c})`, outline: `1px solid var(--subject-${c})` }} />)}
                    <span className="h-2 w-6 rounded-full" style={{ background: 'var(--accent)' }} />
                  </span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset className="border-0 p-0 m-0 flex gap-[var(--space-lg)]">
          <legend className="text-text-muted mb-[var(--space-xs)]">Colour mode</legend>
          {(['dark', 'light', 'system'] as Theme[]).map((t) => (
            <label key={t} className="flex items-center gap-[var(--space-xs)] cursor-pointer">
              <input type="radio" name="theme" checked={theme === t} onChange={() => { setTheme(t); applyTheme(t, style); }} />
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
            <input type="file" accept=".sqlite,.db" hidden onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void chooseRestore(f); }} />
          </label>
        </>
      }>
        <p className="m-0 text-text-muted">Last backup: {last ? new Date(last).toLocaleString('en-GB') : 'never'}</p>
        <p className="m-0 text-warning">Backups are not encrypted yet. Keep them somewhere private until the vault arrives.</p>
        {candidate && (
          <div role="alertdialog" aria-label="Confirm restore" className="rounded-control border border-warning p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
            <p className="m-0">Restore <b>{candidate.name}</b>? This replaces everything in Euly on this PC.</p>
            <ul className="m-0 pl-[var(--space-lg)] text-text-muted">
              <li>Sanctuary: {candidate.summary.activities} subjects, {candidate.summary.sessions} sessions</li>
              <li>Forge: {candidate.summary.studios} studios, {candidate.summary.evidence} evidence records</li>
              <li>Athena: {candidate.summary.items} items, {candidate.summary.notes} notes and highlights</li>
              <li>Inbox: {candidate.summary.captures} captures</li>
              <li>Covers {candidate.summary.firstAt ? new Date(candidate.summary.firstAt).toLocaleDateString('en-GB') : '—'} to {candidate.summary.lastAt ? new Date(candidate.summary.lastAt).toLocaleString('en-GB') : '—'}{candidate.summary.exportedAt ? ` · backed up ${new Date(candidate.summary.exportedAt).toLocaleString('en-GB')}` : ''}</li>
              {candidate.summary.running && (
                <li>
                  A {candidate.summary.running.mode} was running in this backup (started {new Date(candidate.summary.running.startedAt).toLocaleString('en-GB')}).{' '}
                  {candidate.summary.running.closeAt !== null
                    ? `It will be closed at ${new Date(candidate.summary.running.closeAt).toLocaleString('en-GB')}, with ${duration(candidate.summary.running.focusMs ?? 0)} of focus.`
                    : 'This backup doesn\'t say when it was made, so the finish is unknown. The session will wait for your review and earns nothing until then.'}
                </li>
              )}
            </ul>
            <div className="flex gap-[var(--space-sm)]">
              <Button variant="primary" onClick={confirmRestore}>Replace my data</Button>
              <Button onClick={() => setCandidate(null)}>Cancel</Button>
            </div>
          </div>
        )}
      </Panel>
      <Panel title="Storage">
        <ul className="m-0 pl-[var(--space-lg)] text-text-muted">
          <li>Persistent storage: {storage ? (storage.persisted ? 'granted' : 'not granted') : '…'}</li>
          <li>Space used: {storage ? `${storage.usageMB.toFixed(1)} MB of ${Math.round(storage.quotaMB)} MB` : '…'}</li>
          <li>Database: {info.data ? `schema v${info.data.version}, integrity ${info.data.integrity}` : '…'}</li>
          <li>Build: {import.meta.env.VITE_BUILD ?? 'dev'}</li>
        </ul>
      </Panel>
      <GamePanel />
      <GooglePanel />
    </div>
  );
}

function GooglePanel() {
  const sheet = useLive(() => getMeta('academy.sheet'));
  const cal = useLive(() => getMeta(CAL_SELECTED));
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Panel title="Google" description="Euly asks Google for read-only access to your Sheets when you refresh Academy, and to your Calendar when you connect it in Cockpit. Each sign-in lasts about an hour and is never saved; today's agenda is kept on this PC.">
      <p className="m-0 text-text-muted">Topic tracker: {sheet.data ? 'linked' : 'not linked'}</p>
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        {sheet.data && <Button onClick={async () => { await setMeta('academy.sheet', ''); setMsg('Tracker unlinked. Your saved copy stays until you link a Sheet again.'); }}>Unlink tracker</Button>}
        {cal.data && <Button onClick={async () => { await setMeta(CAL_SELECTED, ''); await setMeta(CAL_CACHE, ''); setMsg('Calendar disconnected and its saved agenda removed from this PC.'); }}>Disconnect Calendar</Button>}
        <Button onClick={() => { signOut(); setMsg('Signed out of Google in Euly.'); }}>Sign out of Google</Button>
      </div>
      {msg && <p role="status" className="m-0 text-text-muted">{msg}</p>}
    </Panel>
  );
}

function GamePanel() {
  const on = useLive(gameOn);
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Panel title="Gamification" description="Off hides game features across Euly and pauses new rewards. Your learning records and previously earned XP stay saved. Turning it back on doesn't award XP for the time it was off.">
      <fieldset className="border-0 p-0 m-0 flex gap-[var(--space-lg)]">
        <legend className="sr-only">Gamification</legend>
        {[true, false].map((v) => (
          <label key={String(v)} className="flex items-center gap-[var(--space-xs)] cursor-pointer">
            <input type="radio" name="game" checked={on.data === v} onChange={async () => { await setGame(v); setMsg(v ? 'Gamification is on.' : 'Gamification is off. Game features are hidden.'); }} />{v ? 'On' : 'Off'}
          </label>
        ))}
      </fieldset>
      {msg && <p role="status" className="m-0 text-text-muted">{msg}</p>}
    </Panel>
  );
}
