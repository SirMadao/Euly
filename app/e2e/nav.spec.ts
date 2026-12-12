import { test, expect } from '@playwright/test';

test('main menu: six v3 groups, collapsible, parent highlight, Ctrl+K search', async ({ page }) => {
  await page.goto('./#/cockpit');
  const nav = page.getByRole('navigation', { name: 'Main' }).first();
  const groups: Record<string, string[]> = {
    Command: ['Cockpit', 'Chronos', 'Mission Control', 'Sanctuary'],
    Knowledge: ['Cortex', 'Academy', 'Athena'],
    Development: ['Ascension', 'Forge', 'Bushido'],
    Lifestyle: ['Athlete', 'Rhythm'],
    Progression: ['Odyssey'],
    Intelligence: ['Observatory']
  };
  for (const [g, items] of Object.entries(groups)) {
    const group = nav.getByRole('group', { name: g });
    for (const name of items) await expect(group.getByRole('link', { name, exact: true })).toBeVisible();
  }
  // Collapse and reopen a group.
  const dev = nav.getByRole('button', { name: 'Development' });
  await dev.click();
  await expect(dev).toHaveAttribute('aria-expanded', 'false');
  await expect(nav.getByRole('link', { name: 'Forge', exact: true })).toBeHidden();
  await dev.click();
  await nav.getByRole('link', { name: 'Bushido', exact: true }).click();
  await expect(page).toHaveURL(/#\/bushido/);
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toContainText('Development');

  // Sub-page keeps its parent highlighted and in the breadcrumb.
  await page.goto('./#/xp');
  await expect(nav.getByRole('link', { name: 'Odyssey', exact: true })).toHaveAttribute('aria-current', 'location');
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Odyssey' })).toBeVisible();

  // Ctrl+K search: type, arrow, Enter; Escape returns focus.
  await page.keyboard.press('Control+k');
  const box = page.getByRole('combobox');
  await expect(box).toBeFocused();
  await box.pressSequentially('rhy');
  await expect(box).toHaveValue('rhy');
  await expect(page.getByRole('option')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#\/rhythm/);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const search = nav.locator('xpath=..').getByRole('button', { name: /^Search/ });
  await search.click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(search).toBeFocused();
});
