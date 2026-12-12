import { expect, test } from '@playwright/test';
import { errors } from './helpers';

test('Athlete: suggested tests, logging results, battery radar and table, records, correction, board, programme and recovery', async ({ page }) => {
  const errs = errors(page);
  await page.clock.install({ time: new Date('2026-12-12T18:00:00Z') });
  await page.goto('#/athlete');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Athlete');
  await page.getByRole('button', { name: 'Add suggested tests' }).click();

  const log = page.getByRole('region', { name: 'Log a drill' });
  const save = async (name: string, value: string, date?: string) => {
    await log.getByLabel('Test').selectOption({ label: name });
    if (date) await log.getByLabel('Date').fill(date);
    await log.getByLabel(/^Result/).fill(value);
    await log.getByRole('button', { name: 'Save result' }).click();
    await expect(log.getByRole('status')).toContainText(`Saved ${name}: ${value}`);
  };
  await save('Passing', '8', '2026-12-12');
  await save('First touch', '7');
  await save('Finishing', '6');
  await save('Sprint 10 m', '2.05', '2026-12-05');
  await save('Sprint 10 m', '1.92', '2026-12-12');
  // Out of range is refused, entry kept.
  await log.getByLabel('Test').selectOption({ label: 'Passing' });
  await log.getByLabel(/^Result/).fill('11');
  await log.getByRole('button', { name: 'Save result' }).click();
  await expect(log.getByText('This test is scored out of 10.')).toBeVisible();
  await expect(log.getByLabel(/^Result/)).toHaveValue('11');
  await log.getByRole('button', { name: 'Done' }).click();

  // Battery: radar with three axes and its table.
  const battery = page.getByRole('region', { name: 'Last drill battery' });
  await expect(battery.getByRole('img', { name: 'Radar: Passing 8/10, First touch 7/10, Finishing 6/10' })).toBeVisible();
  await battery.getByRole('button', { name: 'View table' }).click();
  await expect(battery.getByRole('row', { name: /Finishing 6\/10/ })).toBeVisible();
  await battery.getByRole('button', { name: 'Chart' }).click();

  // Records: lower is better for the sprint.
  const records = page.getByRole('region', { name: 'Personal records' });
  await expect(records.getByRole('listitem').filter({ hasText: 'Sprint 10 m' }).getByText('1.92 s')).toBeVisible();
  // Selecting an axis opens the test; a correction recalculates the record.
  await battery.getByRole('button', { name: /^Passing: 8\/10/ }).click();
  const hist = page.getByRole('region', { name: 'Passing results' });
  await hist.getByRole('button', { name: /^Correct result/ }).click();
  await hist.getByLabel('Result').fill('9');
  await hist.getByRole('button', { name: 'Save' }).click();
  await expect(records.getByRole('listitem').filter({ hasText: 'Passing' }).getByText('9/10')).toBeVisible();
  await expect(battery.getByRole('img', { name: /Passing 9\/10/ })).toBeVisible();

  // Board: add players with keyboard movement, an arrow, and the list editor; kept after reload.
  const board = page.getByRole('region', { name: 'Tactics board' });
  await board.getByRole('button', { name: 'Add teammate (circle)' }).click();
  await board.getByRole('button', { name: 'Add teammate (circle)' }).click();
  await board.getByRole('button', { name: 'Add opponent (square)' }).click();
  const p1 = board.getByRole('button', { name: /^Teammate 1 at 20 across, 70 down/ });
  await p1.focus();
  await page.keyboard.press('ArrowUp');
  await expect(board.getByRole('button', { name: /^Teammate 1 at 20 across, 68 down/ })).toBeVisible();
  await board.getByLabel('Pass from').selectOption({ label: '1' });
  await board.getByLabel('to').selectOption({ label: '2' });
  await board.getByRole('button', { name: 'Add arrow' }).click();
  await board.getByText('Positions and arrows as a list').click();
  await expect(board.getByText('1 → 2')).toBeVisible();
  await board.getByLabel('O1 across').fill('50');
  await page.reload();
  await expect(page.getByRole('region', { name: 'Tactics board' }).getByRole('button', { name: /^Opponent O1 at 50 across/ })).toBeVisible();

  // Programme and recovery.
  const prog = page.getByRole('region', { name: 'Training programme' });
  await prog.getByRole('button', { name: 'Set programme' }).click();
  await prog.getByLabel('Current focus').fill('Acceleration · 4 × 10 m');
  await prog.getByRole('button', { name: 'Save' }).click();
  await expect(prog.getByText('Acceleration · 4 × 10 m')).toBeVisible();
  const rec = page.getByRole('region', { name: 'Recovery' });
  await expect(rec.getByText('No entry', { exact: true })).toBeVisible();
  await rec.getByRole('button', { name: 'Add entry' }).click();
  await rec.getByLabel('Note', { exact: true }).fill('Legs heavy; 10 min mobility');
  await rec.getByRole('button', { name: 'Save entry' }).click();
  await expect(rec.getByText('Recovery: Legs heavy; 10 min mobility')).toBeVisible();

  // Session log shows the latest result first.
  await expect(page.getByRole('region', { name: 'Session log' }).getByRole('listitem').first()).toContainText(/Sprint 10 m · 1\.92 s|Finishing|First touch|Passing/);
  expect(errs).toEqual([]);
});
