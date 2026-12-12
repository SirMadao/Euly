import { expect, test } from '@playwright/test';
import { errors } from './helpers';

test('Cortex: captures become notes, links resolve with backlinks and graph, rename rewrites links, search, orphans, remove and undo', async ({ page }) => {
  const errs = errors(page);
  // A capture from Cockpit and one from the Sanctuary distraction pad both reach the Cortex Inbox.
  await page.goto('#/cockpit');
  await page.getByRole('textbox', { name: 'Quick capture' }).fill('Queue\nFirst in, first out.');
  await page.getByRole('button', { name: /^Save/ }).first().click();
  await expect(page.getByText(/Saved/).first()).toBeVisible();
  await page.goto('#/sanctuary');
  await page.getByRole('textbox', { name: 'Distraction pad' }).fill('Revise Dijkstra');
  await page.getByRole('button', { name: 'Save to Inbox' }).click();
  await expect(page.getByText('Saved to Inbox.')).toBeVisible();

  await page.goto('#/cockpit');
  await page.getByRole('link', { name: 'Open Inbox' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Cortex');
  const inbox = page.getByRole('region', { name: 'Inbox' });
  await expect(inbox.getByText('Revise Dijkstra')).toBeVisible();
  await inbox.getByRole('button', { name: /^Make a note from: Queue/ }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Queue');
  await expect(page.getByLabel('Note text (Markdown)')).toHaveValue('Queue\nFirst in, first out.');

  // A second note that links to the first.
  const vault = page.getByRole('navigation', { name: 'Vault' });
  await vault.getByRole('button', { name: 'New note' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Untitled');
  await page.getByRole('textbox', { name: 'Title' }).fill('Graph traversal');
  await page.getByLabel('Note text (Markdown)').fill('## Breadth-first search\n\nVisit neighbours using a [[Queue]].\n\nSee [[Adjacency list]].');
  await page.keyboard.press('Control+s');
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
  const preview = page.getByRole('region', { name: 'Preview' });
  await expect(preview.getByRole('heading', { name: 'Breadth-first search' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Outline' })).toContainText('Breadth-first search');
  await expect(page.getByRole('region', { name: 'Links to' })).toContainText('Adjacency list (no note yet)');

  // Follow the link: Queue opens in a tab and shows the backlink.
  await preview.getByRole('link', { name: 'Queue' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Queue');
  await expect(page.getByRole('region', { name: 'Linked from' }).getByRole('link', { name: 'Graph traversal' })).toBeVisible();
  await expect(page.getByRole('tablist', { name: 'Open notes' }).getByRole('tab')).toHaveCount(2);

  // Rename Queue: the link in Graph traversal follows.
  await page.getByRole('textbox', { name: 'Title' }).fill('FIFO queue');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Saved' })).toBeVisible();
  await page.getByRole('tab', { name: 'Graph traversal' }).click();
  await expect(page.getByLabel('Note text (Markdown)')).toHaveValue(/\[\[FIFO queue\]\]/);

  // Missing link: create it from the preview.
  await page.getByRole('region', { name: 'Preview' }).getByRole('button', { name: 'Create “Adjacency list”' }).click();
  await expect(page.getByRole('textbox', { name: 'Title' })).toHaveValue('Adjacency list');

  // Search and orphans.
  await vault.getByLabel('Search notes').fill('neighbours');
  await expect(vault.getByRole('list', { name: 'Notes' }).getByRole('button')).toHaveCount(1);
  await vault.getByLabel('Search notes').fill('');
  await vault.getByRole('button', { name: /^Inbox/ }).click();
  await page.getByRole('region', { name: 'Inbox' }).getByRole('button', { name: /^Make a note from: Revise Dijkstra/ }).click();
  await vault.getByRole('button', { name: /^Orphaned notes \(1\)/ }).click();
  await expect(vault.getByRole('list', { name: 'Notes' })).toHaveText('Revise Dijkstra');
  await vault.getByRole('button', { name: /^Orphaned notes/ }).click();

  // Graph view lists relationships.
  await vault.getByRole('button', { name: 'Graph', exact: true }).click();
  const graph = page.getByRole('region', { name: 'Graph', exact: true }).first();
  await expect(graph.getByRole('list', { name: 'All relationships' })).toContainText('Graph traversal links to FIFO queue');

  // Remove and undo.
  await graph.getByRole('button', { name: 'Open Revise Dijkstra' }).click();
  await page.getByRole('button', { name: 'Remove note…' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(vault.getByRole('list', { name: 'Notes' }).getByText('Revise Dijkstra')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(vault.getByRole('list', { name: 'Notes' }).getByText('Revise Dijkstra')).toBeVisible();

  // The Inbox is empty now; the old Inbox page agrees.
  await page.goto('#/inbox');
  await expect(page.getByText('Nothing captured yet.')).toBeVisible();
  expect(errs).toEqual([]);
});
