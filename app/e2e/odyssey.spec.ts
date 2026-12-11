import { expect, test } from '@playwright/test';
import { activity, errors } from './helpers';

test('Odyssey: level arithmetic, recent XP, optional streak and XP history by source', async ({ page }) => {
  const errs = errors(page);
  await page.clock.install({ time: new Date('2026-12-09T10:00:00Z') });
  await activity(page, 'Maths');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.clock.setFixedTime(new Date('2026-12-09T10:25:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();

  await page.goto('#/odyssey');
  // About 25 focus minutes + the daily session quest (10).
  await expect(page.getByText(/^3\d of 120 XP towards level 2$/)).toBeVisible();
  await page.getByText('How levels work').click();
  await expect(page.getByText(/Level 2 starts at 120 XP/)).toBeVisible();
  await expect(page.getByRole('list', { name: 'Level thresholds' })).toContainText('Level 3 at 426 XP');
  const recent = page.getByRole('region', { name: 'Recent XP' }).or(page.locator('section', { hasText: 'Recent XP' })).first();
  await expect(recent).toContainText(/\+2\d XP Sanctuary · Maths/);

  await page.getByRole('button', { name: 'Show practice streak' }).click();
  await expect(page.getByText(/1 active day · rest days preserved/)).toBeVisible();
  await page.getByRole('button', { name: 'Hide streak' }).click();
  await expect(page.getByRole('button', { name: 'Show practice streak' })).toBeVisible();

  await page.goto('#/xp?source=athena&day=');
  await expect(page.getByText('No direct Athena XP rule is active.', { exact: false })).toBeVisible();
  await page.getByLabel('Source').selectOption('quests');
  await expect(page.getByRole('heading', { name: /1 entry · 10 XP credited · Quests/ })).toBeVisible();
  await page.getByLabel('Source').selectOption('sanctuary');
  await expect(page.getByRole('heading', { name: /1 entry · 2\d XP credited · Sanctuary/ })).toBeVisible();
  await expect(page.getByText(/Filtered subtotal\. Lifetime XP: 3\d\./)).toBeVisible();
  expect(errs).toEqual([]);
});
