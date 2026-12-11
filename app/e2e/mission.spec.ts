import { expect, test } from '@playwright/test';
import { activity, errors } from './helpers';

test('Mission Control: a goal with a measured milestone, and a daily top three with replace and reorder', async ({ page }) => {
  const errs = errors(page);
  await activity(page, 'Further Maths');
  await page.goto('#/cockpit');
  await expect(page.getByRole('heading', { name: "Today's top three" })).toBeVisible();
  await page.getByRole('link', { name: 'Open Mission Control' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mission Control' })).toBeVisible();
  await expect(page.getByText('What would you like to work towards?')).toBeVisible();

  // A goal and a Sanctuary-time milestone, previewed before saving.
  await page.getByRole('button', { name: 'Add goal' }).click();
  await page.getByLabel('Goal', { exact: true }).fill('A* in Further Maths');
  await page.getByLabel('Intended outcome (optional)').fill('A* grade');
  await page.getByRole('button', { name: 'Add goal' }).last().click();
  await expect(page).toHaveURL(/#\/mission\?goal=/);
  await expect(page.getByText('Choose a measure', { exact: true })).toBeVisible();
  await expect(page.getByText('A* grade · Result pending')).toBeVisible();
  await page.getByRole('button', { name: 'Add milestone' }).click();
  await page.getByRole('textbox', { name: 'Milestone' }).fill('Record 8 hours of Further Maths');
  await page.getByRole('radio', { name: 'Sanctuary time recorded' }).check();
  await page.getByLabel('Activity').selectOption({ label: 'Further Maths' });
  await expect(page.getByText('Now: 0 min of 8 h 00 min')).toBeVisible();
  await page.getByRole('button', { name: 'Add milestone' }).last().click();
  await expect(page.getByText('0 of 1 milestone met')).toBeVisible();
  await expect(page.getByText('0 min of 8 h 00 min')).toBeVisible();

  // Today's three, from the milestone and own actions; a fourth asks which to replace.
  await page.getByRole('link', { name: '← Mission Control' }).click();
  await page.getByRole('button', { name: 'Choose priorities' }).click();
  await page.getByRole('button', { name: 'Add Record 8 hours of Further Maths' }).click();
  for (const t of ['Complex roots', 'Rook endings']) {
    await page.getByRole('button', { name: 'Choose priorities' }).click();
    await page.getByLabel('Something else').fill(t);
    await page.getByRole('button', { name: 'Add', exact: true }).click();
    await expect(page.getByRole('list', { name: "Today's priorities" }).getByText(t)).toBeVisible();
  }
  await page.getByRole('button', { name: 'Choose priorities' }).click();
  await page.getByLabel('Something else').fill('Read a chapter');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Today has three. Which one should “Read a chapter” replace?')).toBeVisible();
  await page.getByRole('radio', { name: 'Complex roots' }).check();
  await page.getByRole('button', { name: 'Replace' }).click();
  const items = page.getByRole('list', { name: "Today's priorities" }).getByRole('listitem');
  await expect(items).toHaveCount(3);
  await expect(page.getByRole('list', { name: "Today's priorities" }).getByText('Complex roots')).toHaveCount(0);
  await page.getByRole('button', { name: 'Move Read a chapter up' }).click();
  await expect(items.nth(1)).toContainText('Read a chapter');
  await page.getByRole('button', { name: 'Mark Rook endings done' }).click();
  await expect(page.getByText(/Planning action done/)).toBeVisible();
  // Ticking a plan item never satisfies the milestone.
  await page.reload();
  await expect(page.getByText('0 of 1 milestone met')).toBeVisible();
  await expect(items.nth(1)).toContainText('Read a chapter');
  await page.goto('#/cockpit');
  await expect(page.getByRole('heading', { name: "Today's top three" }).locator('..').locator('..')).toContainText('Read a chapter');
  expect(errs).toEqual([]);
});
