import { expect, test } from '@playwright/test';
import { FOLDER_STUB, backupFiles, errors } from './helpers';

test.beforeEach(async ({ context }) => {
  await context.addInitScript(FOLDER_STUB);
  // Diagnostics: show why a page goes away in CI.
  context.on('page', (p) => {
    p.on('crash', () => console.log('[page crashed]', p.url()));
    p.on('console', (m) => console.log('[console]', m.type(), m.text()));
    p.on('pageerror', (e) => console.log('[pageerror]', e.message));
    p.on('close', () => console.log('[page closed]'));
  });
  context.on('close', () => console.log('[context closed]'));
});

test('Back up now asks for a folder, then writes a new dated file each time', async ({ page }) => {
  const errs = errors(page);
  await page.goto('#/settings');
  await expect(page.getByText('No backup yet')).toBeVisible();
  await page.getByRole('button', { name: 'Back up now' }).click();
  await expect(page.getByText(/Backup saved in “Euly backups”/)).toBeVisible();
  await expect(page.getByText('Folder: Euly backups')).toBeVisible();
  await page.getByRole('button', { name: 'Back up now' }).click();
  await expect(page.getByText(/Backup saved in/)).toBeVisible();
  const files = await backupFiles(page);
  expect(files).toHaveLength(2);
  expect(new Set(files).size).toBe(2);
  expect(errs).toEqual([]);
});

test('weekly backup runs by itself once a week has passed, in one window only', async ({ page, context }) => {
  await page.goto('#/settings');
  await page.getByRole('button', { name: 'Choose folder' }).click();
  await expect(page.getByText('Folder: Euly backups')).toBeVisible();
  // Not due yet: a backup from yesterday.
  await page.evaluate(() => localStorage.setItem('euly-last-backup', new Date(Date.now() - 86400_000).toISOString()));
  await page.reload();
  await page.waitForTimeout(1500);
  expect(await backupFiles(page)).toHaveLength(0);
  // Eight days ago: due. Two windows open at once still write one file.
  await page.evaluate(() => localStorage.setItem('euly-last-backup', new Date(Date.now() - 8 * 86400_000).toISOString()));
  const second = await context.newPage();
  await Promise.all([page.reload(), second.goto('#/cockpit')]);
  await expect.poll(() => backupFiles(page), { timeout: 10_000 }).toHaveLength(1);
  await page.waitForTimeout(1500);
  expect(await backupFiles(page)).toHaveLength(1);
  await page.goto('#/settings');
  await expect(page.getByText(/Weekly backup saved: euly-backup-/)).toBeVisible();
});

test('if Edge needs permission again, a one-click notice saves the backup', async ({ page }) => {
  await page.goto('#/settings');
  await page.getByRole('button', { name: 'Choose folder' }).click();
  await expect(page.getByText('Folder: Euly backups')).toBeVisible();
  await page.evaluate(() => { localStorage.setItem('euly-last-backup', new Date(Date.now() - 8 * 86400_000).toISOString()); localStorage.setItem('test-permission', 'prompt'); });
  await page.reload();
  const due = page.getByRole('button', { name: /weekly backup is due/i });
  await expect(due).toBeVisible();
  expect(await backupFiles(page)).toHaveLength(0);
  await due.click();
  await expect(page.getByText(/Weekly backup saved: euly-backup-/)).toBeVisible();
  expect(await backupFiles(page)).toHaveLength(1);
});

test.afterEach(async ({ page }, info) => {
  if (info.status !== info.expectedStatus && !page.isClosed()) console.log('[page text]', (await page.locator('main').innerText().catch(() => '')).slice(0, 1500));
});
