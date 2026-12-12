import { nightSky } from '../ui/NightSky';
// Rhythm (design/screens/rhythm.md): sleep, wake and routines in one daily view. Each record says
// how Euly knows it: Dan's entry or check-in, or settled credited Sanctuary time. Rest and blank
// days are never failures; there is no streak or success rate.
import { CalendarDays, History, Moon, Sunrise } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  WEEKDAYS, daySummary, learningDayKey, newId, nights, plansOn, stepRule, stepState, wakeBeforeBed, wallTime,
  type RoutinePart, type RoutinePlan, type RoutineStep, type SleepEntry, type SleepNight, type StepState
} from '@euly/shared';
import {
  checkDays, deleteSleep, listActivities, listPlans, listSleep, restDays, rhythmChecks, rhythmFacts, savePlan, saveSleep, setCheck, setRest, type Activity
} from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { duration } from '../ui/format';

const LONDON = 'Europe/London';
const hm = (ms: number) => new Intl.DateTimeFormat('en-GB', { timeZone: LONDON, hour: '2-digit', minute: '2-digit' }).format(ms);
const civil = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: LONDON }).format(ms);
const dayName = (ms: number) => new Intl.DateTimeFormat('en-GB', { timeZone: LONDON, weekday: 'short' }).format(ms);
const longDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const shortDay = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
const shift = (d: string, n: number) => new Date(Date.parse(`${d}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const between = (ms: number) => { const m = Math.round(ms / 60_000); return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min`; };

export function Rhythm() {
  const now = useNow(30_000);
  const today = learningDayKey(now);
  const [day, setDay] = useState(today);
  const [managing, setManaging] = useState<false | 'list' | 'new'>(false);
  const [msg, setMsg] = useState<string | null>(null);
  const plans = useLive(listPlans);
  const acts = useLive(() => listActivities(true));
  const rest = useLive(restDays);
  const manageButton = useRef<HTMLButtonElement>(null);

  if (!plans.data || !acts.data || !rest.data) return <p className="text-text-muted">Loading…</p>;
  const isRest = rest.data.has(day);
  const todays = plansOn(plans.data, day);

  if (managing) {
    return <ManageRoutines startNew={managing === 'new'} plans={plans.data} activities={acts.data} day={day} onDone={(m) => { setManaging(false); if (m) setMsg(m); requestAnimationFrame(() => manageButton.current?.focus()); }} />;
  }
  return (
    <div className="euly-view euly-night hud rhythm-view flex flex-col gap-[var(--space-xl)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-md)]">
        <a href="#/cockpit">Back to Cockpit</a>
        <div className="flex flex-wrap gap-[var(--space-xs)]" role="group" aria-label="Day">
          <Button onClick={() => setDay(shift(day, -1))}>Previous day</Button>
          <Button disabled={day === today} onClick={() => setDay(today)}>Today</Button>
          <Button onClick={() => setDay(shift(day, 1))}>Next day</Button>
        </div>
      </div>
      {msg && <p role="status" className="m-0 text-text-muted">{msg}</p>}
      <Panel icon={<CalendarDays aria-hidden className="icon text-accent" />} className="euly-lead lg:grid! lg:grid-cols-[1fr_auto_auto] lg:items-center" title={longDay(day)} description={isRest ? 'Rest day' : todays.length ? 'Routine day' : 'Nothing planned'}
        actions={<Button ref={manageButton} onClick={() => setManaging('list')}>Manage routines</Button>}>
        <RestControl day={day} isRest={isRest} plans={todays} onDone={setMsg} />
      </Panel>
      <div className="grid gap-[var(--space-xl)] lg:grid-cols-[minmax(0,1.7fr)_minmax(18rem,1fr)]">
        <div className="flex flex-col gap-[var(--space-xl)]">
          {plans.data.length === 0 ? (
            <Panel icon={<Sunrise aria-hidden className="icon text-accent" />} className="scene onboarding morning-intro min-h-[16rem]" title="What belongs in your morning?">
              {nightSky}
              <p className="m-0">Make a routine of a few steps. Each step is either something you mark as done, or time on a Sanctuary activity.</p>
              <div className="flex flex-wrap gap-[var(--space-sm)]"><Button variant="primary" onClick={() => setManaging('new')}>Create routine</Button><a href="#sleep" className="btn-link border-border self-center">Record sleep or wake</a></div>
            </Panel>
          ) : (['morning', 'evening'] as RoutinePart[]).map((part) => {
            const list = todays.filter((p) => p.part === part);
            if (!list.length) return null;
            return list.map((p) => <RoutinePanel key={p.routineId} plan={p} day={day} now={now} isRest={isRest} activities={acts.data!} onMsg={setMsg} />);
          })}
          {plans.data.length > 0 && !todays.length && <Panel title="Routines"><p className="m-0 text-text-muted">Nothing planned for {longDay(day)}.</p></Panel>}
        </div>
        <div className="flex flex-col gap-[var(--space-xl)]">
          <SleepPanel day={day} onMsg={setMsg} />
          <RecentDays today={today} plans={plans.data} rest={rest.data} onOpen={setDay} />
        </div>
      </div>
    </div>
  );
}

function RestControl({ day, isRest, plans, onDone }: { day: string; isRest: boolean; plans: RoutinePlan[]; onDone: (m: string) => void }) {
  const [preview, setPreview] = useState(false);
  if (isRest) {
    return (
      <div className="flex flex-wrap items-center gap-[var(--space-sm)]">
        <p className="m-0">Rest day. Anything you record still shows below.</p>
        <Button onClick={async () => { await setRest(day, false); onDone(`${shortDay(day)} is a routine day again.`); }}>Resume routine day</Button>
      </div>
    );
  }
  if (!preview) return <div><Button onClick={() => setPreview(true)}>Choose rest day</Button></div>;
  return (
    <div className="flex flex-col gap-[var(--space-sm)]">
      <p className="m-0">{plans.length ? `This sets aside ${plans.map((p) => p.name).join(' and ')} for ${shortDay(day)}. Entries already made stay visible.` : `Nothing is planned for ${shortDay(day)}.`}</p>
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button variant="primary" onClick={async () => { await setRest(day, true); setPreview(false); onDone(`${shortDay(day)} is a rest day.`); }}>Make it a rest day</Button>
        <Button onClick={() => setPreview(false)}>Cancel</Button>
      </div>
    </div>
  );
}

function stateText(s: StepState | undefined, step: RoutineStep, act: Activity | undefined): string {
  if (!s) return 'Checking Sanctuary';
  if (step.kind === 'check') return s.kind === 'done' ? 'Done · marked by you' : 'Open';
  const name = act?.name ?? 'Deleted activity';
  switch (s.kind) {
    case 'done': return `${duration(s.ms!)} of ${name} recorded in Sanctuary`;
    case 'partial': return `${Math.floor(s.ms / 60_000)} of ${step.minutes} min of ${name} recorded in Sanctuary`;
    case 'running': return `${name} session running`;
    case 'open': return `No ${name} time recorded yet`;
  }
}

function RoutinePanel({ plan, day, now, isRest, activities, onMsg }: { plan: RoutinePlan; day: string; now: number; isRest: boolean; activities: Activity[]; onMsg: (m: string) => void }) {
  const checks = useLive(() => rhythmChecks(day), [day]);
  const minute = Math.floor(now / 60_000);
  const facts = useLive(() => rhythmFacts(Date.now()), [minute]);
  const states = useMemo(() => (checks.data && facts.data ? plan.steps.map((s) => stepState(s, day, checks.data!.has(`${plan.routineId}/${s.key}`), facts.data!.spans, facts.data!.running)) : null), [checks.data, facts.data, plan, day]);
  return (
    <Panel title={`${plan.part === 'morning' ? 'Morning' : 'Evening'} routine · ${plan.name}`} description={isRest ? 'Set aside for this rest day' : undefined}>
      {facts.error && <Alert tone="warning">Couldn’t check this step. <Button onClick={facts.reload}>Retry</Button></Alert>}
      <ol className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
        {plan.steps.map((s, i) => {
          const st = states?.[i];
          const act = s.kind === 'activity' ? activities.find((a) => a.id === s.activityId) : undefined;
          return (
            <li key={s.key} className="flex flex-wrap items-center gap-[var(--space-sm)] justify-between">
              <span className="flex flex-col">
                <span>{s.text}</span>
                <span className="text-text-muted text-[length:var(--size-caption)]">{stateText(st, s, act)}{st?.kind === 'running' ? ' · ' : ''}{st?.kind === 'running' && <a href="#/sanctuary">Open Sanctuary</a>}</span>
              </span>
              {s.kind === 'check' ? (
                st?.kind === 'done'
                  ? <Button aria-label={`Undo ${s.text}`} onClick={async () => { await setCheck(plan.routineId, s.key, day, false); onMsg(`${s.text} marked not done.`); }}>Undo</Button>
                  : <Button aria-label={`Mark ${s.text} as done`} onClick={async () => { await setCheck(plan.routineId, s.key, day, true); onMsg(`${s.text} marked done.`); }}>Mark as done</Button>
              ) : (st?.kind === 'done' || st?.kind === 'partial') ? <a href="#/sanctuary" aria-label={`View sessions for ${s.text}`}>View sessions</a> : null}
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

// ---------- sleep and wake ----------

function TimeEntry({ label, value, onChange, error }: { label: string; value: { date: string; time: string; pick: number | null }; onChange: (v: { date: string; time: string; pick: number | null }) => void; error?: string | null }) {
  const w = value.date && value.time ? wallTime(value.date, value.time) : null;
  return (
    <fieldset className="m-0 p-0 border-0 flex flex-col gap-[var(--space-xs)]">
      <legend className="text-[length:var(--size-caption)] text-text-muted">{label}{Intl.DateTimeFormat().resolvedOptions().timeZone !== LONDON && ' (Europe/London)'}</legend>
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Field label="Date"><input type="date" className={inputClass} value={value.date} onChange={(e) => onChange({ ...value, date: e.target.value, pick: null })} /></Field>
        <Field label="Time"><input type="time" className={inputClass} value={value.time} onChange={(e) => onChange({ ...value, time: e.target.value, pick: null })} /></Field>
      </div>
      {w?.kind === 'missing' && <span className="text-danger">That time doesn’t happen on this date: clocks go forward an hour.</span>}
      {w?.kind === 'ambiguous' && (
        <div role="radiogroup" aria-label={`Which ${value.time}?`} className="flex flex-wrap gap-[var(--space-sm)]">
          {w.options.map((o) => <label key={o.at} className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="radio" checked={value.pick === o.at} onChange={() => onChange({ ...value, pick: o.at })} />{value.time} {o.zone}</label>)}
        </div>
      )}
      {error && <span className="text-danger">{error}</span>}
    </fieldset>
  );
}
const instant = (v: { date: string; time: string; pick: number | null }): number | null | 'ask' => {
  if (!v.date || !v.time) return null;
  const w = wallTime(v.date, v.time);
  return w.kind === 'ok' ? w.at : w.kind === 'ambiguous' ? (v.pick ?? 'ask') : 'ask';
};

function SleepPanel({ day, onMsg }: { day: string; onMsg: (m: string) => void }) {
  const entries = useLive(listSleep);
  const [editing, setEditing] = useState<SleepNight | 'new' | null>(null);
  if (!entries.data) return <Panel icon={<Moon aria-hidden className="icon text-accent" />} title="Sleep and wake"><p className="m-0 text-text-muted">Loading…</p></Panel>;
  const list = nights(entries.data).filter((n) => n.day === day);
  return (
    <Panel title="Sleep and wake" description={Intl.DateTimeFormat().resolvedOptions().timeZone !== LONDON ? 'Entered by you · times in Europe/London' : 'Entered by you'}>
      <div id="sleep" />
      {list.length === 0 && !editing && <p className="m-0 text-text-muted">No entries yet.</p>}
      {list.map((n) => (
        <div key={(n.bed?.id ?? '') + (n.wake?.id ?? '')} className="flex flex-col gap-[var(--space-xs)]">
          <p className="m-0 clock">
            {n.bed ? `Bedtime ${dayName(n.bed.at)} ${hm(n.bed.at)}` : 'No bedtime'} · {n.wake ? `Woke ${dayName(n.wake.at)} ${hm(n.wake.at)}` : 'Wake not entered yet'}
          </p>
          {n.betweenMs !== null && <p className="m-0"><span className="clock">{between(n.betweenMs)}</span> between entries</p>}
          <div><Button aria-label="Edit sleep and wake times" onClick={() => setEditing(n)}>Edit times</Button></div>
        </div>
      ))}
      {editing ? <SleepForm night={editing === 'new' ? null : editing} day={day} onDone={(m) => { setEditing(null); if (m) onMsg(m); }} />
        : <div><Button onClick={() => setEditing('new')}>Record sleep or wake</Button></div>}
    </Panel>
  );
}

function SleepForm({ night, day, onDone }: { night: SleepNight | null; day: string; onDone: (m: string | null) => void }) {
  const init = (e: SleepEntry | null | undefined, dflt: string) => (e ? { date: civil(e.at), time: hm(e.at), pick: e.at } : { date: dflt, time: '', pick: null });
  const [bed, setBed] = useState(() => init(night?.bed, shift(day, -1)));
  const [wake, setWake] = useState(() => init(night?.wake, day));
  const [err, setErr] = useState<string | null>(null);
  const b = instant(bed), w = instant(wake);
  const order = typeof b === 'number' && typeof w === 'number' && wakeBeforeBed(b, w) ? 'The wake time is before the bedtime. Check the dates.' : null;
  return (
    <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (e) => {
      e.preventDefault();
      if (b === 'ask' || w === 'ask') { setErr('Choose a time that exists, and which one you meant at a clock change.'); return; }
      if (b === null && w === null) { setErr('Enter a bedtime, a wake time, or both.'); return; }
      if (order) { setErr(order); return; }
      try {
        if (b !== null) await saveSleep({ id: night?.bed?.id ?? newId(), kind: 'bed', at: b });
        else if (night?.bed) await deleteSleep(night.bed.id);
        if (w !== null) await saveSleep({ id: night?.wake?.id ?? newId(), kind: 'wake', at: w });
        else if (night?.wake) await deleteSleep(night.wake.id);
        onDone('Sleep and wake saved.');
      } catch (x) { setErr(`Not saved: ${(x as Error).message}. Your times are still here.`); }
    }}>
      <TimeEntry label="Bedtime" value={bed} onChange={setBed} />
      <TimeEntry label="Woke" value={wake} onChange={setWake} error={order} />
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Either time can be saved on its own. Bedtime alone doesn’t tell when you fell asleep, so Euly shows the time between entries.</p>
      {err && <Alert>{err}</Alert>}
      <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save</Button><Button onClick={() => onDone(null)}>Cancel</Button></div>
    </form>
  );
}

// ---------- recent days ----------

function RecentDays({ today, plans, rest, onOpen }: { today: string; plans: RoutinePlan[]; rest: Set<string>; onOpen: (d: string) => void }) {
  const from = shift(today, -6);
  const checks = useLive(() => checkDays(from), [from]);
  const sleep = useLive(listSleep);
  const facts = useLive(() => rhythmFacts(Date.now()), [today]);
  const days = Array.from({ length: 7 }, (_, i) => shift(today, -i - 1)).filter((d) => d >= from);
  return (
    <Panel icon={<History aria-hidden className="icon text-accent" />} className="routine-log" title="Recent days">
      {!checks.data || !sleep.data || !facts.data ? <p className="m-0 text-text-muted">Loading…</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
          {days.map((d) => {
            const done = checks.data!.get(d) ?? new Set<string>();
            const parts = plansOn(plans, d).map((p) => ({
              name: `${p.part === 'morning' ? 'Morning' : 'Evening'} routine`,
              of: p.steps.length,
              done: p.steps.filter((s) => stepState(s, d, done.has(`${p.routineId}/${s.key}`), facts.data!.spans, null).kind === 'done').length
            }));
            const hasEntries = sleep.data!.some((e) => learningDayKey(e.at) === d);
            return <li key={d} className="rounded-control bg-surface-raised px-[var(--space-md)] tabular-nums"><button type="button" className="text-left min-h-[var(--layout-target)] bg-transparent border-0 p-0 text-accent cursor-pointer underline" onClick={() => onOpen(d)}>{shortDay(d)}</button> · {daySummary(rest.has(d), parts, hasEntries)}</li>;
          })}
        </ul>
      )}
    </Panel>
  );
}

// ---------- manage routines ----------

type Draft = { routineId: string; name: string; part: RoutinePart; weekdays: number[]; steps: RoutineStep[] };

const blank = (): Draft => ({ routineId: newId(), name: '', part: 'morning', weekdays: [1, 2, 3, 4, 5, 6, 7], steps: [] });

function ManageRoutines({ plans, activities, day, startNew, onDone }: { plans: RoutinePlan[]; activities: Activity[]; day: string; startNew: boolean; onDone: (m: string | null) => void }) {
  const latest = useMemo(() => {
    const m = new Map<string, RoutinePlan>();
    for (const p of plans) if (p.effectiveFrom <= day || !m.has(p.routineId)) { const b = m.get(p.routineId); if (!b || p.effectiveFrom >= b.effectiveFrom) m.set(p.routineId, p); }
    return [...m.values()].filter((p) => !p.retired);
  }, [plans, day]);
  const [draft, setDraft] = useState<Draft | null>(() => (startNew ? blank() : null));
  if (draft) return <RoutineEditor draft={draft} activities={activities} day={day} onDone={(m) => { setDraft(null); if (m) onDone(m); }} />;
  return (
    <Panel title="Manage routines" description={`Changes apply from ${shortDay(day)} forward; earlier days keep their records.`}>
      {latest.length === 0 && <p className="m-0 text-text-muted">No routines yet.</p>}
      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
        {latest.map((p) => (
          <li key={p.routineId} className="flex flex-wrap items-center justify-between gap-[var(--space-sm)]">
            <span>{p.name} · {p.part} · {p.weekdays.map((d) => WEEKDAYS[d - 1]).join(', ')} · {p.steps.length} step{p.steps.length === 1 ? '' : 's'}</span>
            <span className="flex flex-wrap gap-[var(--space-xs)]">
              <Button aria-label={`Edit ${p.name}`} onClick={() => setDraft({ routineId: p.routineId, name: p.name, part: p.part, weekdays: p.weekdays, steps: structuredClone(p.steps) })}>Edit</Button>
              <Button aria-label={`Stop ${p.name} from ${shortDay(day)}`} onClick={async () => { await savePlan({ ...p, effectiveFrom: day, retired: true }); onDone(`${p.name} stopped from ${shortDay(day)}.`); }}>Stop from this day</Button>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button variant="primary" onClick={() => setDraft(blank())}>Create routine</Button>
        <Button onClick={() => onDone(null)}>Back to {shortDay(day)}</Button>
      </div>
    </Panel>
  );
}

function RoutineEditor({ draft: init, activities, day, onDone }: { draft: Draft; activities: Activity[]; day: string; onDone: (m: string | null) => void }) {
  const [d, setD] = useState(init);
  const [err, setErr] = useState<string | null>(null);
  const focusAfter = useRef<string | null>(null);
  useEffect(() => { if (focusAfter.current) { document.getElementById(focusAfter.current)?.focus(); focusAfter.current = null; } });
  const live = activities.filter((a) => !a.archived);
  const setStep = (i: number, s: RoutineStep) => setD((x) => ({ ...x, steps: x.steps.map((y, j) => (j === i ? s : y)) }));
  const move = (i: number, by: -1 | 1) => setD((x) => {
    const steps = [...x.steps]; const j = i + by;
    if (j < 0 || j >= steps.length) return x;
    [steps[i], steps[j]] = [steps[j]!, steps[i]!];
    focusAfter.current = by < 0 ? (j > 0 ? `up-${steps[j]!.key}` : `down-${steps[j]!.key}`) : (j < steps.length - 1 ? `down-${steps[j]!.key}` : `up-${steps[j]!.key}`);
    return { ...x, steps };
  });
  const problem = !d.name.trim() ? 'Give the routine a name.' : !d.weekdays.length ? 'Choose at least one weekday.' : !d.steps.length ? 'Add at least one step.'
    : d.steps.some((s) => !s.text.trim()) ? 'Every step needs words.' : d.steps.some((s) => s.kind === 'activity' && (!s.activityId || !Number.isInteger(s.minutes) || s.minutes < 1)) ? 'A Sanctuary step needs an activity and a whole number of minutes.' : null;
  return (
    <Panel title={init.name ? `Edit ${init.name}` : 'Create routine'} description={`Applies from ${shortDay(day)} forward.`}>
      <form className="flex flex-col gap-[var(--space-md)]" onSubmit={async (e) => {
        e.preventDefault();
        if (problem) { setErr(problem); return; }
        try { await savePlan({ routineId: d.routineId, effectiveFrom: day, name: d.name, part: d.part, weekdays: d.weekdays, steps: d.steps.map((s) => ({ ...s, text: s.text.trim() })), retired: false }); onDone(`${d.name.trim()} saved from ${shortDay(day)}.`); }
        catch (x) { setErr(`Not saved: ${(x as Error).message}. Your routine is still here.`); }
      }}>
        <Field label="Name"><input className={inputClass} value={d.name} onChange={(e) => setD({ ...d, name: e.target.value })} placeholder="Morning start" autoFocus /></Field>
        <div role="radiogroup" aria-label="Part of the day" className="flex flex-wrap gap-[var(--space-md)]">
          {(['morning', 'evening'] as RoutinePart[]).map((p) => <label key={p} className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="radio" name="rhythm-part" checked={d.part === p} onChange={() => setD({ ...d, part: p })} />{p === 'morning' ? 'Morning' : 'Evening'}</label>)}
        </div>
        <fieldset className="m-0 p-0 border-0 flex flex-wrap gap-[var(--space-md)]">
          <legend className="text-[length:var(--size-caption)] text-text-muted">Weekdays</legend>
          {WEEKDAYS.map((w, i) => <label key={w} className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="checkbox" checked={d.weekdays.includes(i + 1)} onChange={(e) => setD({ ...d, weekdays: e.target.checked ? [...d.weekdays, i + 1] : d.weekdays.filter((x) => x !== i + 1) })} />{w}</label>)}
        </fieldset>
        <ol className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]" aria-label="Steps">
          {d.steps.map((s, i) => {
            const act = s.kind === 'activity' ? live.find((a) => a.id === s.activityId) : undefined;
            return (
              <li key={s.key} className="flex flex-col gap-[var(--space-xs)] rounded-control border border-border p-[var(--space-sm)]">
                <Field label={`Step ${i + 1}`}><input className={inputClass} value={s.text} onChange={(e) => setStep(i, { ...s, text: e.target.value })} /></Field>
                <div className="flex flex-wrap gap-[var(--space-md)]" role="radiogroup" aria-label={`How step ${i + 1} is known`}>
                  <label className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="radio" checked={s.kind === 'check'} onChange={() => setStep(i, { key: s.key, text: s.text, kind: 'check' })} />I mark it done</label>
                  <label className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="radio" checked={s.kind === 'activity'} onChange={() => setStep(i, { key: s.key, text: s.text, kind: 'activity', activityId: live[0]?.id ?? '', minutes: 10 })} />Time in Sanctuary</label>
                </div>
                {s.kind === 'activity' && (
                  <div className="flex flex-wrap gap-[var(--space-sm)]">
                    <Field label="Activity"><select className={inputClass} value={s.activityId} onChange={(e) => setStep(i, { ...s, activityId: e.target.value })}><option value="">Choose…</option>{live.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
                    <Field label="Minutes"><input className={inputClass} inputMode="numeric" value={String(s.minutes)} onChange={(e) => setStep(i, { ...s, minutes: Number(e.target.value.replace(/\D/g, '')) })} /></Field>
                  </div>
                )}
                <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{stepRule(s, act?.name ?? 'the chosen activity')}</p>
                <div className="flex flex-wrap gap-[var(--space-xs)]">
                  <Button id={`up-${s.key}`} disabled={i === 0} aria-label={`Move ${s.text || `step ${i + 1}`} up`} onClick={() => move(i, -1)}>Move up</Button>
                  <Button id={`down-${s.key}`} disabled={i === d.steps.length - 1} aria-label={`Move ${s.text || `step ${i + 1}`} down`} onClick={() => move(i, 1)}>Move down</Button>
                  <Button aria-label={`Remove ${s.text || `step ${i + 1}`}`} onClick={() => setD({ ...d, steps: d.steps.filter((_, j) => j !== i) })}>Remove</Button>
                </div>
              </li>
            );
          })}
        </ol>
        <div><Button onClick={() => setD({ ...d, steps: [...d.steps, { key: `s-${newId().slice(-8)}`, text: '', kind: 'check' }] })}>Add step</Button></div>
        {err && <Alert>{err}</Alert>}
        <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save routine</Button><Button onClick={() => onDone(null)}>Cancel</Button></div>
      </form>
    </Panel>
  );
}
