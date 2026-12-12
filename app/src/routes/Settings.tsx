import { Database, Gamepad2, HardDriveDownload, Link2, Palette } from 'lucide-react';
import './settings-panel.css';
import { CAL_CACHE, CAL_SELECTED } from './CalendarPanel';
import { duration } from '../ui/format';
import { useEffect, useState } from 'react';
import { db } from '../db/client';
import type { BackupSummary } from '../db/protocol';
import { useLive } from '../ui/hooks';
import { Alert, Button, Panel } from '../ui/kit';
import { deleteUnusedMedia, gameOn, getMeta, listMedia, setGame, setMeta, unusedMedia } from '../db/repo';
import { signOut } from '../google/auth';
import { applyTheme, getStyle, getTheme, type Style, type Theme } from '../ui/theme';

import { LAST_BACKUP, autoOn, autoState, backupToFolder, canUseFolder, chooseFolder, clearAutoState, forgetFolder, getFolder, onBackupChange, setAuto } from '../files/backup';

export function Settings() {
  const [theme, setTheme] = useState<Theme>(getTheme());
  const [style, setStyle] = useState<Style>(getStyle());
  const [status, setStatus] = useState<{ tone: 'success' | 'danger' | 'warning'; msg: string } | null>(null);
  const [storage, setStorage] = useState<{ persisted: boolean; usageMB: number; quotaMB: number } | null>(null);
  const info = useLive(() => db.info());
  const [, bump] = useState(0);
  useEffect(() => onBackupChange(() => bump((n) => n + 1)), []);
  const last = localStorage.getItem(LAST_BACKUP);
  const folder = useLive(async () => (await getFolder())?.name ?? null);
  const [folderName, setFolderName] = useState<string | null | undefined>(undefined);
  const shownFolder = folderName !== undefined ? folderName : folder.data;
  const [busy, setBusy] = useState(false);
  const auto = autoState();

  useEffect(() => {
    void (async () => {
      const est = await navigator.storage.estimate();
      setStorage({ persisted: await navigator.storage.persisted(), usageMB: (est.usage ?? 0) / 1048576, quotaMB: (est.quota ?? 0) / 1048576 });
    })();
  }, []);

  /** Save a file through the browser's own save dialog (no folder support, or by choice). */
  async function saveAs() {
    const bytes = await db.export();
    const name = `euly-backup-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.sqlite`;
    const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle> };
    try {
      if (w.showSaveFilePicker) {
        const h = await w.showSaveFilePicker({ suggestedName: name, types: [{ description: 'Euly backup', accept: { 'application/x-sqlite3': ['.sqlite'] } }] });
        const out = await h.createWritable();
        await out.write(bytes as BufferSource);
        await out.close();
        localStorage.setItem(LAST_BACKUP, new Date().toISOString());
        setStatus({ tone: 'success', msg: `Backup saved (${(bytes.length / 1024).toFixed(0)} KB).` });
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([bytes as BufferSource]));
        a.download = name;
        a.click();
        setStatus({ tone: 'success', msg: 'Export requested. Check your Downloads folder.' });
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setStatus({ tone: 'danger', msg: `Backup failed: ${(e as Error).message}` });
    }
  }

  async function pickFolder(): Promise<boolean> {
    try {
      const n = await chooseFolder();
      if (n === null) return false;
      setFolderName(n);
      return true;
    } catch (e) { setStatus({ tone: 'danger', msg: `Couldn't use that folder: ${(e as Error).message}` }); return false; }
  }

  async function backup() {
    setStatus(null);
    if (!canUseFolder()) return saveAs();
    if (!shownFolder && !(await pickFolder())) return;
    setBusy(true);
    const r = await backupToFolder(true);
    setBusy(false);
    if (r.ok) { clearAutoState(); setStatus({ tone: 'success', msg: `Backup saved in “${shownFolder ?? (await getFolder())?.name}”: ${r.name} (${(r.bytes / 1024).toFixed(0)} KB).` }); }
    else setStatus({ tone: 'danger', msg: r.reason === 'permission' ? `${r.message} Choose Back up now again and allow it, or choose the folder again.` : r.message });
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
    <div className="euly-view euly-night hud settings-view flex flex-col gap-[var(--space-xl)]">
      {status && <Alert tone={status.tone}>{status.msg}</Alert>}
      <Panel icon={<Palette className="icon text-accent" aria-hidden />} title="Appearance" className="appearance-card euly-lead">
        <fieldset className="border-0 p-0 m-0 flex flex-col gap-[var(--space-sm)]">
          <legend className="text-text-muted mb-[var(--space-xs)]">Style</legend>
          <div className="grid gap-[var(--space-md)] sm:grid-cols-2">
            {([['cockpit', 'Futuristic cockpit', 'Cool surfaces, ice-blue accent, coloured active session.'], ['minimal', 'Minimal', 'The original calm palette with light tints.']] as [Style, string, string][]).map(([s, label, hint]) => (
              <label key={s} data-style={s} data-theme={document.documentElement.dataset.theme} className={`theme-sample flex gap-[var(--space-sm)] items-start cursor-pointer rounded-panel border p-[var(--space-md)] bg-surface text-text ${style === s ? 'border-accent' : 'border-border'}`}>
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
        <fieldset className="border-0 p-0 m-0 min-w-0">
          <legend className="text-text-muted mb-[var(--space-xs)]">Colour mode</legend>
          <div className="seg">
            {(['dark', 'light', 'system'] as Theme[]).map((t) => (
              <label key={t} className="flex items-center gap-[var(--space-xs)] cursor-pointer">
                <input type="radio" name="theme" checked={theme === t} onChange={() => { setTheme(t); applyTheme(t, style); }} />
                {t[0]!.toUpperCase() + t.slice(1)}
              </label>
            ))}
          </div>
        </fieldset>
      </Panel>
      <div className="settings-columns">
        <div className="settings-stack">
          <Panel icon={<HardDriveDownload className="icon text-accent" aria-hidden />} title="Backups" description="Save a copy of everything, for example in your iCloud Drive folder." actions={
            <>
              <Button variant="primary" disabled={busy} onClick={backup}>Back up now</Button>
              <label className="restore-control min-h-[var(--layout-target)] px-[var(--space-lg)] rounded-control border border-border inline-flex items-center cursor-pointer">
                Restore from file
                <input type="file" accept=".sqlite,.db" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void chooseRestore(f); }} />
              </label>
            </>
          }>
            {canUseFolder() ? (
              <div className="flex flex-col gap-[var(--space-xs)]">
                <p className="m-0 flex flex-wrap items-center gap-x-[var(--space-md)]">
                  <span>Folder: {shownFolder === undefined ? '…' : shownFolder ?? 'No folder chosen'}</span>
                  <Button variant="link" onClick={() => void pickFolder()}>{shownFolder ? 'Change folder' : 'Choose folder'}</Button>
                  {shownFolder && <Button variant="link" onClick={async () => { await forgetFolder(); setFolderName(null); }}>Forget folder</Button>}
                </p>
                <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)] cursor-pointer">
                  <input type="checkbox" className="h-5 w-5" checked={autoOn()} onChange={(e) => setAuto(e.target.checked)} />
                  Back up automatically every week while Euly is open
                </label>
                <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Each backup is a new dated file; older ones are never overwritten. The folder permission stays on this PC and is never part of a backup.</p>
                {auto && <p className="m-0 text-[length:var(--size-caption)]" style={{ color: auto.ok ? 'var(--text-muted)' : 'var(--warning)' }}>{new Date(auto.at).toLocaleString('en-GB')}: {auto.text}</p>}
              </div>
            ) : <p className="m-0 text-text-muted">This browser can't save into a chosen folder, so Back up now saves a file you place yourself. Use Euly in Edge for automatic weekly backups.</p>}
            {busy && <p role="status" className="m-0">Backing up…</p>}
            <p className="m-0 text-text-muted">Last backup: {last ? new Date(last).toLocaleString('en-GB') : 'No backup yet'}</p>
            <p className="backup-notice m-0 text-warning">Backups are not encrypted yet. Keep them somewhere private until the vault arrives.</p>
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
          <Panel icon={<Database className="icon text-accent" aria-hidden />} title="Storage">
            <ul className="storage-facts m-0 text-text-muted">
              <li>Persistent storage: {storage ? (storage.persisted ? 'granted' : 'not granted') : '…'}</li>
              <li>Space used: {storage ? `${storage.usageMB.toFixed(1)} MB of ${Math.round(storage.quotaMB)} MB` : '…'}</li>
              <li>Database: {info.data ? `schema v${info.data.version}, integrity ${info.data.integrity}` : '…'}</li>
              <li>Build: {import.meta.env.VITE_BUILD ?? 'dev'}</li>
            </ul>
          </Panel>
        </div>
        <div className="settings-stack">
          <ImagesPanel />
          <GamePanel />
          <GooglePanel />
        </div>
      </div>
    </div>
  );
}

function GooglePanel() {
  const sheet = useLive(() => getMeta('academy.sheet'));
  const cal = useLive(() => getMeta(CAL_SELECTED));
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Panel icon={<Link2 className="icon text-accent" aria-hidden />} title="Google" description="Euly asks Google for read-only access to your Sheets when you refresh Academy, and to your Calendar when you connect it in Cockpit. Each sign-in lasts about an hour and is never saved; today's agenda is kept on this PC.">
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
    <Panel icon={<Gamepad2 className="icon text-accent" aria-hidden />} title="Gamification" description="Off hides game features across Euly and pauses new rewards. Your learning records and previously earned XP stay saved. Turning it back on doesn't award XP for the time it was off.">
      <fieldset className="border-0 p-0 m-0 min-w-0">
        <legend className="sr-only">Gamification</legend>
        <div className="seg">
          {[true, false].map((v) => (
            <label key={String(v)} className="flex items-center gap-[var(--space-xs)] cursor-pointer">
              <input type="radio" name="game" checked={on.data === v} onChange={async () => { await setGame(v); setMsg(v ? 'Gamification is on.' : 'Gamification is off. Game features are hidden.'); }} />{v ? 'On' : 'Off'}
            </label>
          ))}
        </div>
      </fieldset>
      {msg && <p role="status" className="m-0 text-text-muted">{msg}</p>}
    </Panel>
  );
}

function ImagesPanel() {
  const all = useLive(listMedia);
  const unused = useLive(unusedMedia);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;
  const total = (all.data ?? []).reduce((t, m) => t + m.size, 0);
  const spare = unused.data ?? [];
  return (
    <Panel title="Images" description="Images you paste, drop or import into studio pages are kept inside Euly's data on this PC, so backups include them.">
      <p className="m-0">{all.data ? `${all.data.length} image${all.data.length === 1 ? '' : 's'}, ${mb(total)}` : '…'}{spare.length ? ` · ${spare.length} no longer used on any page (${mb(spare.reduce((t, m) => t + m.size, 0))})` : ''}</p>
      {spare.length > 0 && !confirm && <Button className="self-start" onClick={() => { setConfirm(true); setMsg(null); }}>Delete unused images…</Button>}
      {confirm && (
        <div role="alertdialog" aria-label="Delete unused images" className="flex flex-col gap-[var(--space-sm)]">
          <p className="m-0">Delete {spare.length} image{spare.length === 1 ? '' : 's'} that no page shows? This can't be undone, except by restoring a backup.</p>
          <ul className="m-0 pl-[var(--space-lg)] text-text-muted">{spare.slice(0, 8).map((m) => <li key={m.id}>{m.name}</li>)}{spare.length > 8 && <li>and {spare.length - 8} more</li>}</ul>
          <div className="flex gap-[var(--space-sm)]">
            <Button variant="primary" onClick={async () => { const n = await deleteUnusedMedia(spare.map((m) => m.id)); setConfirm(false); setMsg(`Deleted ${n} image${n === 1 ? '' : 's'}.`); }}>Delete</Button>
            <Button onClick={() => setConfirm(false)}>Cancel</Button>
          </div>
        </div>
      )}
      {msg && <p role="status" className="m-0">{msg}</p>}
    </Panel>
  );
}
