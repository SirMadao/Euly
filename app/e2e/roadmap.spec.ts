import { expect, test } from '@playwright/test';
import { errors } from './helpers';

test('chess is one studio, not a template: an existing Chess studio is offered the full roadmap', async ({ page }) => {
  const errs = errors(page);
  await page.goto('#/forge');
  await page.getByRole('button', { name: 'Create studio' }).first().click();
  // Before any chess studio exists, Chess is offered once; Software development and Blank are the templates.
  await expect(page.getByRole('radio', { name: /^Chess/ })).toHaveCount(1);
  await page.getByRole('radio', { name: /^Blank/ }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByLabel('Studio name').fill('Chess');
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Create studio' }).last().click();

  await expect(page.getByText(/The full Chess roadmap is ready for this studio: 4 stages and 11 skills/)).toBeVisible();
  await page.getByRole('button', { name: 'Review and apply' }).click();
  await expect(page.getByText(/This draft brings in the full Chess roadmap/)).toBeVisible();
  await page.getByRole('button', { name: 'Review changes' }).last().click();
  await page.getByRole('button', { name: 'Publish version 2' }).click();
  await expect(page.getByText('Definition version 2')).toBeVisible();
  await expect(page.getByText(/The full Chess roadmap is ready/)).toHaveCount(0);
  await expect(page.getByText('Threat scan').first()).toBeVisible();

  // A second chess studio is not offered.
  await page.getByRole('button', { name: 'Create studio' }).first().click();
  await expect(page.getByRole('radio', { name: /^Chess/ })).toHaveCount(0);
  await expect(page.getByRole('radio', { name: /^Piano/ })).toHaveCount(1);
  expect(errs).toEqual([]);
});
