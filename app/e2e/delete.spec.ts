import { expect, test } from '@playwright/test';
import { activity, errors } from './helpers';

test('subjects: delete one never used, archive one with sessions, and restore it', async ({ page }) => {
  const errs = errors(page);
  await activity(page, 'Chess');
  await activity(page, 'Computer');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();

  await page.getByRole('button', { name: 'Manage subjects and activities' }).click();
  await page.getByRole('button', { name: 'Remove Chess' }).click();
  await expect(page.getByText('Delete Chess? It has no sessions')).toBeVisible();
  await page.getByRole('button', { name: 'Delete Chess' }).click();
  await expect(page.getByText('Chess deleted.')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Chess' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Remove Computer' }).click();
  await expect(page.getByText(/Computer has 1 recorded session/)).toBeVisible();
  await page.getByRole('button', { name: 'Archive Computer' }).click();
  await expect(page.getByRole('radio', { name: 'Computer' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Computer' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Manage subjects and activities' }).click();
  await page.getByRole('button', { name: 'Restore Computer' }).click();
  await expect(page.getByRole('radio', { name: 'Computer' })).toBeVisible();
  expect(errs).toEqual([]);
});

test('a quote can be deleted, and a studio deleted with its practice activity archived', async ({ page }) => {
  const errs = errors(page);
  await page.goto('#/athena');
  await page.getByRole('navigation', { name: 'Athena views' }).getByRole('button', { name: 'Quotes' }).click();
  await expect(page.getByRole('navigation', { name: 'Quote collections' })).toBeVisible();
  await page.getByRole('main').getByRole('button', { name: 'Quick add' }).last().click();
  await page.getByRole('textbox', { name: 'Quotation' }).fill('Stay curious');
  await page.getByLabel('Author (who said it)').fill('Someone');
  await page.getByRole('button', { name: 'Save to Quotes' }).click();
  await expect(page.getByText('Stay curious')).toBeVisible();
  await page.getByRole('button', { name: 'Delete, quote by Someone' }).click();
  await page.getByRole('button', { name: 'Delete quote' }).click();
  await expect(page.getByText('Stay curious')).toHaveCount(0);

  await page.goto('#/forge');
  await page.getByRole('button', { name: 'Create studio' }).first().click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Studio name').fill('Chess');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Create studio' }).last().click();
  await page.getByRole('button', { name: 'Delete studio' }).click();
  await expect(page.getByText(/Also archive its practice activity/)).toBeVisible();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete studio' }).click();
  await expect(page.getByRole('button', { name: 'Create studio' }).first()).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chess' })).toHaveCount(0);
  await page.goto('#/sanctuary');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Focus timer/);
  await expect(page.getByRole('radio', { name: 'Chess' })).toHaveCount(0);
  expect(errs).toEqual([]);
});
