import { expect, test, type Page } from '@playwright/test';
import { errors } from './helpers';

const EDIT = 'Edit text (Markdown). Click away to save, Escape to cancel.';

async function chessStudio(p: Page) {
  await p.goto('#/forge');
  await p.getByRole('button', { name: 'Create studio' }).first().click();
  await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByLabel('Studio name').fill('Chess');
  await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByRole('button', { name: 'Create studio' }).last().click();
}

test('live editing: a block inserted above in another window does not send the edit to the wrong paragraph', async ({ context }) => {
  const a = await context.newPage();
  const errs = errors(a);
  await chessStudio(a);
  await a.getByRole('main').getByRole('link', { name: 'Techniques' }).click();
  await a.getByRole('button', { name: 'Add page' }).first().click();
  await a.getByLabel('Title').fill('Clash test');
  await a.getByRole('button', { name: 'Create and edit' }).click();
  await a.getByLabel('Page text (Markdown)').fill('First paragraph\n\nSecond paragraph\n\nThird paragraph');
  await a.getByRole('button', { name: /^Save/ }).first().click();
  await expect(a.getByText('Second paragraph')).toBeVisible();

  const b = await context.newPage();
  await b.goto(a.url());
  await expect(b.getByText('Second paragraph')).toBeVisible();

  // A starts editing the second paragraph.
  await a.getByText('Second paragraph').click();
  const ta = a.getByRole('textbox', { name: EDIT });
  await expect(ta).toHaveValue('Second paragraph');
  // Meanwhile B adds a paragraph above it.
  await b.getByText('First paragraph').click();
  await b.getByRole('textbox', { name: EDIT }).fill('First paragraph\n\nInserted by B');
  await b.getByRole('heading', { name: 'Clash test' }).click();
  await expect(a.getByText('Inserted by B')).toBeVisible();
  // A finishes: the edit goes to the second paragraph, wherever it is now.
  await ta.fill('Second paragraph, edited by A');
  await a.getByRole('heading', { name: 'Clash test' }).click();
  for (const p of [a, b]) {
    await expect(p.getByText('Second paragraph, edited by A')).toBeVisible();
    await expect(p.getByText('Inserted by B')).toBeVisible();
    await expect(p.getByText('Third paragraph')).toBeVisible();
    await expect(p.getByText('First paragraph', { exact: true })).toBeVisible();
  }

  // If the block A was editing is changed by B, A's text is kept and A chooses.
  await a.getByText('Third paragraph').click();
  await b.getByText('Third paragraph').click();
  await b.getByRole('textbox', { name: EDIT }).fill('Third paragraph, changed by B');
  await b.getByRole('heading', { name: 'Clash test' }).click();
  await expect(a.getByRole('alert')).toContainText('changed in another window');
  await a.getByRole('textbox', { name: EDIT }).fill('My version of three');
  await a.getByRole('button', { name: 'Add my text at the end of the page' }).click();
  await expect(b.getByText('My version of three')).toBeVisible();
  await expect(b.getByText('Third paragraph, changed by B')).toBeVisible();
  expect(errs).toEqual([]);
});

test('definition editor: an old draft cannot publish over a version published in another window', async ({ context }) => {
  const a = await context.newPage();
  const errs = errors(a);
  await a.goto('#/forge');
  await a.getByRole('button', { name: 'Create studio' }).first().click();
  await a.getByRole('radio', { name: /^Blank/ }).check();
  await a.getByRole('button', { name: 'Continue' }).click();
  await a.getByLabel('Studio name').fill('Chess');
  await a.getByRole('button', { name: 'Continue' }).click();
  await a.getByRole('button', { name: 'Create studio' }).last().click();
  const b = await context.newPage();
  await b.goto(a.url());
  // Both windows open the same draft from version 1; B publishes first.
  await a.getByRole('button', { name: 'Review and apply' }).click();
  await expect(a.getByText('Editing version 1 · Draft for version 2')).toBeVisible();
  await b.getByRole('button', { name: 'Review and apply' }).click();
  await b.getByRole('button', { name: 'Review changes' }).last().click();
  await b.getByRole('button', { name: 'Publish version 2' }).click();
  await expect(b.getByText('Definition version 2')).toBeVisible();
  // A is told, keeps its draft and cannot publish until it builds on version 2.
  await expect(a.getByText(/Version 2 was published in another window while you edited/)).toBeVisible();
  await a.getByRole('button', { name: 'Build on version 2' }).click();
  await expect(a.getByText('Editing version 2 · Draft for version 3')).toBeVisible();
  expect(errs).toEqual([]);
});

test('live editing: two quick edits in a row in one window both save, with no "another window" choice', async ({ page }) => {
  const errs = errors(page);
  await chessStudio(page);
  await page.getByRole('main').getByRole('link', { name: 'Techniques' }).click();
  await page.getByRole('button', { name: 'Add page' }).first().click();
  await page.getByLabel('Title').fill('Quick edits');
  await page.getByRole('button', { name: 'Create and edit' }).click();
  await page.getByLabel('Page text (Markdown)').fill('One\n\nTwo');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await page.getByText('One', { exact: true }).click();
  await page.getByRole('textbox', { name: EDIT }).fill('One edited');
  await page.getByText('Two', { exact: true }).click(); // commits the first edit straight away
  if (!(await page.getByRole('textbox', { name: EDIT }).count())) await page.getByText('Two', { exact: true }).click();
  await page.getByRole('textbox', { name: EDIT }).fill('Two edited');
  await page.getByRole('heading', { name: 'Quick edits' }).click();
  await expect(page.getByText('Two edited')).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'All changes saved' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'This page changed in another window' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByText('One edited')).toBeVisible();
  await expect(page.getByText('Two edited')).toBeVisible();
  expect(errs).toEqual([]);
});
