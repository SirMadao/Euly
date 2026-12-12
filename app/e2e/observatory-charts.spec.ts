import { expect, test, type Page } from '@playwright/test';
import { activity, errors } from './helpers';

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

test('Observatory charts: day lanes, timelines, insights, heatmap, week and monthly lines', async ({ page }) => {
  const errs = errors(page);
  await page.clock.install({ time: new Date('2026-11-20T10:00:00Z') });
  await session(page, 'Maths', '2026-11-20T10:00:00Z', 30);
  await session(page, 'Maths', '2026-12-16T09:00:00Z', 60);
  await session(page, 'Piano', '2026-12-16T15:00:00Z', 30);
  await page.clock.setFixedTime(new Date('2026-12-16T18:00:00Z'));

  await page.goto('#/observatory');
  await page.getByRole('navigation', { name: 'Observatory' }).getByRole('link', { name: 'Charts' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Charts');

  // 1. Day lanes for today, with a keyboard-readable segment and a table twin.
  const day = page.getByRole('region', { name: 'Day timeline' });
  await expect(day.getByText('Wed 16 Dec')).toBeVisible();
  await day.getByRole('listitem', { name: /Maths 09:00–10:00, 1 h 00 min/ }).focus();
  await expect(day.locator('.obs-readout')).toHaveText(/Maths 09:00–10:00/);
  await day.getByRole('button', { name: 'View table' }).click();
  await expect(day.getByRole('row', { name: /Focus 1 h 30 min 2/ })).toBeVisible();
  await day.getByRole('button', { name: 'Previous day' }).click();
  await expect(day.getByRole('row', { name: /Focus 0 min 0/ })).toBeVisible();

  // 2. Month timelines.
  const tl = page.getByRole('region', { name: 'Timelines' });
  await expect(tl.getByText('December 2026')).toBeVisible();
  await expect(tl.getByText(/1 h 30 min across 1 active day/)).toBeVisible();
  await tl.getByRole('button', { name: 'Previous month' }).click();
  await expect(tl.getByText(/30 min across 1 active day/)).toBeVisible();

  // 3. Study insights: ranges, shares, heatmap, session log.
  const ins = page.getByRole('region', { name: 'Study insights' });
  await ins.getByRole('button', { name: 'View table' }).click();
  await expect(ins.getByRole('row', { name: /Maths 1 h 00 min 67%/ })).toBeVisible();
  await expect(ins.getByRole('row', { name: /Piano 30 min 33%/ })).toBeVisible();
  await ins.getByRole('button', { name: '30D' }).click();
  await expect(ins.getByRole('row', { name: /Maths 1 h 30 min 75%/ })).toBeVisible();
  await ins.getByRole('button', { name: 'By kind' }).click();
  await expect(ins.getByRole('row', { name: /Study 2 h 00 min 100%/ })).toBeVisible();
  const heat = page.getByRole('region', { name: 'Yearly focus heatmap' });
  await expect(heat.getByText('2 active days · 2 h 00 min')).toBeVisible();
  await expect(heat.getByRole('gridcell', { name: /Wed 16 Dec 2026: 1 h 30 min/ })).toHaveAttribute('data-level', '4');
  const log = page.getByRole('region', { name: 'Session logs' });
  await expect(log.getByText('3 sessions, newest first')).toBeVisible();

  // 4. The week's hours sum to 168.
  const wk = page.getByRole('region', { name: 'Your 168-hour week' });
  await wk.getByRole('button', { name: 'View table' }).click();
  await expect(wk.getByRole('row', { name: /Study 1\.5 h/ })).toBeVisible();
  await expect(wk.getByRole('row', { name: /Total 168\.0 h 100%/ })).toBeVisible();

  // 5. Monthly development: legend toggles and table.
  const md = page.getByRole('region', { name: 'Monthly development' });
  await expect(md.getByRole('button', { name: 'Piano' })).toHaveAttribute('aria-pressed', 'true');
  await md.getByRole('button', { name: 'Piano' }).click();
  await expect(md.getByRole('button', { name: 'Piano' })).toHaveAttribute('aria-pressed', 'false');
  await md.getByRole('button', { name: 'View table' }).click();
  await expect(md.getByRole('row', { name: /Dec 1\.0 h 0\.5 h/ })).toBeVisible();
  await expect(md.getByRole('row', { name: /Nov 0\.5 h 0\.0 h/ })).toBeVisible();

  expect(errs).toEqual([]);
});
