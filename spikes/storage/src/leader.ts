// One writer across windows: the window holding the Web Lock runs the
// database worker; every other window sends requests over a BroadcastChannel.
import type { Request, Response } from './protocol';

type Pending = { req: Request; resolve: (v: unknown) => void; reject: (e: Error) => void; sentAt: number };
type Msg =
  | { type: 'req'; id: string; req: Request }
  | { type: 'res'; res: Response }
  | { type: 'leader-hello'; windowId: string }
  | { type: 'who-is-leader' };

export const windowId = Math.random().toString(36).slice(2, 8);
const channel = new BroadcastChannel('euly-spike');
const pending = new Map<string, Pending>();
let worker: Worker | null = null;
let seq = 0;

export let isLeader = false;
export let onLeaderChange: (leader: boolean, info: string) => void = () => {};
export function setLeaderListener(fn: typeof onLeaderChange) {
  onLeaderChange = fn;
}

function settle(res: Response) {
  const p = pending.get(res.id);
  if (!p) return;
  pending.delete(res.id);
  if (res.ok) p.resolve(res.value);
  else p.reject(new Error(res.error));
}

function send(id: string, req: Request) {
  if (isLeader && worker) worker.postMessage({ id, req });
  else channel.postMessage({ type: 'req', id, req } satisfies Msg);
}

channel.onmessage = (ev: MessageEvent<Msg>) => {
  const m = ev.data;
  if (m.type === 'req' && isLeader && worker) worker.postMessage({ id: m.id, req: m.req });
  else if (m.type === 'res') settle(m.res);
  else if (m.type === 'who-is-leader' && isLeader) channel.postMessage({ type: 'leader-hello', windowId } satisfies Msg);
  else if (m.type === 'leader-hello' && !isLeader) {
    onLeaderChange(false, `window ${m.windowId} is now the leader`);
    for (const [id, p] of pending) send(id, p.req); // resend anything unanswered
  }
};

/** Resend unanswered requests every 2 s, in case the leader closed mid-request. */
setInterval(() => {
  const now = Date.now();
  for (const [id, p] of pending) {
    if (now - p.sentAt > 2000 && !isLeader) {
      p.sentAt = now;
      send(id, p.req);
    }
  }
}, 1000);

export function call<T = unknown>(req: Request): Promise<T> {
  const id = `${windowId}-${++seq}`;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { req, resolve: resolve as (v: unknown) => void, reject, sentAt: Date.now() });
    send(id, req);
  });
}

export function start(): void {
  if (!('locks' in navigator)) {
    onLeaderChange(false, 'Web Locks are not supported in this browser');
    return;
  }
  channel.postMessage({ type: 'who-is-leader' } satisfies Msg);
  void navigator.locks.request('euly-spike-db', async () => {
    worker = new Worker(new URL('./db.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (ev: MessageEvent<Response>) => {
      settle(ev.data);
      channel.postMessage({ type: 'res', res: ev.data } satisfies Msg);
    };
    isLeader = true;
    let info = 'this window is the leader';
    try {
      const r = await call<{ startupIntegrity: string }>({ op: 'init' });
      info += `; startup integrity: ${r.startupIntegrity}`;
    } catch (e) {
      info += `; ${(e as Error).message}`;
    }
    channel.postMessage({ type: 'leader-hello', windowId } satisfies Msg);
    for (const [id, p] of pending) send(id, p.req);
    onLeaderChange(true, info);
    await new Promise(() => {}); // hold the lock until the window closes
  });
}
