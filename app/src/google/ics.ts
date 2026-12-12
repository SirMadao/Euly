// Read-only calendar from Google's "Secret address in iCal format": no Google sign-in, so no hourly
// prompt. Google's feed has no CORS headers, so it is fetched through Dan's own free Cloudflare
// Worker (relay/calendar-proxy.js). The secret address is kept only in this PC's meta and is never
// shown again after saving; anyone with it can read the calendar, like a password.
import ICAL from 'ical.js';
import { londonInstant, normaliseEvents, type CalEvent, type GEvent } from '@euly/shared';
import { getMeta } from '../db/repo';

export const ICS_META = 'calendar.ics';
export const ICS_ID = 'ics';
export type IcsConfig = { proxy: string; url: string };
export const ICS_PATTERN = /^https:\/\/calendar\.google\.com\/calendar\/ical\/[^/]+\/[^/]+\/basic\.ics$/;

const londonMidnight = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return londonInstant(y!, m!, d!, 0); };
const isoDate = (t: ICAL.Time) => `${t.year}-${String(t.month).padStart(2, '0')}-${String(t.day).padStart(2, '0')}`;

export async function icsConfig(): Promise<IcsConfig | null> {
  const v = await getMeta(ICS_META);
  return v ? (JSON.parse(v) as IcsConfig) : null;
}

export async function fetchIcs(c: IcsConfig): Promise<string> {
  let r: Response;
  try {
    r = await fetch(c.proxy, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: c.url }), cache: 'no-store', credentials: 'omit', referrerPolicy: 'no-referrer' });
  } catch {
    throw new Error("Couldn't reach your calendar proxy. Check you're online and the worker address is right.");
  }
  if (!r.ok) throw new Error(r.status === 403 ? 'Your calendar proxy refused this site. Check the worker code was pasted unchanged.' : r.status === 400 ? "That isn't a Google Calendar secret iCal address." : `Couldn't read the calendar (${r.status}). If you reset the secret address in Google, paste the new one.`);
  return r.text();
}

/** Occurrences overlapping [from, to), recurring events expanded with their exceptions. Pure apart from parsing. */
export function parseIcs(text: string, from: number, to: number, colour: string | null): CalEvent[] {
  const root = new ICAL.Component(ICAL.parse(text));
  for (const tz of root.getAllSubcomponents('vtimezone')) ICAL.TimezoneService.register(tz);
  const vevents = root.getAllSubcomponents('vevent');
  const overrides = new Map<string, ICAL.Component[]>();
  for (const v of vevents) if (v.hasProperty('recurrence-id')) { const uid = String(v.getFirstPropertyValue('uid')); overrides.set(uid, [...(overrides.get(uid) ?? []), v]); }
  const items: GEvent[] = [];
  const push = (uid: string, ev: ICAL.Event, s: ICAL.Time, e: ICAL.Time, status: string) => {
    const allDay = s.isDate;
    const startMs = allDay ? londonMidnight(isoDate(s)) : s.toJSDate().getTime();
    const endMs = allDay ? londonMidnight(isoDate(e)) : e.toJSDate().getTime();
    if (startMs >= to || (endMs <= from && endMs !== startMs)) return;
    const transp = String(ev.component.getFirstPropertyValue('transp') ?? '').toUpperCase();
    items.push({
      id: `${uid}@${startMs}`,
      summary: ev.summary ?? '',
      location: ev.location ?? '',
      status: status === 'CANCELLED' ? 'cancelled' : 'confirmed',
      transparency: transp === 'TRANSPARENT' ? 'transparent' : 'opaque',
      start: allDay ? { date: isoDate(s) } : { dateTime: new Date(startMs).toISOString() },
      end: allDay ? { date: isoDate(e) } : { dateTime: new Date(endMs).toISOString() }
    } as GEvent);
  };
  for (const v of vevents) {
    if (v.hasProperty('recurrence-id')) continue;
    const ev = new ICAL.Event(v);
    const uid = ev.uid;
    for (const o of overrides.get(uid) ?? []) ev.relateException(o);
    const status = String(v.getFirstPropertyValue('status') ?? '').toUpperCase();
    if (!ev.isRecurring()) { push(uid, ev, ev.startDate, ev.endDate, status); continue; }
    const it = ev.iterator();
    for (let n = 0, next = it.next(); next && n < 5000; n++, next = it.next()) {
      const d = ev.getOccurrenceDetails(next);
      const st = d.startDate.isDate ? londonMidnight(isoDate(d.startDate)) : d.startDate.toJSDate().getTime();
      if (st >= to) break;
      const oStatus = String(d.item.component.getFirstPropertyValue('status') ?? status).toUpperCase();
      push(uid, d.item, d.startDate, d.endDate, oStatus);
    }
  }
  return normaliseEvents(ICS_ID, items, colour, londonMidnight);
}

export async function readIcs(from: number, to: number, colour: string | null): Promise<CalEvent[]> {
  const c = await icsConfig();
  if (!c) throw new Error('No secret iCal address saved. Add it under Calendar.');
  return parseIcs(await fetchIcs(c), from, to, colour);
}
