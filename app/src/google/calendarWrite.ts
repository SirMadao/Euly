// Google Calendar writes for Chronos (design/screens/chronos.md). Every call here follows a preview
// Dan confirmed. Each published event carries a private extended property eulyBlock=<plan id>, so
// an uncertain result is reconciled by looking the event up before any retry: a timeout can never
// create a second copy. Learning notes are never sent.
import { CALENDAR_EVENTS, getToken } from './auth';
import { explainGoogleError } from './sheets';

const API = 'https://www.googleapis.com/calendar/v3';
export type Draft = { title: string; start: number; end: number };
export type Published = { eventId: string; etag: string | null; title: string; start: number; end: number };
export type WriteResult = { ok: true; event: Published } | { ok: false; kind: 'unconfirmed' | 'changed' | 'gone' | 'error'; message: string; remote?: Published };

type GE = { id: string; etag?: string; summary?: string; start?: { dateTime?: string }; end?: { dateTime?: string }; status?: string };
const toPublished = (e: GE): Published => ({ eventId: e.id, etag: e.etag ?? null, title: e.summary ?? '', start: Date.parse(e.start?.dateTime ?? ''), end: Date.parse(e.end?.dateTime ?? '') });

/** What is sent: title, start, end and time zone. Visibility is the calendar's default; no description. */
export const body = (blockId: string, d: Draft) => ({
  summary: d.title,
  start: { dateTime: new Date(d.start).toISOString(), timeZone: 'Europe/London' },
  end: { dateTime: new Date(d.end).toISOString(), timeZone: 'Europe/London' },
  extendedProperties: { private: { eulyBlock: blockId } }
});

async function req(method: string, url: string, b?: unknown, headers: Record<string, string> = {}): Promise<{ status: number; json: unknown }> {
  const t = await getToken(CALENDAR_EVENTS);
  const r = await fetch(url, { method, headers: { Authorization: `Bearer ${t}`, ...(b ? { 'Content-Type': 'application/json' } : {}), ...headers }, body: b ? JSON.stringify(b) : undefined });
  return { status: r.status, json: r.status === 204 ? null : await r.json().catch(() => null) };
}
const events = (calendarId: string) => `${API}/calendars/${encodeURIComponent(calendarId)}/events`;

/** The event Euly published for this plan, if one exists (the reconcile step). */
export async function findPublished(calendarId: string, blockId: string): Promise<Published | null> {
  const r = await req('GET', `${events(calendarId)}?privateExtendedProperty=${encodeURIComponent(`eulyBlock=${blockId}`)}&showDeleted=false&maxResults=5`);
  if (r.status !== 200) throw new Error(explainGoogleError(r.status, r.json as never, 'calendar'));
  const items = ((r.json as { items?: GE[] }).items ?? []).filter((e) => e.status !== 'cancelled');
  return items[0] ? toPublished(items[0]) : null;
}

/** Create the event. Any failure without a clear refusal is 'unconfirmed': check before retrying. */
export async function addEvent(calendarId: string, blockId: string, d: Draft): Promise<WriteResult> {
  try {
    const r = await req('POST', events(calendarId), body(blockId, d));
    if (r.status === 200) return { ok: true, event: toPublished(r.json as GE) };
    if (r.status >= 500) return { ok: false, kind: 'unconfirmed', message: 'Google did not confirm the event. Check calendar before trying again.' };
    return { ok: false, kind: 'error', message: explainGoogleError(r.status, r.json as never, 'calendar') };
  } catch (e) {
    if (/not granted|popup|closed/i.test((e as Error).message)) return { ok: false, kind: 'error', message: (e as Error).message };
    return { ok: false, kind: 'unconfirmed', message: 'The connection dropped before Google answered. Check calendar before trying again.' };
  }
}

/** Update only if the event is still the version Euly last saw (If-Match); otherwise show both versions. */
export async function updateEvent(calendarId: string, blockId: string, known: Published, d: Draft): Promise<WriteResult> {
  try {
    const r = await req('PATCH', `${events(calendarId)}/${encodeURIComponent(known.eventId)}`, body(blockId, d), known.etag ? { 'If-Match': known.etag } : {});
    if (r.status === 200) return { ok: true, event: toPublished(r.json as GE) };
    if (r.status === 412) return { ok: false, kind: 'changed', message: 'The event was changed in Google Calendar since Euly published it.', remote: (await findPublished(calendarId, blockId)) ?? undefined };
    if (r.status === 404 || r.status === 410) return { ok: false, kind: 'gone', message: 'The event no longer exists in Google Calendar.' };
    if (r.status >= 500) return { ok: false, kind: 'unconfirmed', message: 'Google did not confirm the update. Check calendar before trying again.' };
    return { ok: false, kind: 'error', message: explainGoogleError(r.status, r.json as never, 'calendar') };
  } catch {
    return { ok: false, kind: 'unconfirmed', message: 'The connection dropped before Google answered. Check calendar before trying again.' };
  }
}

export async function removeEvent(calendarId: string, known: Published): Promise<WriteResult> {
  try {
    const r = await req('DELETE', `${events(calendarId)}/${encodeURIComponent(known.eventId)}`, undefined, known.etag ? { 'If-Match': known.etag } : {});
    if (r.status === 204 || r.status === 200 || r.status === 410 || r.status === 404) return { ok: true, event: known };
    if (r.status === 412) return { ok: false, kind: 'changed', message: 'The event was changed in Google Calendar since Euly published it, so it was not removed.' };
    return { ok: false, kind: r.status >= 500 ? 'unconfirmed' : 'error', message: r.status >= 500 ? 'Google did not confirm the removal. Check calendar.' : explainGoogleError(r.status, r.json as never, 'calendar') };
  } catch {
    return { ok: false, kind: 'unconfirmed', message: 'The connection dropped before Google answered. Check calendar.' };
  }
}
