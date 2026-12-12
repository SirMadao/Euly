// Google Calendar: list calendars and read events in a time range (read-only). Writing lives in
// calendarWrite.ts and happens only after a confirmed preview in Chronos.
import { londonInstant, normaliseEvents, type CalEvent, type GEvent } from '@euly/shared';
import { CALENDAR_READONLY, getToken, hasToken } from './auth';
import { explainGoogleError } from './sheets';
import { ICS_ID, readIcs } from './ics';

export type CalendarInfo = { id: string; summary: string; colour: string | null; primary: boolean };
const API = 'https://www.googleapis.com/calendar/v3';

async function call<T>(url: string, t: string): Promise<T> {
  let r: Response;
  try { r = await fetch(url, { headers: { Authorization: `Bearer ${t}` } }); } catch { throw new Error("Couldn't reach Google Calendar. Check your connection; your last saved agenda is still shown."); }
  if (!r.ok) throw new Error(explainGoogleError(r.status, await r.json().catch(() => null), 'calendar'));
  return r.json() as Promise<T>;
}

export const calendarSignedIn = () => hasToken(CALENDAR_READONLY);

export async function listCalendars(minRole: 'reader' | 'writer' = 'reader'): Promise<CalendarInfo[]> {
  const t = await getToken(CALENDAR_READONLY);
  const out: CalendarInfo[] = [];
  let page: string | undefined;
  do {
    const r = await call<{ items: Array<{ id: string; summary?: string; summaryOverride?: string; backgroundColor?: string; primary?: boolean; hidden?: boolean }>; nextPageToken?: string }>(`${API}/users/me/calendarList?minAccessRole=${minRole}&maxResults=250${page ? `&pageToken=${encodeURIComponent(page)}` : ''}`, t);
    for (const c of r.items) if (!c.hidden) out.push({ id: c.id, summary: c.summaryOverride ?? c.summary ?? c.id, colour: c.backgroundColor ?? null, primary: !!c.primary });
    page = r.nextPageToken;
  } while (page);
  return out.sort((a, b) => Number(b.primary) - Number(a.primary) || a.summary.localeCompare(b.summary));
}

const londonMidnight = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return londonInstant(y!, m!, d!, 0); };

/** Events overlapping [from, to) from each chosen calendar, recurring events expanded. */
export async function readEvents(calendars: CalendarInfo[], from: number, to: number): Promise<CalEvent[]> {
  // The secret-iCal "calendar" needs no Google sign-in; ask for a token only if a real one is chosen.
  const ics = calendars.find((c) => c.id === ICS_ID);
  const google = calendars.filter((c) => c.id !== ICS_ID);
  const t = google.length ? await getToken(CALENDAR_READONLY) : '';
  const all = await Promise.all([...(ics ? [readIcs(from, to, ics.colour)] : []), ...google.map(async (c) => {
    const items: GEvent[] = [];
    let page: string | undefined;
    do {
      const q = new URLSearchParams({ timeMin: new Date(from).toISOString(), timeMax: new Date(to).toISOString(), singleEvents: 'true', orderBy: 'startTime', maxResults: '250', ...(page ? { pageToken: page } : {}) });
      const r = await call<{ items: GEvent[]; nextPageToken?: string }>(`${API}/calendars/${encodeURIComponent(c.id)}/events?${q}`, t);
      items.push(...r.items);
      page = r.nextPageToken;
    } while (page);
    return normaliseEvents(c.id, items, c.colour, londonMidnight);
  })]);
  return all.flat();
}
