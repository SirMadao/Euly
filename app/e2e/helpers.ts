import { expect, type Page } from '@playwright/test';

export const errors = (page: Page) => {
  const out: string[] = [];
  page.on('pageerror', (e) => out.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') out.push(m.text()); });
  return out;
};

/** Add an activity in Sanctuary (if missing) and select it. */
export async function activity(page: Page, name: string) {
  await page.goto('#/sanctuary');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Focus timer/);
  if (!(await page.getByRole('radio', { name }).count())) {
    await page.getByText('Add subject or activity').click();
    await page.getByLabel('Name').fill(name);
    await page.getByRole('button', { name: 'Add' }).click();
  }
  await page.getByRole('radio', { name }).check();
}

/** A real directory inside the origin's private file system, standing in for the folder picker. */
export const FOLDER_STUB = `
  if (self.FileSystemHandle) {
    const folder = () => navigator.storage.getDirectory().then((r) => r.getDirectoryHandle('Euly backups', { create: true }));
    let ready = null; folder().then((h) => { ready = h; });
    window.showDirectoryPicker = async () => (ready = await folder());
    const base = FileSystemHandle.prototype;
    const q = base.queryPermission;
    base.queryPermission = async function (d) { return localStorage.getItem('test-permission') || (q ? q.call(this, d) : 'granted'); };
    base.requestPermission = async function () { localStorage.removeItem('test-permission'); return 'granted'; };
    // Chromium on GitHub's Linux runner crashes (SIGTRAP) when a folder handle is put in IndexedDB,
    // so the test stores a marker and hands back the same OPFS folder when it is read.
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (v, k) { return put.call(this, v instanceof FileSystemHandle ? { __testFolder: v.name } : v, k); };
    const desc = Object.getOwnPropertyDescriptor(IDBRequest.prototype, 'result');
    Object.defineProperty(IDBRequest.prototype, 'result', { configurable: true, get() {
      const r = desc.get.call(this);
      return r && typeof r === 'object' && '__testFolder' in r ? ready : r;
    } });
  }
`;
export const backupFiles = (page: Page) => page.evaluate(async () => {
  const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Euly backups', { create: true });
  const out: string[] = [];
  for await (const [name] of (dir as unknown as { entries(): AsyncIterable<[string, unknown]> }).entries()) out.push(name);
  return out.sort();
});
