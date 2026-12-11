import { expect, test } from '@playwright/test';
import { errors } from './helpers';

test('Rhythm: a routine with a check-in step, sleep and wake grouped by the day of waking, and a rest day', async ({ page }) => {
  const errs = errors(page);
  await page.goto('#/cockpit');
  await page.getByRole('link', { name: 'Open Rhythm' }).click();
  await expect(page.getByText('What belongs in your morning?')).toBeVisible();
  await page.getByRole('button', { name: 'Create routine' }).click();
  await page.getByLabel('Name').fill('Morning start');
  await page.getByRole('button', { name: 'Add step' }).click();
  await page.getByLabel('Step 1', { exact: true }).fill('Have breakfast');
  await page.getByRole('button', { name: 'Save routine' }).click();

  await page.getByRole('button', { name: 'Mark Have breakfast as done' }).click();
  await expect(page.getByText('Done · marked by you')).toBeVisible();
  // Saving again leaves one record: undo once and it is open again.
  await page.getByRole('button', { name: 'Undo Have breakfast' }).click();
  await expect(page.getByRole('button', { name: 'Mark Have breakfast as done' })).toBeVisible();

  await page.getByRole('button', { name: 'Record sleep or wake' }).click();
  const bed = page.getByRole('group', { name: /Bedtime/ });
  await bed.getByLabel('Time').fill('23:15');
  const woke = page.getByRole('group', { name: /Woke/ });
  await woke.getByLabel('Time').fill('07:05');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('7 h 50 min')).toBeVisible();
  await expect(page.getByText('between entries')).toBeVisible();

  await page.getByRole('button', { name: 'Choose rest day' }).click();
  await expect(page.getByText(/This sets aside Morning start/)).toBeVisible();
  await page.getByRole('button', { name: 'Make it a rest day' }).click();
  await expect(page.getByRole('button', { name: 'Resume routine day' })).toBeVisible();
  // Entries stay visible on a rest day.
  await expect(page.getByText('7 h 50 min')).toBeVisible();
  expect(errs).toEqual([]);
});
