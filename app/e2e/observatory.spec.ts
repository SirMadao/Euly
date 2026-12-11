import { expect, test, type Page } from '@playwright/test';
import { activity, errors } from './helpers';

/** Record a finished stopwatch session of `minutes` starting at `iso`. */
async function session(page: Page, name: string, iso: string, minutes: number) {
  await page.clock.setFixedTime(new Date(iso));
  await activity(page, name);
  await page.getByRole('button', { name: 'Start' }).click();
  await expect(page.getByRole('button', { name: 'Finish' })).toBeVisible();
  await page.clock.setFixedTime(new Date(Date.parse(iso) + minutes * 60000));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();
}

test("Observatory shows the week's study time, its table, terms and the weekly review", async ({ page }) => {
  const errs = errors(page);
  await page.clock.install({ time: new Date('2026-12-09T10:00:00Z') });
  await session(page, 'Maths', '2026-12-09T10:00:00Z', 45);
  await session(page, 'Maths', '2026-12-15T10:00:00Z', 20); // the following week
  await page.clock.setFixedTime(new Date('2026-12-16T12:00:00Z'));

  // In the main menu, and from Cockpit.
  await page.goto('#/cockpit');
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Observatory' }).first()).toBeVisible();
  await page.getByRole('link', { name: 'View Observatory' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Observatory');
  const time = page.getByRole('region', { name: 'Time recorded' });
  await expect(page.getByText('14–20 December 2026', { exact: true })).toBeVisible();
  await expect(page.getByText(/So far, as of/)).toBeVisible();
  await expect(time.getByText(/^20 min of study and 0 min of practice recorded/)).toBeVisible();

  await page.getByRole('button', { name: 'Previous' }).click();
  await expect(page.getByText('7–13 December 2026', { exact: true })).toBeVisible();
  await expect(time.getByText(/^45 min of study and 0 min of practice recorded/)).toBeVisible();
  await time.getByRole('button', { name: 'View table' }).click();
  const table = time.getByRole('table');
  await expect(table.getByRole('row', { name: /Wed 9 45 min 0 min 45 min 1/ })).toBeVisible();
  await expect(table.getByRole('row', { name: /Thu 10 0 min 0 min 0 min 0/ })).toBeVisible();
  await expect(time.getByRole('button', { name: 'View table' })).toHaveAttribute('aria-pressed', 'true');
  await time.getByRole('button', { name: 'Chart' }).click();
  await time.getByRole('button', { name: 'Breakdown by activity' }).click(); // only Wednesday has time
  await expect(time.getByText(/Session Wed 9 Dec.*Maths · Study · 45 min in this period/)).toBeVisible();

  // Day view keeps the week being viewed: its Monday.
  await page.getByText('Day', { exact: true }).click();
  await expect(page.getByText('Mon 7 December 2026', { exact: true })).toBeVisible();
  await expect(time.getByText(/^0 min of study and 0 min of practice recorded/)).toBeVisible();

  // Term dates.
  await page.getByText('Term', { exact: true }).click();
  await page.getByRole('button', { name: 'Set term dates' }).click();
  await page.getByLabel('Term name').fill('Autumn');
  await page.getByLabel('First learning date').fill('2026-12-20');
  await page.getByLabel('Last learning date').fill('2026-12-01');
  await page.getByRole('button', { name: 'Save term' }).click();
  await expect(page.getByRole('alert')).toHaveText('The last date must be on or after the first date.');
  await page.getByLabel('First learning date').fill('2026-09-03');
  await page.getByLabel('Last learning date').fill('2026-12-18');
  await page.getByRole('button', { name: 'Save term' }).click();
  await expect(page.getByText('Autumn · 3 September – 18 December 2026', { exact: true })).toBeVisible();
  await expect(time.getByText(/^1 h 05 min of study/)).toBeVisible();

  // Academy and Athena empty states point to their modules.
  await expect(page.getByRole('link', { name: 'Open Academy' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add a reading item' })).toBeVisible();

  // Weekly review: the last completed week by default.
  await page.getByRole('link', { name: 'Weekly review' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Weekly review');
  await expect(page.getByText('7–13 December 2026', { exact: true })).toBeVisible();
  await expect(page.getByText('You recorded 45 min of study.')).toBeVisible();
  await page.getByRole('button', { name: 'Previous week' }).click();
  await expect(page.getByText('No records available for this week yet.')).toBeVisible();
  await page.getByRole('button', { name: 'This week so far' }).click();
  await expect(page.getByText('You recorded 20 min of study.')).toBeVisible();

  // 320 px: nothing scrolls sideways.
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto('#/observatory');
  await expect(time).toBeVisible();
  await time.getByRole('button', { name: 'View table' }).click();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  expect(errs).toEqual([]);
});
