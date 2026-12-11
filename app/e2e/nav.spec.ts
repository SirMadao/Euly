import { test, expect } from '@playwright/test';

test('main menu lists every module in groups, and sub-pages keep their parent highlighted', async ({ page }) => {
  await page.goto('./#/cockpit');
  const nav = page.getByRole('navigation', { name: 'Main' }).first();
  const groups: Record<string, string[]> = {
    Today: ['Cockpit', 'Sanctuary', 'Chronos', 'Rhythm'],
    'Learn and build': ['Academy', 'Forge', 'Athena'],
    Direction: ['Mission Control', 'Bushido'],
    Progress: ['Observatory', 'Odyssey', 'Ascension']
  };
  for (const [g, items] of Object.entries(groups)) {
    const group = nav.getByRole('group', { name: g });
    for (const name of items) await expect(group.getByRole('link', { name, exact: true })).toBeVisible();
  }
  await nav.getByRole('link', { name: 'Bushido', exact: true }).click();
  await expect(page).toHaveURL(/#\/bushido/);
  await page.goto('./#/xp');
  await expect(nav.getByRole('link', { name: 'Odyssey', exact: true })).toHaveAttribute('aria-current', 'location');
});
