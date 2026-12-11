import { expect, test } from '@playwright/test';
import { errors } from './helpers';

test('Bushido: principle, commitment kept then reopened, reflection; no XP from any of it', async ({ page }) => {
  const errs = errors(page);
  await page.goto('#/mission');
  await page.getByRole('main').getByRole('link', { name: /^Bushido/ }).click();
  await expect(page.getByText('What’s one thing you’d like to follow through on?')).toBeVisible();

  await page.getByRole('button', { name: 'Add a principle' }).first().click();
  await page.getByLabel('Name').fill('Curiosity');
  await page.getByRole('button', { name: 'Save principle' }).click();
  await expect(page.getByRole('status')).toHaveText('Principle saved.');

  await page.getByRole('button', { name: 'New commitment' }).click();
  await page.getByLabel('What will you do?').fill('Write down the first position where I felt unsure');
  await page.getByLabel('Principle (optional)').selectOption({ label: 'Curiosity' });
  await page.getByRole('button', { name: 'Save commitment' }).click();
  await page.getByRole('button', { name: 'Write down the first position where I felt unsure' }).click();
  await page.getByRole('button', { name: /^Mark .* kept$/ }).click();
  await page.getByRole('button', { name: 'Mark kept' }).click();
  await expect(page.getByText(/^Kept · Principle · Curiosity/)).toBeVisible();
  await page.getByRole('button', { name: /^Undo: reopen/ }).click();
  await expect(page.getByText(/^Open · Principle · Curiosity/)).toBeVisible();
  await expect(page.getByText('Marked kept', { exact: false }).first()).toBeVisible();

  await page.getByRole('button', { name: 'Write reflection' }).first().click();
  await page.getByRole('button', { name: 'What happened?' }).click();
  await page.getByRole('textbox', { name: /^Reflection/ }).fill('I looked before checking the engine.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('Reflection saved.');
  await expect(page.getByRole('button', { name: /· Untitled$/ })).toBeVisible();

  // Nothing in Bushido earns XP: a fresh profile is still at 0.
  await page.goto('#/odyssey');
  await expect(page.getByText(/^0 of 120 XP towards level 2$/)).toBeVisible();
  expect(errs).toEqual([]);
});
