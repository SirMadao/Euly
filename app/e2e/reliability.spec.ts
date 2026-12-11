// Reliability on the PC (ADR 0001 pending checks): restart, offline, sleep and several windows.
import { expect, test, type Page } from '@playwright/test';
import { activity, errors } from './helpers';

async function capture(page: Page, text: string) {
  await page.goto('#/cockpit');
  await page.getByRole('textbox', { name: 'Quick capture' }).fill(text);
  await page.getByRole('button', { name: /^Save/ }).click();
  await expect(page.getByText('Saved on this device.')).toBeVisible();
}
const inboxHas = async (page: Page, text: string) => { await page.goto('#/inbox'); await expect(page.getByText(text)).toBeVisible(); };

test('restart: data survives closing every window and opening Euly again', async ({ context }) => {
  const a = await context.newPage();
  await capture(a, 'Before restart');
  await activity(a, 'Maths');
  await a.close();
  const b = await context.newPage();
  await inboxHas(b, 'Before restart');
  await b.goto('#/sanctuary');
  await expect(b.getByRole('radio', { name: 'Maths' })).toBeVisible();
});

test('offline: the installed app opens and saves with no network', async ({ page, context }) => {
  const errs = errors(page);
  await page.goto('#/cockpit');
  await page.evaluate(async () => { await navigator.serviceWorker.ready; });
  await page.reload(); // now controlled by the service worker
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Offline. Everything is saved on this PC.')).toBeVisible();
  await capture(page, 'Written offline');
  await inboxHas(page, 'Written offline');
  await context.setOffline(false);
  await page.reload();
  await inboxHas(page, 'Written offline');
  expect(errs.filter((e) => !/net::ERR_INTERNET_DISCONNECTED|Failed to fetch/.test(e))).toEqual([]);
});

test('sleep: a stopwatch running while the PC sleeps counts that time (Dan, 2026-12-10)', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-11T10:00:00Z') });
  await activity(page, 'Maths');
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible();
  // The page is frozen while the PC sleeps; the clock jumps on wake.
  await page.clock.pauseAt(new Date('2026-12-11T10:00:30Z'));
  await page.clock.setFixedTime(new Date('2026-12-11T11:30:45Z'));
  await page.clock.resume();
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('region', { name: "Today's focus" }).getByText('1 h 30 min')).toBeVisible();
});

test('several windows: changes appear in each, and closing the first window keeps the rest working', async ({ context }) => {
  const a = await context.newPage();
  const b = await context.newPage();
  await a.goto('#/inbox');
  await capture(b, 'From window B');
  await expect(a.getByText('From window B')).toBeVisible();
  // Window A opened the database first; close it and keep writing from B.
  await a.close();
  await capture(b, 'After A closed');
  await inboxHas(b, 'After A closed');
  const c = await context.newPage();
  await inboxHas(c, 'After A closed');
  await capture(c, 'From window C');
  await inboxHas(b, 'From window C');
});
