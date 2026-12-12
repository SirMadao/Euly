import './week-cells.css';
// Chronos (design/screens/chronos.md): a realistic place in the week for the next topic or practice.
// Calendar commitments are read-only; a planned block is an intention until the timer records it.
// Google Calendar is written only from a named, confirmed preview (calendarWrite.ts).
import { CalendarDays, ChartColumn, Lightbulb } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  EXAM_WINDOW, SUBJECT_TABS, candidateSessions, comparison, comparisonText, dateLabel, dayBounds, findSlots, learningDayKey, londonDateOf, londonTimeOf, occupiedEnd,
  overlaps, plannedByDay, plannedFocusMs, practiceSuggestions, reviseNext, scopeToPaper, scoreSentence, segments, timingProblem, wallTime, weekDays, zoneOf,
  type Busy, type CalEvent, type Timing
} from '@euly/shared';
import {
  blockLinks, chronosFacts, deleteBlock, getMeta, linkSession, listActivities, listBlocks, listExams, listIntentions, listStudios, saveBlock, setBlockRemote, setMeta,
  studioEvidence, type Block, type BlockSource, type Remote
} from '../db/repo';
import { listCalendars, readEvents, type CalendarInfo } from '../google/calendar';
import { addEvent, findPublished, removeEvent, updateEvent, type Published } from '../google/calendarWrite';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, Swatch, inputClass } from '../ui/kit';
import { duration } from '../ui/format';
import { useTracker } from './Academy';
import { CAL_SELECTED } from './CalendarPanel';
import { Metric } from './Observatory';

const MIN = 60_000;
const CACHE = 'chronos.cache';
const AVAIL = 'chronos.availability';
type Cache = { week: string; fetchedAt: number; selection: string; events: CalEvent[] };
type Prefill = Partial<Pick<Block, 'activityId' | 'title' | 'source' | 'intentionId'>> & { date?: string };
const DEFAULT_TIMING: Timing = { mode: 'pomodoro', focusMin: 25, rounds: 2, shortBreak: 5, longBreak: 15, longAfter: null };
const hm = (ms: number) => londonTimeOf(ms);
const weekdayLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const shiftDate = (date: string, days: number) => { const d = new Date(`${date}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + days); return d.toISOString().slice(0, 10); };
const selectionKey = (cals: Array<{ id: string }>) => cals.map((c) => c.id).sort().join('\n');

export function Chronos() {
  const now = useNow(60000);
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const [anchor, setAnchor] = useState(q.get('week') ?? learningDayKey(now));
  const days = useMemo(() => weekDays(dayBounds(anchor).start + 3600_000), [anchor]);
  const from = dayBounds(days[0]!).start, to = dayBounds(days[6]!).end;
  const blocks = useLive(() => listBlocks(from, to), [from]);
  const sel = useLive(async () => { const v = await getMeta(CAL_SELECTED); return v ? (JSON.parse(v) as CalendarInfo[]) : []; });
  const cache = useLive(async () => { const v = await getMeta(CACHE); return v ? (JSON.parse(v) as Cache) : null; });
  const avail = useLive(async () => { const v = await getMeta(AVAIL); return v ? (JSON.parse(v) as { from: string; to: string }) : { from: '16:00', to: '21:30' }; });
  const facts = useLive(() => chronosFacts(Date.now()), [Math.floor(now / 60000)]);
  const links = useLive(blockLinks);
  const acts = useLive(() => listActivities(true));
  const intentions = useLive(() => listIntentions(days[0]!), [days[0]]);
  const [view, setView] = useState<'week' | 'agenda'>(() => (matchMedia('(min-width: 80rem)').matches ? 'week' : 'agenda'));
  const [selected, setSelected] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ block: Block | null; prefill: Prefill } | null>(null);
  const [calMsg, setCalMsg] = useState<string | null>(null);
  const [busyFetch, setBusyFetch] = useState(false);
  const detail = useRef<HTMLHeadingElement>(null);

  const selection = selectionKey(sel.data ?? []);
  const calKnown = cache.data && cache.data.week === days[0] && cache.data.selection === selection ? cache.data : null;
  const ownIds = new Set((blocks.data ?? []).map((b) => b.id));
  // A published block appearing in the Google feed occupies the week once (as the plan).
  const events = (calKnown?.events ?? []).filter((e) => !(e.eulyBlock && ownIds.has(e.eulyBlock)));
  const busy: Busy[] = [
    ...events.filter((e) => e.busy !== false).map((e) => ({ start: e.start, end: e.end, title: e.title, kind: 'calendar' as const, allDay: e.allDay })),
    ...(blocks.data ?? []).map((b) => ({ start: b.startAt, end: b.endAt, title: b.title, kind: 'plan' as const }))
  ];

  async function refresh() {
    setCalMsg(null);
    if (!sel.data?.length) { setCalMsg('Choose your calendars first in Cockpit or Settings (Connect calendar).'); return; }
    setBusyFetch(true);
    try {
      const ev = await readEvents(sel.data, from, to);
      await setMeta(CACHE, JSON.stringify({ week: days[0]!, fetchedAt: Date.now(), selection, events: ev } satisfies Cache));
    } catch (e) { setCalMsg(`${(e as Error).message} Availability for this week is unknown until a read succeeds.`); }
    finally { setBusyFetch(false); }
  }

  if (!blocks.data || !acts.data || !avail.data || !facts.data || !links.data) return <p className="text-text-muted">Loading…</p>;
  const block = blocks.data.find((b) => b.id === selected) ?? null;
  const open = (id: string) => { setSelected(id); setEditing(null); };

  return (
    <div className="euly-view euly-night hud chronos-view flex flex-col gap-[var(--space-xl)]">
      <div className="panel rounded-panel border border-surface-raised bg-surface p-[var(--space-lg)] xl:p-[var(--space-xl)] euly-lead flex flex-col gap-[var(--space-md)] min-w-0 [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center justify-between gap-[var(--space-md)]">
          <a href="#/mission">Back to Mission Control</a>
          <div className="flex flex-wrap gap-[var(--space-xs)]" role="group" aria-label="Week">
            <Button onClick={() => setAnchor(shiftDate(days[0]!, -7))}>Previous week</Button>
            <Button onClick={() => setAnchor(learningDayKey(Date.now()))}>This week</Button>
            <Button onClick={() => setAnchor(shiftDate(days[0]!, 7))}>Next week</Button>
          </div>
        </div>
        <div className="period-heading flex flex-wrap items-center justify-between gap-[var(--space-md)]">
          <h2 className="flex items-center gap-[var(--space-sm)]"><CalendarDays aria-hidden className="icon text-accent" />{dateLabel(days[0]!, false)} to {dateLabel(days[6]!)}{Intl.DateTimeFormat().resolvedOptions().timeZone !== 'Europe/London' && ' · Europe/London'}</h2>
          <div className="flex flex-wrap items-center gap-[var(--space-sm)]">
            <div role="group" aria-label="Chronos view" className="flex gap-[var(--space-xs)]">
              <Button aria-pressed={view === 'week'} variant={view === 'week' ? 'primary' : 'secondary'} onClick={() => setView('week')}>Week</Button>
              <Button aria-pressed={view === 'agenda'} variant={view === 'agenda' ? 'primary' : 'secondary'} onClick={() => setView('agenda')}>Agenda</Button>
            </div>
            <Button disabled={busyFetch} onClick={() => void refresh()}>{busyFetch ? 'Reading calendar…' : 'Refresh calendar'}</Button>
          </div>
        </div>
        <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{calKnown ? `Calendar read ${new Date(calKnown.fetchedAt).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit' })} from ${sel.data?.length ?? 0} calendar${sel.data?.length === 1 ? '' : 's'}.` : 'Availability unknown: calendar not read for this week.'} Calendar time is read-only.</p>
        {calMsg && <Alert tone="warning">{calMsg}</Alert>}
        {editing && (
          <BlockForm key={editing.block?.id ?? 'new'} block={editing.block} prefill={editing.prefill} days={days} acts={acts.data.filter((a) => !a.archived)} busy={busy} avail={avail.data} intentions={intentions.data ?? []}
            onDone={(id) => { setEditing(null); if (id) open(id); }} now={now} />
        )}
        {!editing && <Button variant="primary" className="self-start" onClick={() => setEditing({ block: null, prefill: { date: days.includes(learningDayKey(now)) ? learningDayKey(now) : days[0] } })}>Plan a block</Button>}
        {block && !editing && (
          <BlockDetail block={block} heading={detail} facts={facts.data} links={links.data} actName={(id) => acts.data!.find((a) => a.id === id)?.name ?? 'No activity'} onEdit={() => setEditing({ block, prefill: {} })} onClosed={() => setSelected(null)} />
        )}
        <WeekItems view={view} days={days} events={events} blocks={blocks.data} known={!!calKnown} selected={selected} onOpen={open} acts={acts.data} />
      </div>
      <div className="grid gap-[var(--space-xl)] lg:grid-cols-2 items-start">
        <Suggestions now={now} onPlan={(p) => { setSelected(null); setEditing({ block: null, prefill: p }); }} avail={avail.data} />
        <Comparison days={days} blocks={blocks.data} facts={facts.data} links={links.data} actName={(id) => acts.data!.find((a) => a.id === id)?.name ?? 'Activity'} from={from} to={to} />
      </div>
    </div>
  );
}

// ---------------- suggestions ----------------

function Suggestions({ now, onPlan, avail }: { now: number; onPlan: (p: Prefill) => void; avail: { from: string; to: string } }) {
  const { parsed, taught } = useTracker();
  const exams = useLive(listExams);
  const studios = useLive(async () => Promise.all((await listStudios()).map(async (s) => ({ s, ready: practiceSuggestions(s.def, (await studioEvidence(s)).current).slice(0, 2) }))));
  const acts = useLive(() => listActivities());
  const [editAvail, setEditAvail] = useState(false);
  const [a, setA] = useState(avail);
  const today = learningDayKey(now);
  const actFor = (title: string) => acts.data?.find((x) => x.name.toLowerCase() === title.toLowerCase())?.id ?? null;
  // Inside the exam window, the next confirmed paper narrows relevance; the score stays Academy's own.
  const nextPaper = today >= EXAM_WINDOW.first && today <= EXAM_WINDOW.last ? (exams.data ?? []).filter((e) => e.date >= today).sort((x, y) => x.date.localeCompare(y.date))[0] ?? null : null;
  const groups = parsed.map((p) => {
    const tab = SUBJECT_TABS.find((t) => t.key === p.subject)!;
    const scoped = nextPaper && nextPaper.subject === p.subject ? scopeToPaper(p.topics, nextPaper.id) : null;
    return { tab, paper: scoped ? nextPaper : null, next: reviseNext(scoped?.topics ?? p.topics, today, 2, undefined, taught, today) };
  });
  return (
    <Panel icon={<Lightbulb aria-hidden className="icon text-accent" />} title="Suggested study" description="From Academy's Revise next and Forge's ready skills. A suggestion becomes a plan only when you choose a time and save.">
      <div className="flex flex-wrap items-center gap-[var(--space-sm)] text-[length:var(--size-caption)]">
        <span>Your availability: {avail.from}–{avail.to} each day</span>
        <Button variant="link" onClick={() => setEditAvail(!editAvail)}>{editAvail ? 'Close' : 'Change'}</Button>
      </div>
      {editAvail && (
        <form className="flex flex-wrap items-end gap-[var(--space-sm)]" onSubmit={async (e) => { e.preventDefault(); await setMeta(AVAIL, JSON.stringify(a)); setEditAvail(false); }}>
          <Field label="From"><input type="time" className={inputClass} value={a.from} onChange={(e) => setA({ ...a, from: e.target.value })} /></Field>
          <Field label="To"><input type="time" className={inputClass} value={a.to} onChange={(e) => setA({ ...a, to: e.target.value })} /></Field>
          <Button type="submit">Save availability</Button>
        </form>
      )}
      {parsed.length === 0 && <p className="m-0 text-text-muted">No tracker read yet. <a href="#/academy">Open Academy</a></p>}
      {nextPaper === null && today < EXAM_WINDOW.first && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Outside the exam window (12 May to 21 June 2027): ordinary revision suggestions.</p>}
      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
        {groups.flatMap((g) => g.next.map((r) => {
          const t = r.topic;
          const why = r.status === 'never' ? 'Taught, never reviewed' : scoreSentence(t, today) ?? '';
          return (
            <li key={t.id} className="flex flex-col gap-[var(--space-xs)]">
              <span>{g.tab.title}{g.paper ? ` · ${g.paper.paper}, ${dateLabel(g.paper.date)}` : ''} · {t.ref} {t.name}</span>
              <span className="text-text-muted text-[length:var(--size-caption)]">{r.score === null ? why : <>Priority {r.score}<span className="sr-only"> · {why}</span></>}</span>
              <Button className="self-start" onClick={() => onPlan({ title: `${g.tab.title}: ${t.ref} ${t.name}`.trim(), activityId: actFor(g.tab.title), source: { topicId: t.id, topicName: `${t.ref} ${t.name}`.trim(), subject: g.tab.key, why } })}>Find a slot</Button>
            </li>
          );
        }))}
        {(studios.data ?? []).flatMap(({ s, ready }) => ready.map((k) => (
          <li key={`${s.id}:${k.key}`} className="flex flex-col gap-[var(--space-xs)]">
            <span>{s.name} · {k.name}</span>
            <span className="text-text-muted text-[length:var(--size-caption)]">Ready to demonstrate</span>
            <Button className="self-start" onClick={() => onPlan({ title: `${s.name}: ${k.name}`, activityId: s.activityId, source: { studioId: s.id, skill: k.key, skillName: k.name, why: 'Ready to demonstrate' } })}>Find a slot</Button>
          </li>
        )))}
      </ul>
    </Panel>
  );
}

// ---------------- form ----------------

function BlockForm({ block, prefill, days, acts, busy, avail, intentions, onDone, now }: {
  block: Block | null; prefill: Prefill; days: string[]; acts: Array<{ id: string; name: string; colour: string }>; busy: Busy[]; avail: { from: string; to: string };
  intentions: Array<{ id: string; title: string }>; onDone: (id: string | null) => void; now: number;
}) {
  const [id] = useState(() => block?.id ?? crypto.randomUUID());
  const [activityId, setActivityId] = useState(block?.activityId ?? prefill.activityId ?? acts[0]?.id ?? '');
  const [title, setTitle] = useState(block?.title ?? prefill.title ?? '');
  const [date, setDate] = useState(block ? londonDateOf(block.startAt) : prefill.date ?? days[0]!);
  const [start, setStart] = useState(block ? hm(block.startAt) : '');
  const [which, setWhich] = useState<number | null>(block ? block.startAt : null);
  const [t, setT] = useState<Timing>(block?.timing ?? DEFAULT_TIMING);
  const [intentionId, setIntentionId] = useState(block?.intentionId ?? prefill.intentionId ?? '');
  const [note, setNote] = useState(block?.note ?? '');
  const [override, setOverride] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const source: BlockSource = block?.source ?? prefill.source ?? {};
  const heading = useRef<HTMLHeadingElement>(null);

  const wall = start ? wallTime(date, start) : null;
  const at = wall?.kind === 'ok' ? wall.at : wall?.kind === 'ambiguous' ? (wall.options.some((o) => o.at === which) ? which : null) : null;
  const tp = timingProblem(t);
  const segs = at !== null && !tp ? segments(at, t) : [];
  const end = segs.length ? occupiedEnd(segs) : null;
  const clashes = at !== null && end !== null ? overlaps(at, end, busy.filter((b) => !(b.kind === 'plan' && block && b.start === block.startAt && b.title === block.title))) : [];
  const slots = findSlots(date, avail, busy.filter((b) => !(b.kind === 'plan' && block && b.start === block.startAt)), segs.length ? occupiedEnd(segs) - segs[0]!.start : (t.mode === 'pomodoro' ? t.focusMin * t.rounds + t.shortBreak * (t.rounds - 1) : t.focusMin) * MIN, now);
  const num = (v: string) => (v.trim() === '' ? NaN : Number(v));

  async function save() {
    setMsg(null);
    if (!title.trim()) return setMsg('Give the block a title.');
    if (!activityId) return setMsg('Choose a subject or practice activity.');
    if (at === null || end === null || tp) return setMsg(tp ?? 'Choose a valid start time.');
    if (clashes.length && !override) return setMsg('This overlaps something. Tick "Keep it overlapping" to save anyway.');
    const ok = await saveBlock({ id, activityId, title, source, intentionId: intentionId || null, startAt: at, endAt: end, timing: t, note }, block ? block.version : null);
    if (!ok) return setMsg('Another window changed this plan. Close and open it again to see the current version.');
    onDone(id);
  }
  return (
    <section aria-labelledby="cf-h" className="rounded-panel border border-accent p-[var(--space-md)] flex flex-col gap-[var(--space-md)]">
      <h3 id="cf-h" ref={heading} tabIndex={-1} className="m-0">{block ? 'Edit block' : 'Plan a block'}</h3>
      {source.why && <p className="m-0 text-text-muted">{source.topicName ?? source.skillName}<span className="sr-only"> · {source.why}</span></p>}
      <div className="grid gap-[var(--space-sm)] sm:grid-cols-2">
        <Field label="Title"><input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Subject or activity">
          <select className={inputClass} value={activityId} onChange={(e) => setActivityId(e.target.value)}>
            <option value="">Choose…</option>{acts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        <Field label="Date"><input type="date" className={inputClass} value={date} onChange={(e) => { setDate(e.target.value); setWhich(null); }} /></Field>
        <Field label="Start (London time)" error={wall?.kind === 'missing' ? `${start} doesn't exist on ${dateLabel(date)}: the clocks go forward. Choose another time.` : wall?.kind === 'invalid' ? 'Enter a time like 10:15.' : null}>
          <input type="time" className={inputClass} value={start} onChange={(e) => { setStart(e.target.value); setWhich(null); }} />
        </Field>
      </div>
      {wall?.kind === 'ambiguous' && (
        <fieldset className="border-0 p-0 m-0 flex flex-col gap-[var(--space-xs)]">
          <legend>{start} happens twice on {dateLabel(date)} (the clocks go back). Which one?</legend>
          {wall.options.map((o, i) => <label key={o.at} className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="radio" name="occ" checked={which === o.at} onChange={() => setWhich(o.at)} />{i === 0 ? 'First' : 'Second'}: {start} {o.zone}</label>)}
        </fieldset>
      )}
      <fieldset className="border-0 p-0 m-0 flex flex-wrap gap-[var(--space-md)]">
        <legend>Timing</legend>
        {([['block', 'One block'], ['pomodoro', 'Pomodoro rounds']] as const).map(([k, l]) => <label key={k} className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="radio" name="tmode" checked={t.mode === k} onChange={() => setT({ ...t, mode: k })} />{l}</label>)}
      </fieldset>
      <div className="grid gap-[var(--space-sm)] sm:grid-cols-4">
        <Field label="Focus (min)"><input inputMode="numeric" className={inputClass} value={Number.isNaN(t.focusMin) ? '' : t.focusMin} onChange={(e) => setT({ ...t, focusMin: num(e.target.value) })} /></Field>
        {t.mode === 'pomodoro' && <>
          <Field label="Rounds"><input inputMode="numeric" className={inputClass} value={Number.isNaN(t.rounds) ? '' : t.rounds} onChange={(e) => setT({ ...t, rounds: num(e.target.value) })} /></Field>
          <Field label="Short break (min)"><input inputMode="numeric" className={inputClass} value={Number.isNaN(t.shortBreak) ? '' : t.shortBreak} onChange={(e) => setT({ ...t, shortBreak: num(e.target.value) })} /></Field>
          <Field label="Long break after round"><input inputMode="numeric" className={inputClass} placeholder="None" value={t.longAfter ?? ''} onChange={(e) => setT({ ...t, longAfter: e.target.value.trim() ? num(e.target.value) : null })} /></Field>
          {t.longAfter !== null && <Field label="Long break (min)"><input inputMode="numeric" className={inputClass} value={Number.isNaN(t.longBreak) ? '' : t.longBreak} onChange={(e) => setT({ ...t, longBreak: num(e.target.value) })} /></Field>}
        </>}
      </div>
      {tp && <Alert tone="warning">{tp}</Alert>}
      <div className="flex flex-col gap-[var(--space-xs)]">
        <span>Find a slot on {weekdayLabel(date)} ({avail.from}–{avail.to}):</span>
        {slots.length ? <div className="flex flex-wrap gap-[var(--space-xs)]">{slots.map((s) => <Button key={s} onClick={() => { setStart(hm(s)); setWhich(s); }}>{hm(s)}</Button>)}</div> : <span className="text-text-muted">No gap fits the whole block in your availability that day.</span>}
      </div>
      {segs.length > 0 && end !== null && (
        <section aria-label="Preview" className="rounded-control bg-canvas p-[var(--space-md)] flex flex-col gap-[var(--space-xs)]">
          <p className="m-0">{weekdayLabel(londonDateOf(segs[0]!.start))} · {hm(segs[0]!.start)}–{hm(end)} {zoneOf(segs[0]!.start)}{londonDateOf(end) !== londonDateOf(segs[0]!.start) ? ` (ends ${weekdayLabel(londonDateOf(end))})` : ''}</p>
          <p className="m-0">{Math.round(plannedFocusMs(segs) / MIN)} minutes planned focus · {Math.round((end - segs[0]!.start) / MIN)} minutes occupied</p>
          <ol className="m-0 pl-[var(--space-lg)] text-[length:var(--size-caption)]">{segs.map((s, i) => <li key={i}>{hm(s.start)}–{hm(s.end)} {s.kind === 'focus' ? `focus ${t.mode === 'pomodoro' ? `round ${s.round}` : ''}` : 'break'}</li>)}</ol>
        </section>
      )}
      {clashes.length > 0 && (
        <Alert tone="warning">
          <p className="m-0">Overlaps {clashes.map((c) => `${c.title} (${c.allDay ? 'all day' : `${hm(c.start)}–${hm(c.end)}`}${c.kind === 'plan' ? ', another plan' : ''})`).join('; ')}.</p>
          <label className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} />Keep it overlapping</label>
        </Alert>
      )}
      {intentions.length > 0 && (
        <Field label="Mission Control intention (this week)">
          <select className={inputClass} value={intentionId} onChange={(e) => setIntentionId(e.target.value)}>
            <option value="">None</option>{intentions.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}
          </select>
        </Field>
      )}
      <Field label="Private note (never sent to Google)"><textarea className={inputClass} rows={2} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      {block?.remote?.state === 'published' && <p className="m-0 text-text-muted">The Google event stays as it is until you review the update.</p>}
      {msg && <Alert>{msg}</Alert>}
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button variant="primary" onClick={() => void save()}>Save local plan</Button>
        <Button onClick={() => onDone(block?.id ?? null)}>Cancel</Button>
      </div>
    </section>
  );
}

// ---------------- week ----------------

type Item = { key: string; start: number; end: number; title: string; kind: 'calendar' | 'plan'; allDay: boolean; block?: Block; note?: string };
function WeekItems({ view, days, events, blocks, known, selected, onOpen, acts }: { view: 'week' | 'agenda'; days: string[]; events: CalEvent[]; blocks: Block[]; known: boolean; selected: string | null; onOpen: (id: string) => void; acts: Array<{ id: string; colour: string; name: string }> }) {
  const itemsFor = (d: string): Item[] => {
    const { start, end } = dayBounds(d);
    return [
      ...events.filter((e) => (e.allDay ? e.date! <= d && (e.endDate ?? e.date!) > d : e.start < end && e.end > start)).map((e) => ({ key: `${e.calendarId}:${e.id}`, start: e.start, end: e.end, title: e.title, kind: 'calendar' as const, allDay: e.allDay, note: e.busy === false ? 'free' : undefined })),
      ...blocks.filter((b) => b.startAt < end && b.endAt > start).map((b) => ({ key: b.id, start: b.startAt, end: b.endAt, title: b.title, kind: 'plan' as const, allDay: false, block: b }))
    ].sort((a, b) => Number(b.allDay) - Number(a.allDay) || a.start - b.start);
  };
  const row = (d: string, i: Item) => {
    const crosses = !i.allDay && londonDateOf(i.end - 1) !== londonDateOf(i.start);
    const when = i.allDay ? 'All day' : `${hm(i.start)}–${hm(i.end)}${crosses ? ` (${dateLabel(londonDateOf(i.start), false)} to ${dateLabel(londonDateOf(i.end - 1), false)})` : ''}`;
    const act = i.block ? acts.find((a) => a.id === i.block!.activityId) : null;
    return (
      <li key={i.key} className={`flex flex-col gap-[var(--space-xs)] bg-surface rounded-control border p-[var(--space-xs)] ${selected === i.key ? 'border-accent' : 'border-border'}`}>
        <span className="flex items-center gap-[var(--space-xs)]">{act && <Swatch colour={act.colour} />}<span className="clock text-[length:var(--size-caption)]">{when}</span></span>
        {i.block ? (
          <Button variant="link" className="self-start max-w-full px-0! text-left" aria-label={`${i.title}, ${dateLabel(d)} ${when}, local plan${i.block.remote?.state === 'published' ? ', published to Google' : ''}`} onClick={() => onOpen(i.key)}>{i.title}</Button>
        ) : <span>{i.title}</span>}
        <span className="text-text-muted text-[length:var(--size-caption)]">{i.kind === 'calendar' ? `Calendar commitment${i.note ? ' · free' : ''}` : `Local plan${i.block?.remote?.state === 'published' ? ' · in Google Calendar' : ''}`}</span>
      </li>
    );
  };
  const empty = (d: string) => <p className="day-empty m-0 text-text-muted text-[length:var(--size-caption)]">{known ? 'No calendar commitments' : 'Availability unknown'}{blocks.some((b) => londonDateOf(b.startAt) === d) ? '' : ' · no plans'}</p>;
  if (view === 'week') {
    return (
      <div className="week-board calendar-cells grid gap-[var(--space-sm)] sm:grid-cols-2 md:grid-cols-4 xl:grid-cols-7" aria-label="Week">
        {days.map((d) => { const it = itemsFor(d); return (
          <section key={d} aria-label={weekdayLabel(d)} className="euly-tile min-w-0 flex flex-col gap-[var(--space-md)] rounded-control bg-surface-raised p-[var(--space-sm)]">
            <h3 className="text-accent text-[length:var(--size-caption)]">{weekdayLabel(d)}</h3>
            {it.length ? <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">{it.map((i) => row(d, i))}</ul> : empty(d)}
          </section>
        ); })}
      </div>
    );
  }
  return (
    <ol className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]" aria-label="Agenda">
      {days.map((d) => { const it = itemsFor(d); return (
        <li key={d} className="rounded-control bg-surface-raised p-[var(--space-md)] grid gap-[var(--space-sm)] sm:grid-cols-[9rem_minmax(0,1fr)]">
          <h3 className="m-0">{weekdayLabel(d)}</h3>
          {it.length ? <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">{it.map((i) => row(d, i))}</ul> : empty(d)}
        </li>
      ); })}
    </ol>
  );
}

// ---------------- detail ----------------

type Facts = Awaited<ReturnType<typeof chronosFacts>>;
function BlockDetail({ block: b, heading, facts, links, actName, onEdit, onClosed }: { block: Block; heading: React.RefObject<HTMLHeadingElement | null>; facts: Facts; links: Map<string, string>; actName: (id: string) => string; onEdit: () => void; onClosed: () => void }) {
  const [removing, setRemoving] = useState(false);
  // Focus the plan when it opens (after a save the list reloads first, so a timeout can miss it).
  useEffect(() => heading.current?.focus(), [b.id, heading]);
  const segs = segments(b.startAt, b.timing);
  const linked = new Set([...links].filter(([, blk]) => blk === b.id).map(([s]) => s));
  const c = comparison(b.startAt, b.endAt, facts.spans, linked);
  const awaiting = [...linked].some((s) => facts.awaiting.has(s));
  const cands = b.activityId ? candidateSessions(facts.sessions, b.activityId, b.startAt, b.endAt, new Set(links.keys())) : [];
  const published = b.remote?.state === 'published';

  function openSanctuary() {
    if (b.activityId) sessionStorage.setItem('euly-preselect', b.activityId);
    sessionStorage.setItem('euly-preset', JSON.stringify(b.timing.mode === 'pomodoro' ? { mode: 'pomodoro', focusMin: b.timing.focusMin, breakMin: b.timing.shortBreak } : { mode: 'timer', focusMin: b.timing.focusMin, breakMin: 0 }));
    location.hash = '#/sanctuary';
  }
  return (
    <section aria-labelledby="cd-h" className="rounded-panel border border-border p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
      <h3 id="cd-h" ref={heading} tabIndex={-1} className="m-0">{b.title}</h3>
      <p className="m-0">{weekdayLabel(londonDateOf(b.startAt))} · {hm(b.startAt)}–{hm(b.endAt)} {zoneOf(b.startAt)} · {b.activityId ? actName(b.activityId) : 'No activity'}</p>
      {b.source.why && <p className="m-0 text-text-muted">{b.source.topicName ?? b.source.skillName}<span className="sr-only"> · {b.source.why}</span></p>}
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]"><span className="sr-only">{b.timing.mode === 'pomodoro' ? `${b.timing.rounds} × ${b.timing.focusMin} min focus · ${b.timing.shortBreak} min break${b.timing.longAfter ? ` · ${b.timing.longBreak} min after round ${b.timing.longAfter}` : ''}` : `${b.timing.focusMin} min focus`} · </span>{Math.round(plannedFocusMs(segs) / MIN)} min planned</p>
      <p className="m-0"><strong>{comparisonText(plannedFocusMs(segs), c, linked.size, awaiting)}</strong></p>
      {[...linked].length > 0 && (
        <ul className="m-0 pl-[var(--space-lg)]">{[...linked].map((s) => { const x = facts.sessions.find((y) => y.id === s); return <li key={s}>{x ? `${hm(x.startedAt)}–${x.endedAt ? hm(x.endedAt) : 'running'}` : 'Session'} <Button variant="link" onClick={() => void linkSession(s, null)}>Unlink</Button></li>; })}</ul>
      )}
      {cands.length > 0 && (
        <div className="flex flex-col gap-[var(--space-xs)]">
          <span>Sessions that may belong to this plan. Link one only if it does:</span>
          <ul className="m-0 pl-[var(--space-lg)]">{cands.map((s) => <li key={s.id}>{dateLabel(londonDateOf(s.startedAt), false)} {hm(s.startedAt)}–{s.endedAt ? hm(s.endedAt) : 'running'} · {duration((s.endedAt ?? Date.now()) - s.startedAt)} <Button variant="link" onClick={() => void linkSession(s.id, b.id)}>Link this session</Button></li>)}</ul>
        </div>
      )}
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button onClick={onEdit}>Edit block</Button>
        <Button variant="primary" onClick={openSanctuary}>Open Sanctuary</Button>
        <Button onClick={() => setRemoving(true)}>Remove plan</Button>
        <a href="#/sanctuary" className="btn-link">View sessions</a>
      </div>
      {removing && (
        <div role="alertdialog" aria-label="Remove plan" className="rounded-control border border-border p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
          <p className="m-0">Remove this local plan?{published ? ' Its Google Calendar event is a separate decision: removing the plan leaves the event in your calendar.' : ''} Sessions stay as they are.</p>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button onClick={async () => { await deleteBlock(b.id); onClosed(); }}>{published ? 'Remove plan, keep the Google event' : 'Remove plan'}</Button>
            <Button onClick={() => setRemoving(false)}>Cancel</Button>
          </div>
          {published && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">To delete the Google event too, use "Review removing the Google event" below first.</p>}
        </div>
      )}
      <GoogleWrite block={b} />
    </section>
  );
}

// ---------------- Google Calendar write (separate, confirmed) ----------------

function GoogleWrite({ block: b }: { block: Block }) {
  const [step, setStep] = useState<'idle' | 'choose' | 'preview' | 'busy' | 'update' | 'remove'>('idle');
  const [cals, setCals] = useState<CalendarInfo[] | null>(null);
  const [cal, setCal] = useState<string>('');
  const [msg, setMsg] = useState<{ tone: 'danger' | 'warning' | 'success'; text: string } | null>(null);
  const [theirs, setTheirs] = useState<Published | null>(null);
  const r = b.remote;
  const draft = { title: b.title, start: b.startAt, end: b.endAt };
  const differs = r?.sent && (r.sent.title !== draft.title || r.sent.start !== draft.start || r.sent.end !== draft.end);
  const result = useRef<HTMLParagraphElement>(null);
  const say = (m: typeof msg) => { setMsg(m); setTimeout(() => result.current?.focus()); };
  const known = (x: Remote): Published => ({ eventId: x.eventId!, etag: x.etag, title: x.sent?.title ?? '', start: x.sent?.start ?? 0, end: x.sent?.end ?? 0 });
  const record = (calendarId: string, calendarName: string, e: Published) => setBlockRemote(b.id, { calendarId, calendarName, eventId: e.eventId, etag: e.etag, publishedAt: Date.now(), state: 'published', sent: { title: e.title, start: e.start, end: e.end } });

  async function choose() {
    setMsg(null); setStep('busy');
    try { const list = await listCalendars('writer'); setCals(list); setCal(list.find((c) => c.primary)?.id ?? list[0]?.id ?? ''); setStep('choose'); }
    catch (e) { setStep('idle'); say({ tone: 'danger', text: (e as Error).message }); }
  }
  async function add() {
    const c = cals!.find((x) => x.id === cal)!;
    setStep('busy');
    // Never send twice: if an earlier attempt landed, record it instead.
    const prior = await findPublished(c.id, b.id).catch(() => null);
    const res = prior ? { ok: true as const, event: prior } : await addEvent(c.id, b.id, draft);
    if (res.ok) { await record(c.id, c.summary, res.event); setStep('idle'); return say({ tone: 'success', text: prior ? `Already in ${c.summary}; Euly recorded it.` : `Added to ${c.summary}.` }); }
    if (res.kind === 'unconfirmed') await setBlockRemote(b.id, { calendarId: c.id, calendarName: c.summary, eventId: null, etag: null, publishedAt: null, state: 'unconfirmed' });
    setStep('idle'); say({ tone: res.kind === 'unconfirmed' ? 'warning' : 'danger', text: `${res.message} The local plan is unchanged.` });
  }
  async function check() {
    if (!r) return;
    setStep('busy');
    try {
      const found = await findPublished(r.calendarId, b.id);
      if (found) { await record(r.calendarId, r.calendarName, found); say({ tone: 'success', text: `The event is in ${r.calendarName}. Recorded.` }); }
      else { await setBlockRemote(b.id, null); say({ tone: 'warning', text: 'No event for this plan is in that calendar. You can review the write again.' }); }
    } catch (e) { say({ tone: 'danger', text: (e as Error).message }); }
    setStep('idle');
  }
  async function update(force = false) {
    if (!r?.eventId) return;
    setStep('busy');
    const base = force && theirs ? theirs : known(r);
    const res = await updateEvent(r.calendarId, b.id, base, draft);
    if (res.ok) { await record(r.calendarId, r.calendarName, res.event); setTheirs(null); setStep('idle'); return say({ tone: 'success', text: `Updated in ${r.calendarName}.` }); }
    if (res.kind === 'changed') { setTheirs(res.remote ?? null); setStep('update'); return say({ tone: 'warning', text: `${res.message} Both versions are shown; decide again.` }); }
    if (res.kind === 'gone') await setBlockRemote(b.id, null);
    setStep('idle'); say({ tone: 'danger', text: res.message });
  }
  async function remove() {
    if (!r?.eventId) return;
    setStep('busy');
    const res = await removeEvent(r.calendarId, known(r));
    if (res.ok) { await setBlockRemote(b.id, null); setStep('idle'); return say({ tone: 'success', text: `Removed from ${r.calendarName}. The local plan is kept.` }); }
    setStep('idle'); say({ tone: res.kind === 'changed' ? 'warning' : 'danger', text: res.message });
  }
  const when = (x: { start: number; end: number }) => `${weekdayLabel(londonDateOf(x.start))}, ${hm(x.start)}–${hm(x.end)} Europe/London`;
  return (
    <section aria-label="Google Calendar" className="border-t border-border pt-[var(--space-sm)] flex flex-col gap-[var(--space-sm)]">
      {msg && <p ref={result} tabIndex={-1} role="status" className="m-0" style={{ color: `var(--${msg.tone})` }}>{msg.text}</p>}
      {!r && step === 'idle' && <Button className="self-start" onClick={() => void choose()}>Review Google Calendar write</Button>}
      {r?.state === 'unconfirmed' && step !== 'busy' && <p className="m-0">Google didn't confirm the event in {r.calendarName}. <Button onClick={() => void check()}>Check calendar</Button></p>}
      {r?.state === 'published' && step === 'idle' && (
        <div className="flex flex-col gap-[var(--space-xs)]">
          <p className="m-0">In Google Calendar: {r.calendarName}{r.publishedAt ? ` · since ${new Date(r.publishedAt).toLocaleDateString('en-GB')}` : ''}.{differs ? ' Your plan has changed since.' : ''}</p>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            {differs && <Button onClick={() => setStep('update')}>Review the update</Button>}
            <Button onClick={() => setStep('remove')}>Review removing the Google event</Button>
          </div>
        </div>
      )}
      {step === 'busy' && <p className="m-0 text-text-muted">Talking to Google Calendar…</p>}
      {step === 'choose' && cals && (
        <div className="rounded-control border border-accent p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
          <h4 className="m-0">Add to Google Calendar?</h4>
          {cals.length === 0 ? <p className="m-0">No calendar you can write to was found.</p> : (
            <Field label="Calendar"><select className={inputClass} value={cal} onChange={(e) => setCal(e.target.value)}>{cals.map((c) => <option key={c.id} value={c.id}>{c.summary}</option>)}</select></Field>
          )}
          <dl className="grid grid-cols-[max-content_1fr] gap-x-[var(--space-lg)] gap-y-[var(--space-xs)] m-0">
            <dt className="text-text-muted">Event title</dt><dd className="m-0">{draft.title}</dd>
            <dt className="text-text-muted">When</dt><dd className="m-0">{when(draft)}</dd>
            <dt className="text-text-muted">Visibility</dt><dd className="m-0">The calendar's default</dd>
            <dt className="text-text-muted">Sent</dt><dd className="m-0">Title, start, end, time zone and a hidden Euly plan id</dd>
            <dt className="text-text-muted">Not sent</dt><dd className="m-0">Your note, activity, topic and timings</dd>
          </dl>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button variant="primary" disabled={!cal} onClick={() => void add()}>Add to Google Calendar: {cals.find((c) => c.id === cal)?.summary ?? ''}</Button>
            <Button onClick={() => setStep('idle')}>Cancel</Button>
          </div>
        </div>
      )}
      {step === 'update' && r?.sent && (
        <div className="rounded-control border border-accent p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
          <h4 className="m-0">Update the event in {r.calendarName}?</h4>
          <table className="md-table"><thead><tr><th></th><th>{theirs ? 'In Google now' : 'Before'}</th><th>After</th></tr></thead><tbody>
            <tr><th scope="row">Title</th><td>{(theirs ?? r.sent).title}</td><td>{draft.title}</td></tr>
            <tr><th scope="row">When</th><td>{when(theirs ?? r.sent)}</td><td>{when(draft)}</td></tr>
          </tbody></table>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button variant="primary" onClick={() => void update(!!theirs)}>{theirs ? 'Replace Google’s version with my plan' : `Update event in ${r.calendarName}`}</Button>
            <Button onClick={() => { setTheirs(null); setStep('idle'); }}>Cancel</Button>
          </div>
        </div>
      )}
      {step === 'remove' && r?.sent && (
        <div className="rounded-control border border-accent p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
          <h4 className="m-0">Remove “{r.sent.title}” ({when(r.sent)}) from {r.calendarName}?</h4>
          <p className="m-0">The local plan stays. Only the event Euly published is removed.</p>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button variant="primary" onClick={() => void remove()}>Remove event from {r.calendarName}</Button>
            <Button onClick={() => setStep('idle')}>Cancel</Button>
          </div>
        </div>
      )}
    </section>
  );
}

// ---------------- planned and actual ----------------

function Comparison({ days, blocks, facts, links, actName, from, to }: { days: string[]; blocks: Block[]; facts: Facts; links: Map<string, string>; actName: (id: string) => string; from: number; to: number }) {
  let planned = 0;
  for (const b of blocks) for (const [d, ms] of plannedByDay(segments(b.startAt, b.timing))) if (days.includes(d)) planned += ms;
  let credited = 0, extra = 0;
  for (const b of blocks) {
    const linked = new Set([...links].filter(([, x]) => x === b.id).map(([s]) => s));
    const c = comparison(b.startAt, b.endAt, facts.spans, linked);
    credited += c.inside; extra += c.outside;
  }
  const unscheduled = new Map<string, number>();
  for (const p of facts.spans) if (!links.has(p.sessionId)) { const ms = Math.max(0, Math.min(p.end, to) - Math.max(p.start, from)); if (ms > 0) unscheduled.set(p.activityId, (unscheduled.get(p.activityId) ?? 0) + ms); }
  const m = (ms: number) => `${Math.floor(ms / MIN)} min`;
  return (
    <Panel icon={<ChartColumn aria-hidden className="icon text-accent" />} title="Week comparison" description="Planned focus against settled focus in linked sessions, breaks removed.">
      <div className="euly-tile flex flex-wrap gap-[var(--space-xl)] rounded-control bg-surface-raised p-[var(--space-md)]">
        <Metric label="Planned focus" value={m(planned)} />
        <Metric label="Credited focus in plans" value={m(credited)} note={extra >= MIN ? `${m(extra)} more outside the planned times` : undefined} />
      </div>
      {unscheduled.size > 0 && (
        <div>
          <h3 className="m-0 text-[length:var(--size-caption)]">Unscheduled practice</h3>
          <ul className="m-0 pl-[var(--space-lg)]">{[...unscheduled].map(([a, ms]) => <li key={a}>{actName(a)} · {m(ms)}</li>)}</ul>
        </div>
      )}
      <a href="#/sanctuary">View sessions</a>
    </Panel>
  );
}
