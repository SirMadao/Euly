/// <reference types="vite-plugin-pwa/client" />
import { registerSW } from 'virtual:pwa-register';
import { call, isLeader, setLeaderListener, start, windowId } from './leader';
import { cryptoBenchmark } from './crypto';
import type { Stats } from './protocol';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const LOG_KEY = 'euly-spike-log';
const EXPECT_KEY = 'euly-spike-expected';
const BACKUP_KEY = 'euly-spike-backup-expected';
const BUILD = import.meta.env.VITE_BUILD ?? 'dev';

type Expected = { count: number; checksum: string; at: string };

// ---------- log ----------
function readLog(): string[] {
  try {
    return JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}
function log(line: string, kind: 'info' | 'pass' | 'fail' = 'info') {
  const tag = kind === 'pass' ? 'PASS ' : kind === 'fail' ? 'FAIL ' : '';
  const entry = `${new Date().toISOString()} [${windowId}] ${tag}${line}`;
  const all = [...readLog(), entry].slice(-500);
  localStorage.setItem(LOG_KEY, JSON.stringify(all));
  renderLog();
}
function renderLog() {
  const el = $('log');
  el.textContent = readLog().slice().reverse().join('\n');
}

function getJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
  } catch {
    return null;
  }
}
function setExpected(s: Stats) {
  const e: Expected = { count: s.count, checksum: s.checksum, at: new Date().toISOString() };
  localStorage.setItem(EXPECT_KEY, JSON.stringify(e));
  renderExpected();
}
function renderExpected() {
  const e = getJson<Expected>(EXPECT_KEY);
  $('expected').textContent = e ? `${e.count} rows, checksum ${e.checksum} (recorded ${e.at})` : 'nothing recorded yet';
}

// ---------- environment ----------
async function environment(): Promise<Record<string, unknown>> {
  const est = navigator.storage?.estimate ? await navigator.storage.estimate() : undefined;
  return {
    build: BUILD,
    window: windowId,
    leader: isLeader,
    installedApp: window.matchMedia('(display-mode: standalone)').matches,
    online: navigator.onLine,
    persisted: navigator.storage?.persisted ? await navigator.storage.persisted() : 'unsupported',
    usageMB: est?.usage !== undefined ? +(est.usage / 1048576).toFixed(1) : 'unknown',
    quotaMB: est?.quota !== undefined ? Math.round(est.quota / 1048576) : 'unknown',
    opfs: 'getDirectory' in (navigator.storage ?? {}),
    webLocks: 'locks' in navigator,
    userAgent: navigator.userAgent
  };
}
async function renderEnv() {
  const env = await environment();
  $('env').textContent = Object.entries(env)
    .map(([k, v]) => `${k}: ${String(v)}`)
    .join('\n');
}

// ---------- helpers ----------
async function sha256(bytes: Uint8Array): Promise<string> {
  const h = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  return Array.from(new Uint8Array(h).slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
}
function button(id: string, fn: () => Promise<void>, leaderOnly = false) {
  const b = $<HTMLButtonElement>(id);
  b.onclick = async () => {
    if (leaderOnly && !isLeader) {
      log(`"${b.textContent}" only runs in the leader window. Use the window that says it is the leader.`, 'fail');
      return;
    }
    b.disabled = true;
    try {
      await fn();
    } catch (e) {
      log(`${b.textContent}: error: ${(e as Error).message}`, 'fail');
    } finally {
      b.disabled = false;
      void renderEnv();
    }
  };
}
const statsLine = (s: Stats) =>
  `${s.count} rows, checksum ${s.checksum}, schema v${s.schemaVersion}, integrity ${s.integrity}, ${(s.bytes / 1048576).toFixed(2)} MB`;

// ---------- V1 storage ----------
button('write', async () => {
  const t = performance.now();
  const n = await call<number>({ op: 'writeBatch', batch: `bulk-${Date.now()}`, count: 10000, size: 200 });
  const s = await call<Stats>({ op: 'stats' });
  setExpected(s);
  log(`Wrote ${n} rows in ${Math.round(performance.now() - t)} ms. Now ${statsLine(s)}`, n === 10000 ? 'pass' : 'fail');
});

button('verify', async () => {
  const label = $<HTMLSelectElement>('when').value;
  const e = getJson<Expected>(EXPECT_KEY);
  const s = await call<Stats>({ op: 'stats' });
  if (!e) {
    log(`Verify (${label}): no expected values in this browser's storage. Found ${statsLine(s)}`, s.count > 0 ? 'info' : 'fail');
    return;
  }
  const ok = e.count === s.count && e.checksum === s.checksum && s.integrity === 'ok';
  log(`Verify (${label}): expected ${e.count}/${e.checksum}, found ${statsLine(s)}`, ok ? 'pass' : 'fail');
});

button('offline', async () => {
  const n = await call<number>({ op: 'writeBatch', batch: `offline-${Date.now()}`, count: 100, size: 200 });
  const s = await call<Stats>({ op: 'stats' });
  setExpected(s);
  log(`Wrote ${n} rows while ${navigator.onLine ? 'ONLINE (turn Wi-Fi off for this test)' : 'offline'}. Now ${statsLine(s)}`, n === 100 && !navigator.onLine ? 'pass' : 'info');
});

button(
  'migrate',
  async () => {
    const r = await call<{ from: number; to: number; before: Stats; after: Stats }>({ op: 'migrate' });
    const ok = r.before.count === r.after.count && r.before.checksum === r.after.checksum && r.after.integrity === 'ok';
    setExpected(r.after);
    log(`Migration v${r.from} -> v${r.to}. Before: ${statsLine(r.before)}. After: ${statsLine(r.after)}`, ok ? 'pass' : 'fail');
  },
  true
);

button('export', async () => {
  const bytes = await call<Uint8Array>({ op: 'export' });
  const s = await call<Stats>({ op: 'stats' });
  const fileHash = await sha256(bytes);
  const name = `euly-spike-backup-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.sqlite`;
  localStorage.setItem(BACKUP_KEY, JSON.stringify({ count: s.count, checksum: s.checksum, at: new Date().toISOString() }));
  const w = window as unknown as { showSaveFilePicker?: (o: unknown) => Promise<FileSystemFileHandle> };
  if (w.showSaveFilePicker) {
    try {
      const handle = await w.showSaveFilePicker({ suggestedName: name, types: [{ description: 'SQLite database', accept: { 'application/x-sqlite3': ['.sqlite'] } }] });
      const out = await handle.createWritable();
      await out.write(bytes as BufferSource);
      await out.close();
    } catch (e) {
      if ((e as Error).name === 'AbortError') return log('Backup export cancelled.');
      throw e;
    }
  } else {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes as BufferSource]));
    a.download = name;
    a.click();
  }
  log(`Exported backup ${name}: ${(bytes.length / 1048576).toFixed(2)} MB, file hash ${fileHash}, ${statsLine(s)}`, 'pass');
});

button(
  'wipe',
  async () => {
    if (!confirm('Delete the test database? Export a backup first if you want to test restore.')) return;
    await call({ op: 'wipe' });
    const s = await call<Stats>({ op: 'stats' });
    setExpected(s);
    log(`Wiped. Now ${statsLine(s)}`);
  },
  true
);

$<HTMLInputElement>('restoreFile').onchange = async (ev) => {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (!isLeader) return log('Restore only runs in the leader window.', 'fail');
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const r = await call<{ accepted: boolean; reason: string }>({ op: 'import', bytes });
    if (!r.accepted) return log(`Restore of ${file.name} refused: ${r.reason}`, 'fail');
    const s = await call<Stats>({ op: 'stats' });
    const b = getJson<Expected>(BACKUP_KEY);
    const ok = !!b && b.count === s.count && b.checksum === s.checksum;
    setExpected(s);
    log(`Restored ${file.name}. Backup recorded ${b ? `${b.count}/${b.checksum}` : 'nothing'}; now ${statsLine(s)}`, ok ? 'pass' : 'info');
  } catch (e) {
    log(`Restore error: ${(e as Error).message}`, 'fail');
  }
};

button(
  'corrupt',
  async () => {
    const r = await call<{ accepted: boolean; reason: string; currentStillOk: string }>({ op: 'corruptionTest' });
    const ok = !r.accepted && r.currentStillOk === 'ok';
    log(`Corruption test: damaged copy ${r.accepted ? 'WAS ACCEPTED' : 'was refused'} (${r.reason.slice(0, 160)}); live database integrity: ${r.currentStillOk}`, ok ? 'pass' : 'fail');
  },
  true
);

button('persist', async () => {
  const granted = navigator.storage?.persist ? await navigator.storage.persist() : false;
  log(`Persistent storage requested: ${granted ? 'granted' : 'not granted'}`, granted ? 'pass' : 'info');
});

// ---------- V2 multi-window ----------
let acked = 0;
button('burst', async () => {
  const batch = `win-${windowId}`;
  let maxLatency = 0;
  const t0 = performance.now();
  for (let i = 0; i < 500; i++) {
    const t = performance.now();
    await call({ op: 'writeOne', batch, seq: i });
    maxLatency = Math.max(maxLatency, performance.now() - t);
    acked = i + 1;
    if (i % 25 === 0) $('burstProgress').textContent = `${acked}/500`;
  }
  $('burstProgress').textContent = `${acked}/500`;
  log(`Burst finished: 500 writes acknowledged in ${Math.round(performance.now() - t0)} ms; slowest single write ${Math.round(maxLatency)} ms (this is the takeover time if the leader closed)`, maxLatency < 2500 ? 'pass' : 'fail');
});

button('checkBurst', async () => {
  const s = await call<Stats>({ op: 'stats' });
  const lines = Object.entries(s.batches)
    .filter(([k]) => k.startsWith('win-'))
    .map(([k, v]) => `${k}: ${v}`)
    .join(', ');
  const mine = s.batches[`win-${windowId}`] ?? 0;
  const ok = mine === acked && s.integrity === 'ok';
  log(`Multi-window check: this window acknowledged ${acked}, database has ${mine}. All windows: ${lines || 'none'}. Integrity ${s.integrity}`, ok ? 'pass' : 'fail');
});

// ---------- V6 crypto ----------
button('crypto', async () => {
  const r = await cryptoBenchmark();
  log(`Encryption: Argon2id (${r.argon2id}) ${r.argonMs} ms; 1,000 x 1 KB encrypt ${r.encrypt1000Ms} ms, decrypt ${r.decrypt1000Ms} ms`, r.argonMs < 1000 && r.encrypt1000Ms < 1000 ? 'pass' : 'fail');
});

// ---------- report ----------
button('copy', async () => {
  const env = await environment();
  const text = ['Euly storage test report', JSON.stringify(env, null, 2), '', ...readLog()].join('\n');
  await navigator.clipboard.writeText(text);
  log('Report copied to the clipboard.');
});
button('clearLog', async () => {
  localStorage.removeItem(LOG_KEY);
  renderLog();
});

// ---------- start ----------
setLeaderListener((leader, info) => {
  $('role').textContent = leader ? `Leader (writes the database). ${info}` : `Follower: ${info}`;
  $('role').className = leader ? 'role leader' : 'role';
  void renderEnv();
});
$('role').textContent = 'Waiting to become leader or find one...';
window.addEventListener('online', () => void renderEnv());
window.addEventListener('offline', () => void renderEnv());

const updateSW = registerSW({
  onNeedRefresh() {
    const b = $<HTMLButtonElement>('update');
    b.hidden = false;
    b.onclick = () => void updateSW(true);
  },
  onOfflineReady() {
    log('Ready to work offline.');
  }
});

renderLog();
renderExpected();
void renderEnv();
start();
