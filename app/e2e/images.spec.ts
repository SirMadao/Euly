import { expect, test, type Page } from '@playwright/test';
import { errors } from './helpers';

const EDIT = 'Edit text (Markdown). Click away to save, Escape to cancel.';
// 1×1 PNGs: red and blue.
const RED = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==', 'base64');
const BLUE = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPj/HwADBwIAMCbHYQAAAABJRU5ErkJggg==', 'base64');

async function chessStudio(p: Page) {
  await p.goto('#/forge');
  await p.getByRole('button', { name: 'Create studio' }).first().click();
  await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByLabel('Studio name').fill('Chess');
  await p.getByRole('button', { name: 'Continue' }).click();
  await p.getByRole('button', { name: 'Create studio' }).last().click();
}

const loaded = (p: Page, alt: string) => expect.poll(() => p.getByRole('img', { name: alt }).evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth)).toBe(1);

test('images: choose in the page editor, paste and add in live editing, shown inline, unused ones deleted in Settings', async ({ page }) => {
  const errs = errors(page);
  await chessStudio(page);
  await page.getByRole('main').getByRole('link', { name: 'Techniques' }).click();
  await page.getByRole('button', { name: 'Add page' }).first().click();
  await page.getByLabel('Title').fill('Pictures');
  await page.getByRole('button', { name: 'Create and edit' }).click();

  // Page editor: choose a file; the embed goes in at the caret.
  await page.getByLabel('Page text (Markdown)').fill('A board:');
  await page.getByLabel('Choose images to add').setInputFiles({ name: 'board.png', mimeType: 'image/png', buffer: RED });
  await expect(page.getByLabel('Page text (Markdown)')).toHaveValue('A board:\n![[board.png]]\n');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await loaded(page, 'board.png');

  // Live editing: paste an image into a block.
  await page.getByRole('button', { name: 'Click to add text' }).click();
  const box = page.getByRole('textbox', { name: EDIT });
  await box.fill('Pasted:');
  await box.evaluate((el, bytes) => {
    const dt = new DataTransfer();
    dt.items.add(new File([new Uint8Array(bytes)], 'image.png', { type: 'image/png' }));
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  }, [...BLUE]);
  await expect(box).toHaveValue(/^Pasted:\n!\[\[Pasted image \d{14}\.png\]\]\n$/);
  await page.getByRole('heading', { name: 'Pictures' }).click();
  await expect(page.getByRole('img', { name: /^Pasted image \d{14}\.png$/ })).toBeVisible();
  // Saved, not just shown: both are there after a reload.
  await page.reload();
  await loaded(page, 'board.png');
  await expect(page.getByRole('img', { name: /^Pasted image \d{14}\.png$/ })).toBeVisible();

  // "Add image" at the end of the page: a different picture with a taken name gets a free name;
  // the same picture again reuses the stored one.
  await page.getByLabel('Choose images to add').setInputFiles({ name: 'board.png', mimeType: 'image/png', buffer: BLUE });
  await loaded(page, 'board 1.png');
  await page.reload();
  await expect(page.getByRole('img', { name: 'board 1.png' })).toBeVisible();
  await page.getByLabel('Choose images to add').setInputFiles({ name: 'board.png', mimeType: 'image/png', buffer: RED });
  await expect(page.getByRole('img', { name: 'board.png' })).toHaveCount(2);
  await page.reload();
  await expect(page.getByRole('img', { name: 'board.png' })).toHaveCount(2);
  // Not an image: refused with a reason.
  await page.getByLabel('Choose images to add').setInputFiles({ name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hi') });
  await expect(page.getByRole('alert')).toContainText("isn't an image");

  // Remove the second board from the page; Settings offers to delete it.
  await page.getByRole('img', { name: 'board 1.png' }).click();
  await page.getByRole('textbox', { name: EDIT }).fill('Gone');
  await page.getByRole('heading', { name: 'Pictures' }).click();
  await expect(page.getByRole('img', { name: 'board 1.png' })).toHaveCount(0);
  await page.goto('#/settings');
  const panel = page.getByRole('region', { name: 'Images' });
  await expect(panel).toContainText('3 images');
  await expect(panel).toContainText('1 no longer used');
  await panel.getByRole('button', { name: 'Delete unused images…' }).click();
  await expect(panel.getByRole('alertdialog')).toContainText('board 1.png');
  await panel.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(panel.getByRole('status')).toHaveText('Deleted 1 image.');
  await expect(panel).toContainText('2 images');
  expect(errs).toEqual([]);
});
