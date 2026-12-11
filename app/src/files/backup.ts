/**
 * Backups to a folder Dan chooses (design/screens/settings.md), and the automatic weekly backup.
 *
 * The folder permission is a FileSystemDirectoryHandle kept in IndexedDB on this PC only; it is
 * never in the database, so a restore never imports it. Each backup is a new dated file, never
 * overwriting an earlier one, and "last backup" only moves after the written file is read back
 * at the expected size.
 */
import { db } from '../db/client';
import { dropHandle, loadHandle, storeHandle } from './handles';

const FOLDER = '__backup_folder__';
export const LAST_BACKUP = 'euly-last-backup';
const AUTO = 'euly-auto-backup';
const AUTO_STATE = 'euly-auto-backup-state';
/** Called after a manual backup so the shell's "due" notice clears. */
export const clearAutoState = () => { localStorage.removeItem(AUTO_STATE); notify(); };
export const WEEK_MS = 7 * 24 * 3600_000;

type DirHandle = FileSystemDirectoryHandle & {
  queryPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
};

export const canUseFolder = (): boolean => typeof window !== 'undefined' && 'showDirectoryPicker' in window && 'indexedDB' in window;
export const autoOn = () => localStorage.getItem(AUTO) !== 'off';
export const setAuto = (on: boolean) => { localStorage.setItem(AUTO, on ? 'on' : 'off'); notify(); };
export const lastBackup = (): number | null => { const v = localStorage.getItem(LAST_BACKUP); return v ? Date.parse(v) : null; };
export type AutoState = { at: number; ok: boolean; text: string };
export const autoState = (): AutoState | null => JSON.parse(localStorage.getItem(AUTO_STATE) ?? 'null') as AutoState | null;

// Small change feed so Settings and the shell banner update together.
const listeners = new Set<() => void>();
export const onBackupChange = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const notify = () => listeners.forEach((f) => f());
// Another Euly window wrote a backup or changed the setting.
if (typeof window !== 'undefined') addEventListener('storage', (e: StorageEvent) => { if (e.key === LAST_BACKUP || e.key === AUTO || e.key === AUTO_STATE) notify(); });

export async function getFolder(): Promise<DirHandle | null> { return canUseFolder() ? loadHandle<DirHandle>(FOLDER) : null; }

/** Must run from a click. Returns the folder name, or null if cancelled. */
export async function chooseFolder(): Promise<string | null> {
  try {
    const h = await (window as unknown as { showDirectoryPicker: (o: unknown) => Promise<DirHandle> }).showDirectoryPicker({ id: 'euly-backups', mode: 'readwrite' });
    await storeHandle(FOLDER, h);
    notify();
    return h.name;
  } catch (e) {
    if ((e as DOMException).name === 'AbortError') return null;
    throw e;
  }
}
export async function forgetFolder(): Promise<void> { await dropHandle(FOLDER); notify(); }

export const backupName = (at: Date) => `euly-backup-${at.toISOString().slice(0, 16).replace(/[:T]/g, '-')}.sqlite`;

export type BackupResult = { ok: true; name: string; bytes: number } | { ok: false; reason: 'no-folder' | 'permission' | 'failed'; message: string };

/**
 * Write a new dated backup into the folder. `interactive` may ask for permission again (needs a
 * click); otherwise a folder whose permission lapsed is reported, never prompted.
 */
export async function backupToFolder(interactive: boolean): Promise<BackupResult> {
  const dir = await getFolder();
  if (!dir) return { ok: false, reason: 'no-folder', message: 'No backup folder chosen.' };
  let state: PermissionState = (await dir.queryPermission?.({ mode: 'readwrite' })) ?? 'granted';
  if (state === 'prompt' && interactive) state = (await dir.requestPermission?.({ mode: 'readwrite' })) ?? 'denied';
  if (state !== 'granted') return { ok: false, reason: 'permission', message: `Edge needs your permission again to save into “${dir.name}”.` };
  // One writer at a time across every window and both paths (Back up now and weekly), so two
  // backups in the same minute can't both pick the same free name.
  const locked = <T,>(f: () => Promise<T>): Promise<T> => (navigator.locks ? navigator.locks.request('euly-backup-write', f) : f());
  try {
    return await locked(async () => {
      const bytes = await db.export();
      const at = new Date();
      let name = backupName(at);
      // Never overwrite an earlier good copy, even two backups in the same minute.
      for (let i = 2; await dir.getFileHandle(name).then(() => true, () => false); i++) name = backupName(at).replace('.sqlite', `-${i}.sqlite`);
      const fh = await dir.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(bytes as BufferSource);
      await w.close();
      // Read the file back and compare its contents, not only its size.
      const check = await fh.getFile();
      if (check.size !== bytes.length) return { ok: false, reason: 'failed', message: `The backup file in “${dir.name}” is incomplete (${check.size} of ${bytes.length} bytes).` } as const;
      if (!(await sameBytes(new Uint8Array(await check.arrayBuffer()), bytes))) return { ok: false, reason: 'failed', message: `The backup file in “${dir.name}” doesn't match what was written. Try again.` } as const;
      localStorage.setItem(LAST_BACKUP, at.toISOString());
      notify();
      return { ok: true, name, bytes: bytes.length } as const;
    });
  } catch (e) {
    return { ok: false, reason: 'failed', message: `Backup to “${dir.name}” failed: ${(e as Error).message}` };
  }
}

async function sameBytes(a: Uint8Array, b: Uint8Array): Promise<boolean> {
  if (a.length !== b.length) return false;
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', a as BufferSource), crypto.subtle.digest('SHA-256', b as BufferSource)]);
  const u = new Uint8Array(x), v = new Uint8Array(y);
  return u.every((n, i) => n === v[i]);
}

/** True when automatic backups are on, a folder is chosen and the last backup is a week old or more. */
export async function autoDue(now = Date.now()): Promise<boolean> {
  if (!autoOn() || !(await getFolder())) return false;
  const last = lastBackup();
  return last === null || now - last >= WEEK_MS;
}

let running = false;
/**
 * Runs the weekly backup if it is due and Edge still allows the folder without asking. A Web Lock
 * keeps two open Euly windows from both writing one.
 */
export async function maybeAutoBackup(): Promise<void> {
  if (running || !(await autoDue())) return;
  running = true;
  try {
    if (navigator.locks) await navigator.locks.request('euly-auto-backup', { ifAvailable: true }, async (lock) => { if (lock && (await autoDue())) await runAuto(); });
    else await runAuto();
  } finally { running = false; }
}
async function runAuto(): Promise<void> {
  const r = await backupToFolder(false);
    const state: AutoState = r.ok ? { at: Date.now(), ok: true, text: `Weekly backup saved: ${r.name}` } : { at: Date.now(), ok: false, text: r.message };
  localStorage.setItem(AUTO_STATE, JSON.stringify(state));
  notify();
}

/** Check on start, hourly, and whenever Euly comes back to the foreground (for example after sleep). */
export function startAutoBackup(): void {
  void maybeAutoBackup();
  setInterval(() => void maybeAutoBackup(), 3600_000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void maybeAutoBackup(); });
}
