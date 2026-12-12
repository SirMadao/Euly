// Cockpit · Calendar: today's agenda from the Google calendars Dan chooses, read-only.
// The last agenda read is kept on this PC so Cockpit still shows it offline or after the
// one-hour Google sign-in expires; it refreshes quietly while the sign-in is still valid.
import { useEffect, useState } from 'react';
import { agenda, londonDate, londonInstant, londonParts, type CalEvent } from '@euly/shared';
import { getMeta, setMeta } from '../db/repo';
import { calendarSignedIn, listCalendars, readEvents, type CalendarInfo } from '../google/calendar';
import { ICS_ID, ICS_META, ICS_PATTERN, fetchIcs } from '../google/ics';
import { inputClass } from '../ui/kit';
import { useLive } from '../ui/hooks';
import { Alert, Button, Panel } from '../ui/kit';
import { time } from '../ui/format';

export const CAL_SELECTED = 'calendar.selected';
export const CAL_CACHE = 'calendar.cache';
// The cache records which calendars it was read from; an agenda from a different selection is never shown.
type Cache = { day: string; fetchedAt: number; events: CalEvent[]; selection?: string };
const selectionKey = (cals: Array<{ id: string }>) => cals.map((c) => c.id).sort().join('\n');

function dayBounds(now: number) {
  const p = londonParts(now);
  const from = londonInstant(p.y, p.mo, p.d, 0);
  const next = londonParts(from + 30 * 3600_000);
  return { day: londonDate(now), from, to: londonInstant(next.y, next.mo, next.d, 0) };
}

/** Today's events from the saved agenda, if it was read today from the calendars now chosen; else null. */
export async function cachedToday(now: number): Promise<CalEvent[] | null> {
  const [sel, raw] = await Promise.all([getMeta(CAL_SELECTED), getMeta(CAL_CACHE)]);
  if (!sel || !raw) return null;
  const c = JSON.parse(raw) as Cache;
  return c.selection === selectionKey(JSON.parse(sel) as CalendarInfo[]) && c.day === dayBounds(now).day ? c.events : null;
}

/**
 * Commitments for the week starting `monday` (a calendar date), grouped by the calendar date
 * each starts on in London (review of PRs 29-34: never by learning day). Days covered by a
 * successful read are `known`; Chronos's week read covers all seven, Cockpit's covers today.
 * Null when no calendars are chosen.
 */
export async function weekCommitments(monday: string): Promise<{ byDay: Map<string, CalEvent[]>; known: Set<string> } | null> {
  const [sel, today, week] = await Promise.all([getMeta(CAL_SELECTED), getMeta(CAL_CACHE), getMeta('chronos.cache')]);
  if (!sel) return null;
  const selection = selectionKey(JSON.parse(sel) as CalendarInfo[]);
  const byDay = new Map<string, CalEvent[]>(), known = new Set<string>();
  const add = (events: CalEvent[]) => { for (const e of events) { const d = e.allDay && e.date ? e.date : londonDate(e.start); byDay.set(d, [...(byDay.get(d) ?? []).filter((x) => x.id !== e.id), e]); } };
  const w = week ? (JSON.parse(week) as { week: string; selection: string; events: CalEvent[] }) : null;
  if (w && w.week === monday && w.selection === selection) {
    for (let i = 0; i < 7; i++) known.add(londonDate(Date.parse(`${monday}T12:00:00Z`) + i * 86_400_000));
    add(w.events);
  }
  const t = today ? (JSON.parse(today) as Cache) : null;
  if (t && t.selection === selection) { known.add(t.day); byDay.set(t.day, []); add(t.events); }
  for (const list of byDay.values()) list.sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start);
  return { byDay, known };
}

export async function refreshCalendar(now = Date.now()): Promise<void> {
  const sel = await getMeta(CAL_SELECTED);
  if (!sel) return;
  const cals = JSON.parse(sel) as CalendarInfo[];
  const selection = selectionKey(cals);
  const { day, from, to } = dayBounds(now);
  const events = await readEvents(cals, from, to);
  // A reply that arrives after the selection changed or Calendar was disconnected is dropped.
  const still = await getMeta(CAL_SELECTED);
  if (!still || selectionKey(JSON.parse(still) as CalendarInfo[]) !== selection) return;
  await setMeta(CAL_CACHE, JSON.stringify({ day, fetchedAt: Date.now(), events, selection } satisfies Cache));
}

const ICS_CAL: CalendarInfo = { id: ICS_ID, summary: 'Google Calendar (secret iCal)', colour: null, primary: true };

/** Paste the worker address and Google's secret iCal address once; checked by a real read before saving. */
function IcsForm({ onDone }: { onDone: () => void }) {
  const [proxy, setProxy] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const save = async () => {
    setErr(null);
    const p = proxy.trim(), u = url.trim();
    if (!/^https:\/\/[^\s/]+\.workers\.dev\/?$/.test(p)) return setErr('The worker address looks like https://something.your-name.workers.dev');
    if (!ICS_PATTERN.test(u)) return setErr('Paste the "Secret address in iCal format" from Google Calendar settings. It ends in /basic.ics.');
    setBusy(true);
    try {
      await fetchIcs({ proxy: p, url: u });
      await setMeta(ICS_META, JSON.stringify({ proxy: p, url: u }));
      await setMeta(CAL_SELECTED, JSON.stringify([ICS_CAL]));
      await refreshCalendar();
      onDone();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-[var(--space-sm)]">
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">No sign-in, read-only. The secret address works like a password: Euly keeps it on this PC only and never shows it again. Setup steps are in the repo under relay/calendar-proxy.js.</p>
      <label className="flex flex-col gap-[var(--space-xs)]">Calendar proxy (your Cloudflare worker)
        <input className={inputClass} value={proxy} onChange={(e) => setProxy(e.target.value)} placeholder="https://euly-calendar.your-name.workers.dev" autoComplete="off" spellCheck={false} />
      </label>
      <label className="flex flex-col gap-[var(--space-xs)]">Secret address in iCal format
        <input className={inputClass} type="password" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" autoComplete="off" spellCheck={false} />
      </label>
      {err && <Alert>{err}</Alert>}
      <span className="flex flex-wrap gap-[var(--space-sm)]"><Button variant="primary" disabled={busy} onClick={save}>{busy ? 'Checking…' : 'Use this address'}</Button><Button onClick={onDone}>Cancel</Button></span>
    </div>
  );
}

export function CalendarPanel({ now }: { now: number }) {
  const sel = useLive(() => getMeta(CAL_SELECTED));
  const cache = useLive(async () => { const v = await getMeta(CAL_CACHE); return v ? (JSON.parse(v) as Cache) : null; });
  const [choosing, setChoosing] = useState<CalendarInfo[] | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ics, setIcs] = useState(false);
  const { day, from, to } = dayBounds(now);
  const chosen = sel.data ? (JSON.parse(sel.data) as CalendarInfo[]) : [];
  const c = cache.data && cache.data.selection === selectionKey(chosen) ? cache.data : null;
  const stale = !c || c.day !== day || now - c.fetchedAt > 10 * 60_000;
  const icsOnly = chosen.length > 0 && chosen.every((x) => x.id === ICS_ID);
  const canQuiet = icsOnly || calendarSignedIn();

  // Quiet refresh: only while Google's sign-in is still valid (no popup without a click).
  useEffect(() => {
    if (sel.data && stale && canQuiet && !busy) void refreshCalendar().catch((e: Error) => setErr(e.message));
  }, [sel.data, stale, busy, canQuiet, Math.floor(now / 60_000)]);

  async function run(f: () => Promise<void>) {
    setBusy(true); setErr(null);
    try { await f(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  const connect = () => run(async () => {
    const list = await listCalendars();
    const current = sel.data ? new Set((JSON.parse(sel.data) as CalendarInfo[]).map((x) => x.id)) : new Set(list.filter((x) => x.primary).map((x) => x.id));
    setPicked(current); setChoosing(list);
  });
  const save = () => run(async () => {
    await setMeta(CAL_SELECTED, JSON.stringify(choosing!.filter((x) => picked.has(x.id))));
    setChoosing(null);
    await refreshCalendar();
  });

  if (choosing) {
    return (
      <Panel title="Choose calendars" description="Euly reads these calendars to show today's agenda. It never changes them.">
        <fieldset className="border-0 p-0 m-0 flex flex-col">
          <legend className="sr-only">Calendars</legend>
          {choosing.map((x) => (
            <label key={x.id} className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]">
              <input type="checkbox" checked={picked.has(x.id)} onChange={(e) => { const n = new Set(picked); if (e.target.checked) n.add(x.id); else n.delete(x.id); setPicked(n); }} />
              {x.colour && <span aria-hidden className="inline-block h-3 w-3 rounded-full" style={{ background: x.colour }} />}
              {x.summary}{x.primary && <span className="text-text-muted"> · main calendar</span>}
            </label>
          ))}
        </fieldset>
        {err && <Alert>{err}</Alert>}
        <div className="flex gap-[var(--space-sm)]"><Button variant="primary" disabled={busy || picked.size === 0} onClick={save}>{busy ? 'Reading…' : 'Show these calendars'}</Button><Button onClick={() => setChoosing(null)}>Cancel</Button></div>
      </Panel>
    );
  }

  if (ics) return <Panel title="Calendar without sign-in"><IcsForm onDone={() => setIcs(false)} /></Panel>;

  if (!sel.data) {
    return (
      <Panel title="Calendar" description="See today's events from Google Calendar. Read-only: Euly never adds or changes events.">
        {err && <Alert>{err}</Alert>}
        <Button className="self-start" disabled={busy} onClick={connect}>{busy ? 'Connecting…' : 'Connect Google Calendar'}</Button>
        <button type="button" className="btn-inline self-start" onClick={() => setIcs(true)}>Or use a secret iCal address (no sign-in)</button>
      </Panel>
    );
  }

  const rows = c && c.day === day ? agenda(c.events, from, to, now) : null;
  const names = new Map((JSON.parse(sel.data) as CalendarInfo[]).map((x) => [x.id, x.summary]));
  const when = (e: CalEvent) => (e.allDay ? 'All day' : `${e.start < from ? 'Until' : time(e.start)}${e.start < from ? ` ${time(e.end)}` : `–${e.end >= to ? 'tomorrow' : time(e.end)}`}`);
  return (
    <Panel title="Today's calendar" actions={<Button disabled={busy} onClick={() => run(() => refreshCalendar())}>{busy ? 'Refreshing…' : 'Refresh'}</Button>}>
      {err && <Alert tone="warning">{err}</Alert>}
      {!rows ? (
        <p className="m-0 text-text-muted">{c ? `Last read ${new Date(c.fetchedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}. Refresh to load today.` : 'Refresh to load today.'}</p>
      ) : rows.length === 0 ? <p className="m-0 text-text-muted">Nothing on your calendar today.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
          {rows.map((e) => (
            <li key={`${e.calendarId}:${e.id}`} className={`flex flex-wrap gap-x-[var(--space-sm)] items-baseline ${e.state === 'done' ? 'text-text-muted' : ''}`}>
              {e.colour && <span aria-hidden className="inline-block h-2.5 w-2.5 rounded-full self-center" style={{ background: e.colour }} />}
              <span className="clock min-w-[7.5rem]">{when(e)}</span>
              <span className={e.state === 'now' ? 'font-[number:var(--weight-semibold)]' : undefined}>{e.title}</span>
              {e.state === 'now' && <span style={{ color: 'var(--accent)' }}>· Now</span>}
              {e.state === 'next' && <span className="text-text-muted">· Next</span>}
              {e.location && <span className="text-text-muted text-[length:var(--size-caption)]">· {e.location}</span>}
              {names.size > 1 && <span className="text-text-muted text-[length:var(--size-caption)]">· {names.get(e.calendarId)}</span>}
            </li>
          ))}
        </ul>
      )}
      {c && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">As at {time(c.fetchedAt)}{stale && !canQuiet ? ' · press Refresh to update (Google asks you to sign in about once an hour)' : ''}</p>}
      <span className="flex flex-wrap gap-[var(--space-md)]">
        {icsOnly ? (
          <button type="button" className="btn-inline" onClick={() => run(async () => { await setMeta(ICS_META, ''); await setMeta(CAL_SELECTED, ''); await setMeta(CAL_CACHE, ''); })}>Stop using the iCal address</button>
        ) : (
          <>
            <button type="button" className="btn-inline" onClick={connect}>Choose calendars</button>
            <button type="button" className="btn-inline" onClick={() => setIcs(true)}>Use a secret iCal address (no sign-in)</button>
          </>
        )}
      </span>
    </Panel>
  );
}
