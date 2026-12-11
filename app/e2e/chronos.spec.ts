import { expect, test } from '@playwright/test';
import { activity, errors } from './helpers';

test('Chronos: plan a Pomodoro block, handle clock changes, link a session and compare planned with actual', async ({ page }) => {
  const errs = errors(page);
  await page.clock.install({ time: new Date('2027-01-13T09:00:00Z') });
  await activity(page, 'Maths');

  // An intention from Mission Control, scheduled by the block below.
  await page.goto('#/mission');
  await page.getByLabel('Intended action').fill('Two sessions on vectors');
  await page.getByRole('button', { name: 'Add intention' }).click();
  await expect(page.getByText('Unscheduled')).toBeVisible();
  await page.getByRole('link', { name: 'Plan the week in Chronos' }).click();

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Chronos');
  await expect(page.getByText(/Availability unknown: calendar not read for this week/)).toBeVisible();
  await page.getByRole('button', { name: 'Plan a block' }).click();
  await page.getByLabel('Title').fill('Vectors');
  await page.getByLabel('Subject or activity').selectOption({ label: 'Maths' });

  // Clock changes are explicit.
  await page.getByLabel('Date').fill('2027-03-28');
  await page.getByLabel('Start (London time)').fill('01:30');
  await expect(page.getByText(/doesn't exist on 28 March 2027/)).toBeVisible();

  await page.getByLabel('Date').fill('2027-01-13');
  await page.getByLabel('Start (London time)').fill('10:15');
  const preview = page.getByRole('region', { name: 'Preview' });
  await expect(preview).toContainText('10:15–11:10 GMT');
  await expect(preview).toContainText('50 minutes planned focus · 55 minutes occupied');
  await page.getByLabel('Mission Control intention (this week)').selectOption({ label: 'Two sessions on vectors' });
  await page.getByRole('button', { name: 'Save local plan' }).click();
  await expect(page.getByRole('heading', { name: 'Vectors', level: 3 })).toBeFocused();
  await expect(page.getByText('No linked session')).toBeVisible();

  // Study 10:20 to 11:01, then link it.
  await page.clock.setFixedTime(new Date('2027-01-13T10:20:00Z'));
  await activity(page, 'Maths');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.clock.setFixedTime(new Date('2027-01-13T11:01:00Z'));
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.getByRole('button', { name: 'Finish' }).click();
  await expect(page.getByRole('button', { name: 'Start' })).toBeVisible();

  await page.goto('#/chronos');
  await page.getByRole('button', { name: /^Vectors, 13 January 2027 10:15–11:10, local plan/ }).click();
  await page.getByRole('button', { name: 'Link this session' }).click();
  await expect(page.getByText('41 of 50 planned minutes')).toBeVisible();
  await expect(page.getByText('Credited focus in plans')).toBeVisible();

  // Writing to Google is a separate, reviewed step; nothing is sent here.
  await expect(page.getByRole('button', { name: 'Review Google Calendar write' })).toBeVisible();

  await page.goto('#/mission');
  await expect(page.getByRole('link', { name: /Scheduled · Wed/ })).toBeVisible();
  expect(errs).toEqual([]);
});
