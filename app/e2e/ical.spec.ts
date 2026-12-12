import { expect, test } from '@playwright/test';
import { activity, errors } from './helpers';

const SECRET = 'https://calendar.google.com/calendar/ical/me%40example.com/private-abc123/basic.ics';
const PROXY = 'https://euly-calendar.test.workers.dev';
const ICS = [
  'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//test//EN',
  'BEGIN:VTIMEZONE', 'TZID:Europe/London',
  'BEGIN:STANDARD', 'DTSTART:19701025T020000', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
  'BEGIN:DAYLIGHT', 'DTSTART:19700329T010000', 'TZOFFSETFROM:+0000', 'TZOFFSETTO:+0100', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
  'END:VTIMEZONE',
  'BEGIN:VEVENT', 'UID:daily-1', 'SUMMARY:Daily piano', 'DTSTART;TZID=Europe/London:20260101T120000', 'DTEND;TZID=Europe/London:20260101T130000', 'RRULE:FREQ=DAILY', 'END:VEVENT',
  'BEGIN:VEVENT', 'UID:old-1', 'SUMMARY:Long gone', 'DTSTART:20200101T100000Z', 'DTEND:20200101T110000Z', 'END:VEVENT',
  'END:VCALENDAR'
].join('\r\n');

test('calendar from a secret iCal address: no Google sign-in, recurring events expanded, address never shown again', async ({ page }) => {
  const errs = errors(page);
  let body = '';
  await page.route(`${PROXY}/**`, async (route) => {
    body = route.request().postData() ?? '';
    await route.fulfill({ status: 200, contentType: 'text/calendar', headers: { 'Access-Control-Allow-Origin': '*' }, body: ICS });
  });
  await page.goto('#/cockpit');
  await page.getByRole('button', { name: 'Or use a secret iCal address (no sign-in)' }).click();
  await page.getByLabel('Calendar proxy (your Cloudflare worker)').fill(PROXY);
  await page.getByLabel('Secret address in iCal format').fill('https://example.com/nope.ics');
  await page.getByRole('button', { name: 'Use this address' }).click();
  await expect(page.getByText('It ends in /basic.ics')).toBeVisible();
  await page.getByLabel('Secret address in iCal format').fill(SECRET);
  await page.getByRole('button', { name: 'Use this address' }).click();
  const panel = page.getByRole('region', { name: "Today's calendar" });
  await expect(panel.getByText('Daily piano')).toBeVisible();
  await expect(panel.getByText('12:00–13:00')).toBeVisible();
  await expect(panel.getByText('Long gone')).toHaveCount(0);
  expect(JSON.parse(body)).toEqual({ url: SECRET });
  await expect(page.getByText(SECRET)).toHaveCount(0);
  await panel.getByRole('button', { name: 'Stop using the iCal address' }).click();
  await expect(page.getByRole('button', { name: 'Connect Google Calendar' })).toBeVisible();
  expect(errs).toEqual([]);
});

test('an archived activity can be deleted with its history after a clear confirmation', async ({ page }) => {
  await activity(page, 'Computer');
  await page.getByRole('button', { name: 'Start' }).click();
  await page.getByRole('button', { name: 'Finish' }).click();
  await page.getByRole('button', { name: 'Manage subjects and activities' }).click();
  await page.getByRole('button', { name: 'Remove Computer' }).click();
  await page.getByRole('button', { name: 'Archive Computer' }).click();
  await page.getByRole('button', { name: 'Delete Computer', exact: true }).click();
  await expect(page.getByRole('alertdialog')).toContainText('1 session');
  await expect(page.getByRole('alertdialog')).toContainText("can't be undone");
  await page.getByRole('button', { name: 'Delete Computer and its history' }).click();
  await expect(page.getByText('Computer and its history deleted.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restore Computer' })).toHaveCount(0);
});
