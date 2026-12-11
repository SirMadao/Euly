import { expect, test } from '@playwright/test';
import { activity, errors } from './helpers';

test('Ascension: map piano 75% Creativity and 25% Discipline, then 40 minutes earn 3 and 1 units, not XP', async ({ page }) => {
  const errs = errors(page);
  await page.clock.install({ time: new Date('2026-12-09T09:00:00Z') });
  await activity(page, 'Piano');

  await page.goto('#/odyssey');
  await page.getByRole('link', { name: 'View attribute growth' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Ascension');
  await expect(page.getByText(/No mapped records yet/)).toBeVisible();
  const table = page.getByRole('table', { name: 'Attribute ranks' });
  for (const a of ['Intellect', 'Mathematics', 'Computer Science', 'Discipline', 'Creativity']) await expect(table.getByRole('rowheader', { name: a })).toBeVisible();

  await page.getByRole('button', { name: 'Mappings', exact: true }).click();
  await page.getByLabel('Creativity share for Piano, percent').fill('75');
  await page.getByLabel('Discipline share for Piano, percent').fill('20');
  await expect(page.getByText('Piano: Shares add up to 95%. They must total 100%.')).toBeVisible();
  await page.getByLabel('Discipline share for Piano, percent').fill('25');
  await expect(page.getByText(/40 minutes would give 3 Creativity, 1 Discipline/)).toBeVisible();
  await page.getByRole('button', { name: /^Save 1 mapping$/ }).click();
  await expect(page.getByText(/Saved 1 mapping/)).toBeVisible();

  await page.clock.setFixedTime(new Date('2026-12-09T10:00:00Z'));
  await activity(page, 'Piano');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.clock.setFixedTime(new Date('2026-12-09T10:40:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();

  await page.goto('#/ascension');
  const row = (name: string) => page.getByRole('table', { name: 'Attribute ranks' }).getByRole('row').filter({ has: page.getByRole('rowheader', { name }) });
  await expect(row('Creativity')).toContainText('3 of 25 units towards rank 2');
  await expect(row('Discipline')).toContainText('1 of 25 units towards rank 2');
  await page.getByRole('button', { name: 'View entries for Creativity' }).click();
  await expect(page.getByRole('heading', { name: 'Creativity · History' })).toBeFocused();
  await expect(page.getByRole('table', { name: 'Creativity entries' })).toContainText('75% (also 25% Discipline)');

  await page.getByRole('button', { name: 'Radar' }).click();
  await expect(page.getByRole('img', { name: /Creativity rank 1/ })).toBeVisible();
  expect(errs).toEqual([]);
});
