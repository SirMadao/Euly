import { dialMarks } from '../ui/DialMarks';
import { nightSky } from '../ui/NightSky';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  allocate, focusInBlock, focusSpans, focusTotals, learningDayStart, newId, nextLearningDayStart, pause, reconcile, resume,
  sessionFocusMs, start, startNextBlock, stateOf, type Interval, type Mode, type Session
} from '@euly/shared';
import { activityHistory, activityUse, addActivity, deleteActivity, purgeActivity, setActivityArchived, applySessionOps, finishSession, listActivities, openSession, pendingReviews, saveCapture, sessionsBetween, type Activity, type Kind } from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { History, Hourglass, Layers, NotebookPen, Pause, Play, Repeat, Square, Target, Timer } from 'lucide-react';
import { Alert, Button, Field, Panel, Swatch, inputClass } from '../ui/kit';
import { clock, duration, time } from '../ui/format';
import { SUBJECT_COLOURS, type SubjectColour } from '../styles/subjects';

/** Shared by Sanctuary and Cockpit: the open session, reconciled against deadlines. */
export function useSession(now: number) {
  const live = useLive(openSession);
  const s = live.data?.session ?? null;
  const ivs = live.data?.intervals ?? [];
  const [completed, setCompleted] = useState<string | null>(null);
  const busy = useRef(false);
  useEffect(() => {
    if (!s || busy.current) return;
    const ops = reconcile(s, ivs, now);
    if (!ops.length) return;
    busy.current = true;
    const endsTimer = ops.some((o) => o.type === 'endSession');
    applySessionOps(ops)
      .then(() => endsTimer && setCompleted(`Timer complete: ${duration(s.focusMs ?? 0)} credited.`))
      .finally(() => (busy.current = false));
  }, [s, ivs, now]);
  return { session: s, intervals: ivs, state: stateOf(s, ivs), completed, clearCompleted: () => setCompleted(null), error: live.error };
}

export function readout(state: ReturnType<typeof stateOf>, session: Session | null, intervals: Interval[], now: number) {
  switch (state.kind) {
    case 'focusing':
      return { phase: 'Focusing', clock: state.deadlineAt !== null ? state.deadlineAt - now : sessionFocusMs(intervals, now), sub: null };
    case 'paused': {
      const frozen = session?.focusMs != null ? session.focusMs - focusInBlock(intervals, state.block, now) : sessionFocusMs(intervals, now);
      return { phase: 'On a break', clock: frozen, sub: `Break ${clock(now - state.breakStartAt)}` };
    }
    case 'scheduledBreak':
      return { phase: 'Break', clock: state.deadlineAt - now, sub: 'Break remaining' };
    case 'waiting':
      return { phase: 'Ready for next block', clock: 0, sub: null };
    default:
      return { phase: 'Idle', clock: 0, sub: null };
  }
}

const MODES: Array<{ id: Mode; label: string; icon: typeof Timer }> = [
  { id: 'stopwatch', label: 'Stopwatch', icon: Timer },
  { id: 'timer', label: 'Timer', icon: Hourglass },
  { id: 'pomodoro', label: 'Pomodoro', icon: Repeat }
];

/** Ring around the clock: remaining share of a timed block, a near-full arc for a stopwatch, dashed on breaks. Decorative. */
function RingArc({ fraction, dashed, idle }: { fraction: number | null; dashed: boolean; idle: boolean }) {
  const r = 46, c = 2 * Math.PI * r;
  const shown = idle ? 0 : fraction === null ? 0.92 : Math.max(0, Math.min(1, fraction));
  return (
    <svg aria-hidden viewBox="0 0 100 100">
      <circle cx="50" cy="50" r={r} fill="none" stroke="var(--surface-raised)" strokeWidth={3} />
      {!idle && !dashed && <circle className="ring-halo" cx="50" cy="50" r={r} fill="none" stroke="var(--ring-colour)" strokeOpacity={0.16} strokeWidth={9} strokeLinecap="round" strokeDasharray={`${shown * c} ${c}`} transform="rotate(-90 50 50)" />}
      {!idle && (
        <circle className="ring-arc" cx="50" cy="50" r={r} fill="none" stroke={dashed ? 'var(--text-muted)' : 'var(--ring-colour)'} strokeWidth={dashed ? 2 : 3.5} strokeLinecap="round"
          strokeDasharray={dashed ? '2 3' : `${shown * c} ${c}`} transform="rotate(-90 50 50)" />
      )}
    </svg>
  );
}

/** Today's sessions, newest first, with the focus each one earned. */
function RecentSessions({ today, list, now, dayStart, dayEnd }: { today: { sessions: Array<{ id: string; activityId: string; startedAt: number }>; intervals: Parameters<typeof focusSpans>[0] } | undefined; list: Activity[]; now: number; dayStart: number; dayEnd: number }) {
  if (!today) return null;
  const byS = new Map<string, number>();
  for (const sp of focusSpans(today.intervals, dayStart, dayEnd, now)) byS.set(sp.sessionId, (byS.get(sp.sessionId) ?? 0) + (sp.end - sp.start));
  const rows = [...today.sessions].sort((a, b) => b.startedAt - a.startedAt).slice(0, 4);
  return (
    <Panel title="Recent sessions" className="[&_li]:rounded-control [&_li]:bg-surface-raised [&_li]:p-[var(--space-sm)]" icon={<History aria-hidden className="icon" style={{ color: 'var(--accent)' }} />}>
      {rows.length === 0 ? <p className="m-0 text-text-muted">No sessions yet today.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col">
          {rows.map((s) => {
            const a = list.find((x) => x.id === s.activityId);
            return (
              <li key={s.id} className="flex items-center gap-[var(--space-md)] py-[var(--space-sm)] border-t border-surface-raised first:border-t-0">
                <span aria-hidden className="tile tile-sm" style={{ ['--tile' as string]: a ? `var(--subject-${a.colour})` : 'var(--surface-raised)' }}>{(a?.name ?? '?').slice(0, 1).toUpperCase()}</span>
                <span className="flex-1">{a?.name ?? 'Archived subject'}<span className="block text-text-muted text-[length:var(--size-caption)]">{time(s.startedAt)}</span></span>
                <span className="clock">{duration(byS.get(s.id) ?? 0)}</span>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

/** Jot a stray thought without leaving the session; it goes to the Inbox. */
function DistractionPad() {
  const [text, setText] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  return (
    <Panel title="Distraction pad" icon={<NotebookPen aria-hidden className="icon" style={{ color: 'var(--accent)' }} />}>
      <label className="sr-only" htmlFor="distraction">Distraction pad</label>
      <textarea id="distraction" rows={3} className="rounded-control border border-border bg-canvas text-text p-[var(--space-md)]" value={text} onChange={(e) => { setText(e.target.value); setMsg(null); }} placeholder="Jot it down and get back to work…" />
      <span className="flex items-center gap-[var(--space-md)]">
        <Button variant="primary" disabled={!text.trim()} onClick={async () => { try { await saveCapture(newId(), text.trim()); setText(''); setMsg('Saved to Inbox.'); } catch (e) { setMsg(`Not saved: ${(e as Error).message}`); } }}>Save to Inbox</Button>
        {msg && <span role="status" className="text-text-muted">{msg}</span>}
      </span>
    </Panel>
  );
}

export function Sanctuary() {
  const now = useNow(1000);
  const dayStart = learningDayStart(now);
  const dayEnd = nextLearningDayStart(dayStart);
  const activities = useLive(() => listActivities());
  const today = useLive(() => sessionsBetween(dayStart, dayEnd), [dayStart]);
  const { session, intervals, state, completed, clearCompleted, error } = useSession(now);

  // Forge's "Practise" preselects its activity; the timer still starts only on Start.
  const [picked, setSelected] = useState<string | null>(() => {
    const id = sessionStorage.getItem('euly-preselect');
    sessionStorage.removeItem('euly-preselect');
    return id;
  });
  // Chronos's "Open Sanctuary" passes the plan's timing; pressing Start still creates the session.
  const [preset] = useState<{ mode: Mode; focusMin: number; breakMin: number } | null>(() => {
    const v = sessionStorage.getItem('euly-preset');
    sessionStorage.removeItem('euly-preset');
    try { return v ? JSON.parse(v) : null; } catch { return null; }
  });
  const [mode, setMode] = useState<Mode>(preset?.mode ?? 'stopwatch');
  const [focusMin, setFocusMin] = useState(String(preset?.focusMin ?? 25));
  const [breakMin, setBreakMin] = useState(String(preset?.breakMin || 5));
  const [actionError, setActionError] = useState<string | null>(null);
  const [showIntervals, setShowIntervals] = useState(false);

  const running = state.kind !== 'idle' && state.kind !== 'complete';
  const list = activities.data ?? [];
  // A subject removed or archived (here or in another window) can't stay selected.
  const selected = picked && list.some((a) => a.id === picked) ? picked : null;
  const activityId = running ? session!.activityId : selected;
  const current = list.find((a) => a.id === activityId) ?? null;

  const spans = useMemo(
    () => (today.data ? focusSpans(today.data.intervals, dayStart, dayEnd, now) : []),
    [today.data, dayStart, dayEnd, now]
  );
  const totals = focusTotals(spans);
  const breaks = (today.data?.intervals ?? [])
    .filter((i) => i.phase === 'break')
    .map((i) => ({ start: Math.max(i.startAt, dayStart), end: Math.min(i.endAt ?? (i.deadlineAt ? Math.min(now, i.deadlineAt) : now), dayEnd) }))
    .filter((b) => b.end > b.start);

  const validMinutes = (v: string) => /^\d+$/.test(v) && Number(v) > 0;
  const focusErr = mode !== 'stopwatch' && !validMinutes(focusMin) ? 'Enter a whole number of minutes.' : null;
  const breakErr = mode === 'pomodoro' && !validMinutes(breakMin) ? 'Enter a whole number of minutes.' : null;
  const canStart = !running && !!selected && !focusErr && !breakErr;

  async function act(fn: () => ReturnType<typeof start>) {
    setActionError(null);
    try {
      await applySessionOps(fn());
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  const r = readout(state, session, intervals, now);
  // Instrument: remaining share of a timed focus block, a static arc otherwise, dashed on breaks.
  const ring: { fraction: number | null; dashed: boolean } | null = !current
    ? null
    : state.kind === 'focusing'
      ? { fraction: state.deadlineAt !== null && session?.focusMs ? r.clock / session.focusMs : null, dashed: false }
      : state.kind === 'paused' || state.kind === 'scheduledBreak'
        ? { fraction: null, dashed: true }
        : state.kind === 'waiting' ? null : { fraction: null, dashed: false };
  const colourOf = (id: string) => list.find((a) => a.id === id)?.colour ?? 'blue';

  return (
    <div className="euly-view euly-night hud sanctuary-view flex flex-col gap-[var(--space-xl)]">
      {(error || actionError) && <Alert>{error ?? actionError}</Alert>}
      <PendingReviews />
      {completed && (
        <Alert tone="success">
          {completed} <Button variant="link" onClick={clearCompleted}>Dismiss</Button>
        </Alert>
      )}
      <div className="focus-layout grid gap-[var(--space-xl)] items-start">
        <section aria-label={current ? current.name : 'Focus timer'} className={`scene focus-stage panel euly-lead rounded-panel bg-surface border border-surface-raised p-[var(--space-lg)] xl:p-[var(--space-xl)] flex flex-col gap-[var(--space-lg)] ${running ? 'live' : ''}`}>
          {nightSky}
          <header className="flex items-center gap-[var(--space-lg)] pb-[var(--space-lg)] border-b border-surface-raised">
            <span aria-hidden className="tile" style={{ ['--tile' as string]: current ? `var(--subject-${current.colour})` : 'var(--surface-raised)', color: current ? undefined : 'var(--text-muted)' }}>{current ? current.name.slice(0, 1).toUpperCase() : <Timer className="icon" />}</span>
            <div className="flex flex-col min-w-0">
              <h2 className="text-[length:var(--size-page)] leading-tight">{current ? current.name : 'Focus timer'}</h2>
              <p className="m-0 text-text-muted flex items-center gap-[var(--space-sm)]">{running && state.kind === 'focusing' && <span aria-hidden className="dot-live" />}{running ? `${MODES.find((m) => m.id === session!.mode)!.label} · ${r.phase}` : selected ? 'Ready to start' : 'Choose a subject'}</p>
            </div>
          </header>
          <fieldset disabled={running} className="flex flex-wrap items-end justify-center gap-[var(--space-lg)] border-0 p-0 m-0">
            <legend className="sr-only">Mode</legend>
            <div className="seg seg-icons">
              {MODES.map((m) => (
                <label key={m.id}>
                  <input type="radio" name="mode" checked={(running ? session!.mode : mode) === m.id} onChange={() => setMode(m.id)} />
                  <m.icon aria-hidden className="icon icon-sm" />{m.label}
                </label>
              ))}
            </div>
            {!running && mode !== 'stopwatch' && (
              <Field label="Focus minutes" error={focusErr}>
                <input className={`${inputClass} w-28`} inputMode="numeric" value={focusMin} onChange={(e) => setFocusMin(e.target.value)} />
              </Field>
            )}
            {!running && mode === 'pomodoro' && (
              <Field label="Break minutes" error={breakErr}>
                <input className={`${inputClass} w-28`} inputMode="numeric" value={breakMin} onChange={(e) => setBreakMin(e.target.value)} />
              </Field>
            )}
          </fieldset>

          <div className="dial-wrap flex justify-center py-[var(--space-lg)]">
            <div className="ring-clock max-w-full rounded-full" style={{ ['--ring-colour' as string]: current ? `var(--subject-${current.colour})` : 'var(--accent)' }}>
              {dialMarks}
              <RingArc fraction={ring?.fraction ?? null} dashed={ring?.dashed ?? false} idle={!running} />
              <div className="dial-face flex flex-col items-center gap-[var(--space-xs)] text-center">
                <p className="m-0 text-text-muted">{running ? r.phase : selected ? 'Ready' : 'Choose a subject'}</p>
                <div className="clock glow-text text-[length:var(--size-clock-compact)] sm:text-[3.5rem] tracking-tight leading-none font-[number:var(--weight-semibold)] tabular-nums" role="timer" aria-label={`${r.phase} clock`}>
                  {clock(running ? r.clock : 0)}
                </div>
                {r.sub && running && <p className="m-0 text-text-muted clock">{r.sub}</p>}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-center gap-[var(--space-sm)]">
            {!running && (
              <Button variant="primary" className="btn-glow min-w-[10rem] text-[length:var(--size-section)]" icon={<Play aria-hidden className="icon" />} disabled={!canStart} onClick={() => act(() => start(selected!, list.find((a) => a.id === selected)!.kind, mode, Date.now(), Number(focusMin), Number(breakMin)))}>
                Start
              </Button>
            )}
            {state.kind === 'focusing' && <Button variant="primary" className="btn-glow min-w-[10rem] text-[length:var(--size-section)]" icon={<Pause aria-hidden className="icon" />} onClick={() => act(() => pause(session!, intervals, Date.now()))}>Pause</Button>}
            {state.kind === 'paused' && <Button variant="primary" className="btn-glow min-w-[10rem] text-[length:var(--size-section)]" icon={<Play aria-hidden className="icon" />} onClick={() => act(() => resume(session!, intervals, Date.now()))}>Resume</Button>}
            {(state.kind === 'scheduledBreak' || state.kind === 'waiting') && (
              <Button variant="primary" onClick={() => act(() => startNextBlock(session!, intervals, Date.now()))}>Start next block</Button>
            )}
            {running && (
              <Button
                className="min-w-[8rem] text-[length:var(--size-section)]"
                icon={<Square aria-hidden className="icon" />}
                onClick={async () => {
                  setActionError(null);
                  try {
                    const id = session!.id;
                    const { review } = await finishSession(session!, intervals, Date.now());
                    if (review) location.hash = `#/review?session=${id}`;
                  } catch (e) {
                    setActionError((e as Error).message);
                  }
                }}
              >
                Finish
              </Button>
            )}
          </div>
        </section>
        <div className="flex flex-col gap-[var(--space-xl)]">
        <Panel title="Today's focus" className="euly-lead" icon={<Target aria-hidden className="icon" style={{ color: 'var(--accent)' }} />} actions={<Button variant="link" aria-expanded={showIntervals} onClick={() => setShowIntervals((v) => !v)}>{showIntervals ? 'Hide intervals' : 'Show intervals'}</Button>}>
          <p className="m-0 text-[length:var(--size-page)] clock leading-none">{duration(totals.total)}</p>
          <div className="relative w-full rounded-control bg-canvas" style={{ height: 'var(--layout-strip)' }} aria-hidden>
            {allocate(spans).map((s, i) => (
              <span key={`f${i}`} className="absolute top-0 bottom-0" style={{ left: `${((s.start - dayStart) / (dayEnd - dayStart)) * 100}%`, width: `max(2px, calc(${((s.end - s.start) / (dayEnd - dayStart)) * 100}% - 1px))`, background: `var(--subject-${colourOf(s.activityId)})` }} />
            ))}
            {breaks.map((b, i) => (
              <span key={`b${i}`} className="absolute top-[3px] bottom-[3px] border border-dashed border-text-muted" style={{ left: `${((b.start - dayStart) / (dayEnd - dayStart)) * 100}%`, width: `max(2px, ${((b.end - b.start) / (dayEnd - dayStart)) * 100}%)` }} />
            ))}
          </div>
          <div className="flex justify-between text-text-muted text-[length:var(--size-caption)]">
            <span>04:00</span>
            <span>04:00 next day</span>
          </div>
          {spans.length === 0 && <p className="m-0 text-text-muted">No focus recorded today.</p>}
          {showIntervals && (
            <ol className="m-0 pl-[var(--space-lg)]">
              {[...(today.data?.intervals ?? [])].sort((a, b) => a.startAt - b.startAt).map((i) => {
                const s = today.data!.sessions.find((x) => x.id === i.sessionId)!;
                const end = i.endAt ?? (i.deadlineAt ? Math.min(now, i.deadlineAt) : now);
                return (
                  <li key={i.id}>
                    {time(Math.max(i.startAt, dayStart))}–{i.endAt === null ? 'now' : time(Math.min(end, dayEnd))} · {i.phase === 'focus' ? 'Focus' : 'Break'} · {list.find((a) => a.id === (i.activityId ?? s.activityId))?.name ?? 'Unknown'} · {duration(Math.min(end, dayEnd) - Math.max(i.startAt, dayStart))}
                    {i.startAt < dayStart && ' (continues from yesterday)'}
                  </li>
                );
              })}
            </ol>
          )}
        </Panel>
          <RecentSessions today={today.data} list={list} now={now} dayStart={dayStart} dayEnd={dayEnd} />
          <DistractionPad />
          <Panel icon={<Layers aria-hidden className="icon text-accent" />} title="Subjects and activities">
            {list.length === 0 && <p className="text-text-muted m-0">No subjects or activities yet. Add one below.</p>}
            <div role="radiogroup" aria-label="Subject or activity" className="flex flex-col gap-[var(--space-xs)]">
              {list.map((a) => (
                <label key={a.id} style={activityId === a.id ? { background: `var(--tint-selected-${a.colour})` } : undefined} className={`flex items-center gap-[var(--space-sm)] rounded-control px-[var(--space-md)] min-h-[var(--layout-target)] cursor-pointer ${activityId === a.id ? '' : 'hover:bg-surface-raised'}`}>
                  <input type="radio" name="activity" checked={activityId === a.id} disabled={running} onChange={() => setSelected(a.id)} />
                  <Swatch colour={a.colour} />
                  <span className="flex-1">{a.name}</span>
                  <span className="text-text-muted clock">{duration(totals.byActivity[a.id] ?? 0)}</span>
                </label>
              ))}
            </div>
            <AddActivity />
            <ManageActivities busyId={running ? session?.activityId ?? null : null} />
          </Panel>
        </div>
      </div>
    </div>
  );
}

/** Sessions saved on Finish but awaiting a decision before their XP settles. Shown in Sanctuary and Cockpit. */
export function PendingReviews() {
  const pending = useLive(pendingReviews);
  const acts = useLive(() => listActivities(true));
  if (!pending.data?.length) return null;
  return (
    <Alert tone="warning">
      {pending.data.map((p) => (
        <span key={p.sessionId} className="block">
          {acts.data?.find((a) => a.id === p.activityId)?.name ?? 'Session'} · Saved · awaiting review. <a href={`#/review?session=${p.sessionId}`}>Review session</a>
        </span>
      ))}
    </Alert>
  );
}

/** Delete an unused subject or activity; archive one with recorded sessions so history and XP stay. */
function ManageActivities({ busyId }: { busyId: string | null }) {
  const all = useLive(() => listActivities(true));
  const [open, setOpen] = useState(false);
  const [confirm, setConfirm] = useState<({ a: Activity } & Awaited<ReturnType<typeof activityUse>>) | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [purge, setPurge] = useState<({ a: Activity } & Awaited<ReturnType<typeof activityHistory>>) | null>(null);
  if (!open) return <Button variant="link" onClick={() => setOpen(true)}>Manage subjects and activities</Button>;
  const list = all.data ?? [];
  const live = list.filter((a) => !a.archived), archived = list.filter((a) => a.archived);
  const ask = async (a: Activity) => { setMsg(null); setConfirm({ a, ...(await activityUse(a.id)) }); };
  return (
    <div className="flex flex-col gap-[var(--space-sm)] border-t border-border pt-[var(--space-sm)]">
      <h3 className="m-0">Manage subjects and activities</h3>
      {msg && <p role="status" className="m-0">{msg}</p>}
      <ul className="m-0 p-0 list-none flex flex-col">
        {live.map((a) => (
          <li key={a.id} className="flex flex-wrap items-center gap-[var(--space-sm)] border-t border-surface-raised py-[var(--space-xs)]">
            <Swatch colour={a.colour} /><span className="flex-1">{a.name}</span>
            <Button variant="link" disabled={busyId === a.id} aria-label={`Remove ${a.name}`} onClick={() => ask(a)}>Remove</Button>
            {confirm?.a.id === a.id && (
              <div role="alertdialog" aria-label={`Remove ${a.name}`} className="w-full rounded-control border border-border p-[var(--space-sm)] flex flex-col gap-[var(--space-sm)]">
                {confirm.studios.length > 0 ? (
                  <p className="m-0">{a.name} is the practice activity of {confirm.studios.join(', ')}. Delete {confirm.studios.length === 1 ? 'that studio' : 'those studios'} in Forge first.</p>
                ) : used(confirm) ? (
                  <p className="m-0">{a.name} {usedBy(confirm)}, so it can't be deleted. Archiving hides it here and in pickers; its time, history and XP stay. You can restore it later.</p>
                ) : <p className="m-0">Delete {a.name}? It has no sessions, so nothing else changes.</p>}
                <span className="flex flex-wrap gap-[var(--space-sm)]">
                  {confirm.studios.length === 0 && (used(confirm)
                    ? <Button variant="primary" onClick={async () => { await setActivityArchived(a.id, true); setConfirm(null); setMsg(`${a.name} archived.`); }}>Archive {a.name}</Button>
                    : <Button variant="primary" onClick={async () => {
                        const ok = await deleteActivity(a.id);
                        if (ok) { setConfirm(null); setMsg(`${a.name} deleted.`); } else await ask(a);
                      }}>Delete {a.name}</Button>)}
                  <Button onClick={() => setConfirm(null)}>Cancel</Button>
                </span>
              </div>
            )}
          </li>
        ))}
      </ul>
      {archived.length > 0 && (
        <>
          <h4 className="m-0 text-text-muted">Archived</h4>
          <ul className="m-0 p-0 list-none flex flex-col">
            {archived.map((a) => (
              <li key={a.id} className="flex flex-col gap-[var(--space-xs)] py-[var(--space-xs)]">
                <div className="flex items-center gap-[var(--space-sm)]">
                  <Swatch colour={a.colour} /><span className="flex-1 text-text-muted">{a.name}</span>
                  <Button variant="link" aria-label={`Restore ${a.name}`} onClick={async () => { await setActivityArchived(a.id, false); setMsg(`${a.name} restored.`); }}>Restore</Button>
                  <Button variant="link" aria-label={`Delete ${a.name}`} onClick={async () => { setMsg(null); setPurge({ a, ...(await activityHistory(a.id)) }); }}>Delete</Button>
                </div>
                {purge?.a.id === a.id && (
                  <div role="alertdialog" aria-label={`Delete ${a.name}?`} className="flex flex-col gap-[var(--space-sm)] rounded-control border border-danger p-[var(--space-md)]">
                    {purge.studio ? (
                      <p className="m-0">A Forge studio uses {a.name}. Delete that studio first, or keep {a.name} archived.</p>
                    ) : (
                      <p className="m-0">
                        Delete {a.name} for good?{' '}
                        {purge.sessions > 0
                          ? <>Its {purge.sessions} {purge.sessions === 1 ? 'session' : 'sessions'} ({duration(purge.focusMs)} of focus) will be removed too, so they drop out of today's totals, Observatory and your XP. This can't be undone, so back up first if you might want them.</>
                          : <>It has no logged sessions.</>}
                      </p>
                    )}
                    <span className="flex flex-wrap gap-[var(--space-sm)]">
                      {!purge.studio && (
                        <Button variant="primary" onClick={async () => {
                          const ok = await purgeActivity(a.id).catch(() => false);
                          setPurge(null);
                          setMsg(ok ? `${a.name} and its history deleted.` : `${a.name} couldn't be deleted (it may be in use). Nothing was changed.`);
                        }}>Delete {a.name} and its history</Button>
                      )}
                      <Button onClick={() => setPurge(null)}>Cancel</Button>
                    </span>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <Button variant="link" className="self-start" onClick={() => { setOpen(false); setConfirm(null); setMsg(null); }}>Done</Button>
    </div>
  );
}

function AddActivity() {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Kind>('study');
  const [colour, setColour] = useState<SubjectColour>('blue');
  const [err, setErr] = useState<string | null>(null);
  if (!open) return <Button variant="link" onClick={() => setOpen(true)}>Add subject or activity</Button>;
  return (
    <form
      className="flex flex-col gap-[var(--space-sm)]"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return setErr('Enter a name.');
        try {
          await addActivity(name, kind, colour);
          setName('');
          setOpen(false);
        } catch (x) {
          setErr((x as Error).message);
        }
      }}
    >
      <Field label="Name" error={err}>
        <input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
      </Field>
      <Field label="Kind">
        <select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
          <option value="study">Study</option>
          <option value="practice">Practice</option>
        </select>
      </Field>
      <fieldset className="border-0 p-0 m-0">
        <legend className="text-text-muted text-[length:var(--size-caption)]">Colour</legend>
        <div className="flex flex-wrap gap-[var(--space-xs)]">
          {SUBJECT_COLOURS.map((c) => (
            <label key={c} className="cursor-pointer p-[var(--space-xs)]" title={c}>
              <input type="radio" name="colour" className="sr-only peer" checked={colour === c} onChange={() => setColour(c)} />
              <span className="block rounded-full peer-checked:outline peer-checked:outline-2 peer-checked:outline-text peer-focus-visible:outline-focus" style={{ width: 24, height: 24, background: `var(--subject-${c})` }} />
              <span className="sr-only">{c}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex gap-[var(--space-sm)]">
        <Button variant="primary" type="submit">Add</Button>
        <Button onClick={() => setOpen(false)}>Cancel</Button>
      </div>
    </form>
  );
}

export type { Activity };

type Use = Awaited<ReturnType<typeof activityUse>>;
const used = (u: Use) => u.sessions + u.movedIntervals + u.deletedStudios > 0;
/** The reasons an activity is still referred to, in words. */
function usedBy(u: Use): string {
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  const parts = [
    u.sessions ? `has ${n(u.sessions, 'recorded session', 'recorded sessions')}` : '',
    u.movedIntervals ? `has time from ${n(u.movedIntervals, 'part of another session', 'parts of other sessions')} moved to it` : '',
    u.deletedStudios ? `was the practice activity of ${n(u.deletedStudios, 'deleted studio', 'deleted studios')}, whose evidence keeps it` : ''
  ].filter(Boolean);
  return parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : parts[0]!;
}
