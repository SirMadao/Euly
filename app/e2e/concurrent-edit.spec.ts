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
