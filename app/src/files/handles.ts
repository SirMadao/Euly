/**
 * Device-local file bindings for Athena items (module review, iCloud Locate/rebind).
 *
 * The item keeps a portable reference (its file name or path, `file_ref`), which goes in backups
 * and sync. The permission to open the actual file belongs to this browser on this PC only: a
 * FileSystemFileHandle kept in IndexedDB, keyed by item id. Handles and file bytes are never put
 * in SQLite, so they are never exported, backed up or synced.
 */

type Picker = (opts?: { multiple?: boolean; excludeAcceptAllOption?: boolean }) => Promise<FileSystemFileHandle[]>;
type PermissionHandle = FileSystemFileHandle & {
  queryPermission?: (d: { mode: 'read' }) => Promise<PermissionState>;
  requestPermission?: (d: { mode: 'read' }) => Promise<PermissionState>;
};

const DB = 'euly-files';
const STORE = 'handles';

/** True where the browser can remember a chosen file between visits (Edge and Chrome on Windows). */
export const canRemember = (): boolean => typeof window !== 'undefined' && 'showOpenFilePicker' in window && 'indexedDB' in window;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const req = f(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  } finally { db.close(); }
}

/** Any handle kept on this device under `key` (file or folder). */
export async function loadHandle<T extends FileSystemHandle>(key: string): Promise<T | null> {
  if (!('indexedDB' in window)) return null;
  return ((await run('readonly', (s) => s.get(key))) as T | undefined) ?? null;
}
export async function storeHandle(key: string, h: FileSystemHandle): Promise<void> { await run('readwrite', (s) => s.put(h, key)); }
export async function dropHandle(key: string): Promise<void> { if ('indexedDB' in window) await run('readwrite', (s) => s.delete(key)); }

export async function getHandle(itemId: string): Promise<FileSystemFileHandle | null> {
  if (!canRemember()) return null;
  return ((await run('readonly', (s) => s.get(itemId))) as FileSystemFileHandle | undefined) ?? null;
}
export async function forgetHandle(itemId: string): Promise<void> {
  if (canRemember()) await run('readwrite', (s) => s.delete(itemId));
}

/** Ask the user to choose the file. Returns null if they cancel. */
export async function chooseFile(itemId: string): Promise<{ name: string } | null> {
  const pick = (window as unknown as { showOpenFilePicker: Picker }).showOpenFilePicker;
  let handle: FileSystemFileHandle;
  try { [handle] = (await pick({ multiple: false })) as [FileSystemFileHandle]; } catch (e) {
    if ((e as DOMException).name === 'AbortError') return null;
    throw e;
  }
  await run('readwrite', (s) => s.put(handle, itemId));
  return { name: handle.name };
}

export type OpenResult = { ok: true; blockedUrl?: string; name: string } | { ok: false; reason: 'none' | 'denied' | 'missing' };

/**
 * Open the bound file in a new tab. Must run from a click, because permission may need asking
 * again. If asking used up the click and the browser blocks the tab, `blockedUrl` is returned so
 * the page can offer a plain link instead.
 */
export async function openFile(itemId: string): Promise<OpenResult> {
  const h = (await getHandle(itemId)) as PermissionHandle | null;
  if (!h) return { ok: false, reason: 'none' };
  let state: PermissionState;
  try {
    state = (await h.queryPermission?.({ mode: 'read' })) ?? 'granted';
    if (state === 'prompt') state = (await h.requestPermission?.({ mode: 'read' })) ?? 'denied';
  } catch { state = 'denied'; }
  if (state !== 'granted') return { ok: false, reason: 'denied' };
  let file: File;
  try { file = await h.getFile(); } catch { return { ok: false, reason: 'missing' }; }
  const url = URL.createObjectURL(file);
  setTimeout(() => URL.revokeObjectURL(url), 10 * 60_000);
  const tab = window.open(url, '_blank');
  if (!tab) return { ok: true, blockedUrl: url, name: file.name };
  tab.opener = null;
  return { ok: true, name: file.name };
}
