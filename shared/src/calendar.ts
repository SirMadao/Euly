// Google Calendar, read-only. Events are normalised from the API's JSON and shown as today's
// agenda in Cockpit. Euly never creates, edits or responds to events.

export type CalEvent = { id: string; calendarId: string; title: string; start: number; end: number; allDay: boolean; date: string | null; endDate: string | null; location: string; colour: string | null; busy?: boolean; eulyBlock?: string | null };

type GTime = { dateTime?: string; date?: string };
export type GEvent = { id?: string; status?: string; summary?: string; location?: string; start?: GTime; end?: GTime; attendees?: Array<{ self?: boolean; responseStatus?: string }>; eventType?: string; transparency?: string; extendedProperties?: { private?: Record<string, string> } };

/** All-day dates are London calendar dates; timed events use their own offset. Cancelled, declined and working-location entries are left out. */
export function normaliseEvents(calendarId: string, items: GEvent[], colour: string | null, londonMidnight: (isoDate: string) => number): CalEvent[] {
  const out: CalEvent[] = [];
  for (const e of items) {
    if (!e.id || e.status === 'cancelled' || e.eventType === 'workingLocation') continue;
    if (e.attendees?.some((a) => a.self && a.responseStatus === 'declined')) continue;
    const allDay = !!e.start?.date && !e.start?.dateTime;
    const start = allDay ? londonMidnight(e.start!.date!) : Date.parse(e.start?.dateTime ?? '');
    const end = allDay ? londonMidnight(e.end?.date ?? e.start!.date!) : Date.parse(e.end?.dateTime ?? e.start?.dateTime ?? '');
    if (!Number.isFinite(start) || !Number.isFinite(end)) continue;
    out.push({ id: e.id, calendarId, title: e.summary?.trim() || '(No title)', start, end: Math.max(end, start), allDay, date: allDay ? e.start!.date! : null, endDate: allDay ? e.end?.date ?? null : null, location: e.location?.trim() ?? '', colour, busy: e.transparency !== 'transparent', eulyBlock: e.extendedProperties?.private?.eulyBlock ?? null });
  }
  return out;
}

export type AgendaRow = CalEvent & { state: 'done' | 'now' | 'next' | 'later' };
/** Today's events between `from` and `to`: all-day first, then by start; marks what's on now and the next one. */
export function agenda(events: CalEvent[], from: number, to: number, now: number): AgendaRow[] {
  const seen = new Set<string>();
  const today = events.filter((e) => e.start < to && (e.end > from || (e.end === e.start && e.start >= from)))
    .filter((e) => { const k = `${e.calendarId}:${e.id}`; if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start || a.title.localeCompare(b.title));
  let nextSet = false;
  return today.map((e) => {
    if (e.allDay) return { ...e, state: 'later' as const };
    if (e.end <= now && e.end > e.start) return { ...e, state: 'done' as const };
    if (e.start <= now && now < e.end) return { ...e, state: 'now' as const };
    if (!nextSet && e.start > now) { nextSet = true; return { ...e, state: 'next' as const }; }
    return { ...e, state: 'later' as const };
  });
}
