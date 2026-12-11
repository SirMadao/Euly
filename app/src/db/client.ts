// One writer across windows (validated in the storage spike, V2): the window
// holding the Web Lock runs the database worker; others forward requests.
import { SHARED_OPS, type BackupSummary, type DbRequest, type DbResponse, type SharedRequest, type Stmt } from './protocol';
import { newId } from '@euly/shared';

type Pending = { req: DbRequest; resolve: (v: unknown) => void; reject: (e: Error) => void; sentAt: number };
type Msg =
  | { type: 'req'; id: string; req: SharedRequest }
  | { type: 'res'; res: DbResponse }
  | { type: 'leader-hello' }
  | { type: 'who-is-leader' }
  | { type: 'changed' };

export function isLeaderWindow() {
  return isLeader;
}

export const windowId = Math.random().toString(36).slice(2, 8);
const channel = new BroadcastChannel('euly-db');
const pending = new Map<string, Pending>();
const changeListeners = new Set<() => void>();
/** Request ids that came from other windows; only their replies are broadcast (review H4). */
const forwarded = new Set<string>();
let worker: Worker | null = null;
let isLeader = false;
let seq = 0;
let readyResolve: (status: OpenStatus) => void;
export type OpenStatus = { ok: true } | { ok: false; damaged: boolean; error: string };
export const ready: Promise<OpenStatus> = new Promise((r) => (readyResolve = r));

function settle(res: DbResponse) {
  const p = pending.get(res.id);
  if (!p) return;
  pending.delete(res.id);
  if (res.ok) p.resolve(res.value);
  else p.reject(new Error(res.error));
}

function send(id: string, req: DbRequest) {
  if (isLeader && worker) worker.postMessage({ id, req });
  else if (SHARED_OPS.has(req.op)) channel.postMessage({ type: 'req', id, req: req as SharedRequest } satisfies Msg);
  else pending.get(id)?.reject(new Error('Backups and restores only run in the first Euly window you opened.'));
}

channel.onmessage = (ev: MessageEvent<Msg>) => {
  const m = ev.data;
  if (m.type === 'req' && isLeader && worker) {
    // Validate: other windows may only read, write rows or ask for status.
    if (!m.req || !SHARED_OPS.has(m.req.op)) return;
    forwarded.add(m.id);
    worker.postMessage({ id: m.id, req: m.req });
  }
  else if (m.type === 'res') settle(m.res);
  else if (m.type === 'who-is-leader' && isLeader) channel.postMessage({ type: 'leader-hello' } satisfies Msg);
  else if (m.type === 'leader-hello' && !isLeader) {
    readyResolve({ ok: true });
    for (const [id, p] of pending) send(id, p.req);
  } else if (m.type === 'changed') changeListeners.forEach((f) => f());
};

setInterval(() => {
  const now = Date.now();
  for (const [id, p] of pending) {
    if (!isLeader && now - p.sentAt > 2000) {
      p.sentAt = now;
      send(id, p.req);
    }
  }
}, 1000);

function call<T>(req: DbRequest): Promise<T> {
  const id = `${windowId}-${++seq}`;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { req, resolve: resolve as (v: unknown) => void, reject, sentAt: Date.now() });
    send(id, req);
  });
}

function notifyChanged() {
  channel.postMessage({ type: 'changed' } satisfies Msg);
  changeListeners.forEach((f) => f());
}

export const db = {
  select: <T = Record<string, unknown>>(sql: string, bind: unknown[] = []) => call<T[]>({ op: 'select', sql, bind }),
  /** One logical mutation. Its id makes a resent request apply once (review H2). */
  async tx(stmts: Stmt[], guard = false): Promise<boolean> {
    const r = await call<{ applied: boolean }>({ op: 'tx', stmts, guard, mutationId: newId() });
    if (r.applied) notifyChanged();
    return r.applied;
  },
  export: () => call<Uint8Array>({ op: 'export', at: Date.now() }),
  inspect: (bytes: Uint8Array) => call<{ ok: true; summary: BackupSummary } | { ok: false; reason: string }>({ op: 'inspect', bytes }),
  async import(bytes: Uint8Array) {
    const r = await call<{ accepted: boolean; reason: string }>({ op: 'import', bytes });
    if (r.accepted) notifyChanged();
    return r;
  },
  /** Works even when the database could not be opened: the raw file and what the storage pool holds. */
  rescue: () => call<{ bytes: Uint8Array | null; files: string[]; count: number; capacity: number }>({ op: 'rescue' }),
  info: () => call<{ integrity: string; version: number; files: string[] }>({ op: 'info' }),
  onChange(f: () => void) {
    changeListeners.add(f);
    return () => changeListeners.delete(f);
  }
};

/** The previous leader's worker can hold OPFS access handles for a moment after its window closes. */
const HANDLES_BUSY = /NoModificationAllowed|Access Handles? cannot be created|createSyncAccessHandle/i;

function startWorker() {
  worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = (ev: MessageEvent<DbResponse>) => {
    settle(ev.data);
    if (forwarded.delete(ev.data.id)) channel.postMessage({ type: 'res', res: ev.data } satisfies Msg);
  };
}

/** Open the database in a fresh worker, waiting out a closing window that still holds the files (up to ~15 s). */
async function openAsLeader(): Promise<void> {
  for (let attempt = 1; ; attempt++) {
    startWorker();
    try {
      await new Promise<void>((resolve, reject) => {
        const id = `${windowId}-open-${attempt}`;
        pending.set(id, { req: { op: 'open' }, resolve: () => resolve(), reject, sentAt: Date.now() });
        worker!.postMessage({ id, req: { op: 'open' } });
      });
      return;
    } catch (e) {
      if (!HANDLES_BUSY.test((e as Error).message) || attempt >= 30) throw e;
      worker!.terminate();
      await new Promise((r) => setTimeout(r, 500));
    }
  }
}

export function startDb(): void {
  channel.postMessage({ type: 'who-is-leader' } satisfies Msg);
  void navigator.locks.request('euly-db', async () => {
    // Requests made while the database opens wait here, then go to the new worker in order.
    const waiting = new Map(pending);
    for (const id of waiting.keys()) pending.delete(id);
    try {
      await openAsLeader();
      isLeader = true;
      readyResolve({ ok: true });
      // Announce readiness only after a successful open (review H2).
      channel.postMessage({ type: 'leader-hello' } satisfies Msg);
    } catch (e) {
      isLeader = true;
      const error = (e as Error).message;
      readyResolve({ ok: false, damaged: error.startsWith('DAMAGED'), error });
    }
    for (const [id, p] of waiting) pending.set(id, p);
    for (const [id, p] of pending) send(id, p.req);
    await new Promise(() => {});
  });
}
