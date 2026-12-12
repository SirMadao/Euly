import './flight.css';
import { dialMarks } from '../ui/DialMarks';
import { nightSky } from '../ui/NightSky';
import './workspace.css';
import { MissionSummary } from './Mission';
import { useEffect, useMemo, useState } from 'react';
import { agenda, allocate, focusSpans, focusTotals, learningDayStart, nextLearningDayStart, newId, type FocusSpan } from '@euly/shared';
import { BarChart3, CalendarDays, ChevronRight, GraduationCap, Hammer, Inbox, Layers, Lightbulb, Timer } from 'lucide-react';
import { listActivities, openSession, provisionalXp, recomputeXp, saveCapture, sessionsBetween, xpStatus } from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Button, Panel } from '../ui/kit';
import { clock, duration } from '../ui/format';
import { PendingReviews, readout, useSession } from './Sanctuary';
import { useTracker } from './Academy';
import { SUBJECT_TABS, ageLine, countdown, learningDayKey, londonDate, reviseNext } from '@euly/shared';
import { gameOn, listExams, listStudios, studioEvidence } from '../db/repo';
import { displayAuthor, eligibleQuotes, londonParts, pickDaily, practiceSuggestions } from '@euly/shared';
import { getDailyPick, getMeta, listAllQuotes, listQuoteCollections, setDailyPick } from '../db/repo';
import { FAVOURITES_COCKPIT } from './Quotes';
import { CalendarPanel, cachedToday } from './CalendarPanel';

export function Cockpit() {
  const now = useNow(1000);
  const dayStart = learningDayStart(now);
  const dayEnd = nextLearningDayStart(dayStart);
  const activities = useLive(() => listActivities(true));
  const today = useLive(() => sessionsBetween(dayStart, dayEnd), [dayStart]);
  const { session, intervals, state } = useSession(now);
  const minute = Math.floor(now / 60000);
  useEffect(() => {
    void recomputeXp();
  }, [minute]);
  const xp = useLive(xpStatus);
  const game = useLive(gameOn);

  const totals = useMemo(() => {
    if (!today.data) return null;
    // Same allocation as Sanctuary and XP, using the kind recorded on each interval.
    const t = focusTotals(focusSpans(today.data.intervals, dayStart, dayEnd, now));
    return { study: t.byKind.study, practice: t.byKind.practice };
  }, [today.data, dayStart, dayEnd, now]);

  const running = state.kind !== 'idle' && state.kind !== 'complete';
  const r = readout(state, session, intervals, now);
  const current = activities.data?.find((a) => a.id === session?.activityId);
  const dateLabel = new Date(dayStart).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  const nowLabel = new Date(now).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });
  const colourOf = (id: string) => activities.data?.find((a) => a.id === id)?.colour ?? 'blue';
  const spans = useMemo(() => (today.data ? allocate(focusSpans(today.data.intervals, dayStart, dayEnd, now)) : []), [today.data, dayStart, dayEnd, Math.floor(now / 30_000)]);

  return (
    <div className="euly-view euly-night hud cockpit-view flex flex-col gap-[var(--space-xl)]">
      <PendingReviews />
      <div className="flight-stats grid gap-[var(--space-md)]">
        <Panel className="scene time-view justify-center">
          <h2 className="hud-label">Now</h2>
          {nightSky}
          <div aria-hidden className="time-orbit">{dialMarks}</div>
          <p className="m-0 flex items-center gap-[var(--space-sm)]"><CalendarDays aria-hidden className="icon icon-sm" />{dateLabel}</p>
          <p className="m-0 clock glow-text text-[length:clamp(var(--size-clock-compact),15vw,var(--size-clock))] tracking-tight leading-none font-[number:var(--weight-semibold)]" aria-label={`Time ${nowLabel}`}>{nowLabel}</p>
          {londonParts(now).h < 4 && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Still {dateLabel}'s learning day · resets at 04:00</p>}
        </Panel>
        <Panel className="hud-level"
          title={game.data === false || !xp.data ? "Today's totals" : `Level ${xp.data.level}`}
          icon={<Layers aria-hidden className="icon" style={{ color: 'var(--accent)' }} />}
          actions={<span className="flex flex-wrap gap-[var(--space-md)]"><a href="#/odyssey" className="text-accent">Open Odyssey</a><a href="#/observatory" className="text-accent">View Observatory</a></span>}
        >
          {game.data !== false && xp.data && xp.data.needed > 0 && (
            <a href="#/odyssey" className="level-meter no-underline text-text flex flex-col gap-[var(--space-sm)]" aria-label={`Open Odyssey. Level ${xp.data.level}, ${xp.data.intoLevel} of ${xp.data.needed} XP`}>
              <div className="level-dial" aria-hidden="true">
                {dialMarks}
                <svg viewBox="0 0 100 100" fill="none" strokeWidth="5">
                  <circle cx="50" cy="50" r="36" stroke="var(--glass-ink)" />
                  <circle cx="50" cy="50" r="36" stroke="currentColor" pathLength={xp.data.needed} strokeDasharray={`${xp.data.intoLevel} ${xp.data.needed}`} transform="rotate(-90 50 50)" />
                </svg>
                <span>{xp.data.level}</span>
              </div>
              <p className="m-0 clock text-[length:var(--size-section)]">{xp.data.intoLevel} <span className="text-text-muted">/ {xp.data.needed} XP</span></p>
              <div className="xp-bar" aria-hidden><span style={{ width: `${Math.min(100, (xp.data.intoLevel / xp.data.needed) * 100)}%` }} /></div>
            </a>
          )}
        </Panel>
        <section className="hud-tile focus-stats"><h2 className="hud-label">Focus today</h2>
          <div className="focus-totals">
            <div><p className="focus-label m-0 text-text-muted text-[length:var(--size-caption)]">Study today</p><p className="m-0 clock text-[length:var(--size-section)]">{totals ? duration(totals.study) : '…'}</p></div>
            <div><p className="focus-label m-0 text-text-muted text-[length:var(--size-caption)]">Practice today</p><p className="m-0 clock text-[length:var(--size-section)]">{totals ? duration(totals.practice) : '…'}</p></div>
          </div>
          <a href="#/rhythm" className="text-accent text-[length:var(--size-caption)]">Open Rhythm</a>
        </section>
      </div>
      <Timeline now={now} spans={spans} colourOf={colourOf} />

      {/* The live session: the only element with the active light. */}
      <section aria-label={running ? 'Current session' : 'No active session'} className={`panel current-session euly-lead rounded-panel bg-surface border border-surface-raised p-[var(--space-lg)] xl:p-[var(--space-xl)] flex flex-wrap items-center gap-[var(--space-xl)] ${running ? 'live' : ''}`}>
        <div className="flex items-center gap-[var(--space-lg)] flex-1 min-w-[min(100%,16rem)]">
          <span aria-hidden className="tile" style={{ ['--tile' as string]: current ? `var(--subject-${current.colour})` : 'var(--surface-raised)', color: current ? undefined : 'var(--text-muted)' }}>{current ? current.name.slice(0, 1).toUpperCase() : <Timer className="icon" />}</span>
          <div className="flex flex-col gap-[var(--space-xs)] min-w-0">
            <p className="m-0 text-text-muted text-[length:var(--size-caption)] uppercase tracking-[0.08em]">{running ? 'Current session' : 'No active session'}</p>
            <h2 className="m-0 text-[length:var(--size-page)] leading-tight">{running ? current?.name ?? 'Session' : 'Ready when you are'}</h2>
            <p className="m-0 text-text-muted flex items-center gap-[var(--space-sm)]">
              {running && state.kind === 'focusing' && <span aria-hidden className="dot-live" />}
              {running ? `${session!.mode[0]!.toUpperCase() + session!.mode.slice(1)} · ${r.phase}` : 'Pick a subject in Sanctuary to start the clock.'}
            </p>
          </div>
        </div>
        {running && (
          <div className="flex flex-col gap-[var(--space-xs)] xl:border-l xl:border-surface-raised xl:pl-[var(--space-xl)]">
            <p className="m-0 text-text-muted flex items-center gap-[var(--space-xs)]"><Timer aria-hidden className="icon icon-sm" />{session!.mode[0]!.toUpperCase() + session!.mode.slice(1)}</p>
            <div className="clock glow-text text-[length:var(--size-clock-compact)] leading-none font-[number:var(--weight-semibold)]" role="timer" aria-label={`${r.phase} clock`}>{clock(r.clock)}</div>
            {r.sub && <p className="m-0 text-text-muted clock">{r.sub}</p>}
            {game.data !== false && <Provisional key={session!.id} minute={minute} paused={state.kind !== 'focusing'} />}
          </div>
        )}
        <a href="#/sanctuary" className="btn-link btn-glow bg-accent border-accent gap-[var(--space-sm)]" style={{ color: 'var(--on-accent)' }}><Timer aria-hidden className="icon icon-sm" />{running ? 'Open Sanctuary' : 'Choose an activity'}</a>
      </section>

      <div className="today-panels grid gap-[var(--space-xl)]">
        <div className="next-actions hud-tile"><h2 className="hud-label">Next actions</h2><MissionSummary now={now} /></div>
        <CalendarPanel now={now} />
        <DailyQuote dayStart={dayStart} />
      </div>
      <WeekStrip now={now} dayStart={dayStart} />
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
        <AcademyPriorities now={now} />
        <ForgeSuggestions />
      </div>
      <QuickCapture />
    </div>
  );
}

const hm = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit' });

/** Five hours around now: today's calendar (planned) above credited focus (actual), with a now marker. */
function Timeline({ now, spans, colourOf }: { now: number; spans: FocusSpan[]; colourOf: (id: string) => string }) {
  const minute = Math.floor(now / 60_000);
  const events = useLive(() => cachedToday(now), [minute]);
  const hour = 3600_000;
  const from = Math.floor((now - hour) / hour) * hour;
  const to = from + 5 * hour;
  const pct = (t: number) => `${((Math.min(Math.max(t, from), to) - from) / (to - from)) * 100}%`;
  const width = (a: number, b: number) => `max(3px, calc(${((Math.min(b, to) - Math.max(a, from)) / (to - from)) * 100}% - 3px))`;
  const timed = (events.data ?? []).filter((e) => !e.allDay && e.end > from && e.start < to);
  const rows = events.data ? agenda(events.data, from - 24 * hour, to + 24 * hour, now) : [];
  const next = rows.find((e) => e.state === 'next');
  const inMin = next ? Math.max(0, Math.round((next.start - now) / 60_000)) : 0;
  const focus = spans.filter((s) => s.end > from && s.start < to);
  const summary = `Learning day timeline, ${hm(from)} to ${hm(to)}. ${timed.length} calendar ${timed.length === 1 ? 'event' : 'events'} and ${focus.length} focus ${focus.length === 1 ? 'block' : 'blocks'} in view.`;
  return (
    <Panel className="hud-timeline" title="Learning day" icon={<CalendarDays aria-hidden className="icon" style={{ color: 'var(--accent)' }} />}
      aside={next ? <a href="#/chronos" className="no-underline text-text text-[length:var(--size-caption)] flex items-center gap-[var(--space-xs)]"><b>Next</b> · {next.title} {hm(next.start)} · in {inMin >= 60 ? `${Math.floor(inMin / 60)} h ${String(inMin % 60).padStart(2, '0')} min` : `${inMin} min`}<ChevronRight aria-hidden className="icon icon-sm" /></a> : undefined}>
      <div className="tl flex flex-col gap-[var(--space-xs)]" role="img" aria-label={summary}>
        <div className="tl-lane" title="Calendar">
          {timed.map((e) => (
            <span key={`${e.calendarId}:${e.id}`} className="tl-block" style={{ left: pct(e.start), width: width(e.start, e.end), background: e.colour ?? 'var(--subject-teal)', opacity: e.end <= now ? 0.6 : 1 }}>{e.title}</span>
          ))}
          {!timed.length && <span className="absolute inset-0 flex items-center px-[var(--space-sm)] text-text-muted text-[length:var(--size-caption)]">{events.data ? 'Nothing planned in this window' : <span className="calendar-unread">Calendar not read today</span>}</span>}
        </div>
        <div className="tl-lane" title="Focus">
          {focus.map((s, i) => (
            <span key={i} className="tl-block" style={{ left: pct(s.start), width: width(s.start, s.end), background: `var(--subject-${colourOf(s.activityId)})` }} />
          ))}
          {!focus.length && <span className="absolute inset-0 flex items-center px-[var(--space-sm)] text-text-muted text-[length:var(--size-caption)]">No focus in this window</span>}
        </div>
        <span aria-hidden className="tl-now" style={{ left: pct(now) }} />
      </div>
      <div aria-hidden className="time-scale relative h-5 whitespace-nowrap text-text-muted text-[length:var(--size-caption)] clock">
        {[0, 1, 2, 3, 4, 5].map((h) => <span key={h} className="absolute -translate-x-1/2 first:translate-x-0 last:-translate-x-full" style={{ left: `${h * 20}%` }}>{hm(from + h * hour)}</span>)}
      </div>
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Top lane: calendar. Bottom lane: focus Euly credited.</p>
    </Panel>
  );
}

/** Monday to Sunday: credited focus per learning day, today highlighted. */
function WeekStrip({ now, dayStart }: { now: number; dayStart: number }) {
  const weekday = (new Date(`${londonDate(dayStart + 12 * 3600_000)}T12:00:00Z`).getUTCDay() + 6) % 7;
  const starts: number[] = [dayStart];
  for (let i = 0; i < weekday; i++) starts.unshift(learningDayStart(starts[0]! - 1));
  while (starts.length < 7) starts.push(nextLearningDayStart(starts[starts.length - 1]!));
  const end = nextLearningDayStart(starts[6]!);
  const week = useLive(() => sessionsBetween(starts[0]!, end), [starts[0], Math.floor(now / 60_000)]);
  const per = starts.map((s, i) => {
    if (!week.data || s > now) return null;
    return focusTotals(focusSpans(week.data.intervals, s, i < 6 ? starts[i + 1]! : end, now)).total;
  });
  return (
    <Panel title="This week" className="[&_.day-cell]:bg-surface-raised" icon={<BarChart3 aria-hidden className="icon" style={{ color: 'var(--accent)' }} />} actions={<a href="#/observatory" className="text-accent">Open Observatory</a>}>
      <ol className="m-0 p-0 list-none grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-[var(--space-sm)]">
        {starts.map((s, i) => {
          const d = new Date(s + 12 * 3600_000);
          return (
            <li key={s} className="day-cell flex flex-col" aria-current={s === dayStart ? 'date' : undefined}>
              <span className="font-[number:var(--weight-semibold)]">{d.toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'short' })}</span>
              <span className="text-text-muted text-[length:var(--size-caption)]">{d.toLocaleDateString('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short' })}</span>
              <span className={`text-[length:var(--size-caption)] clock ${per[i] ? '' : 'text-text-muted'}`}>{per[i] === null ? (s > now ? '—' : '…') : per[i] ? duration(per[i]!) : 'No entries'}</span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}

/** "+N if finished now": an estimate only; the level meter shows settled XP. Recomputed each minute, frozen on breaks. */
function Provisional({ minute, paused }: { minute: number; paused: boolean }) {
  const live = useLive(async () => {
    const o = await openSession();
    return o.session ? provisionalXp(o.session, o.intervals) : null;
  }, [paused ? -1 : minute]);
  if (!live.data) return null;
  return (
    <p className="provisional-meter m-0 text-text-muted">
      Provisional session XP · {live.data.capped ? '+0 · daily limit reached' : `+${live.data.xp} if finished now`}
    </p>
  );
}

function QuickCapture() {
  const [text, setText] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);
  return (
    <Panel title="Quick capture" icon={<Lightbulb aria-hidden className="icon" style={{ color: 'var(--accent)' }} />} actions={<a href="#/cortex?view=inbox" className="text-accent">Open Inbox</a>}>
      <div className="flex flex-wrap items-center gap-[var(--space-md)]">
      <label className="sr-only" htmlFor="capture">Quick capture</label>
      <textarea id="capture" rows={1} className="flex-1 min-w-[14rem] resize-y rounded-control border border-border bg-canvas text-text px-[var(--space-md)] py-[10px] min-h-[var(--layout-target)]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a note, task or idea…" />
        <Button
          variant="primary"
          disabled={!text.trim() || saving}
          onClick={async () => {
            const id = pendingId ?? newId();
            setPendingId(id);
            setSaving(true);
            try {
              await saveCapture(id, text.trim());
              setText('');
              setPendingId(null);
              setStatus({ tone: 'success', msg: 'Saved on this device.' });
            } catch (e) {
              setStatus({ tone: 'danger', msg: `Not saved: ${(e as Error).message}. Your text is still here.` });
            } finally {
              setSaving(false);
              document.getElementById('capture')?.focus();
            }
          }}
        >
          <Inbox aria-hidden className="icon icon-sm" />Save to Inbox
        </Button>
      </div>
      {status && <span role="status" style={{ color: `var(--${status.tone})` }}>{status.msg}</span>}
    </Panel>
  );
}


function AcademyPriorities({ now }: { now: number }) {
  const today = londonDate(now);
  const { parsed, taught, sheetId, loaded } = useTracker();
  const exams = useLive(listExams);
  const topics = parsed.filter((p) => p.headerOk).flatMap((p) => p.topics);
  const next = reviseNext(topics, today, 3, undefined, taught, learningDayKey(now));
  const exam = exams.data?.find((e) => e.date >= today);
  const fetchedAt = Math.max(0, ...parsed.map((p) => p.fetchedAt));
  const title = (s: string) => SUBJECT_TABS.find((t) => t.key === s)?.title ?? s;
  return (
    <Panel icon={<GraduationCap aria-hidden className="icon text-accent" />} title="Academy revision priorities · All papers" description={fetchedAt ? `From your tracker · last synced ${new Date(fetchedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : undefined} actions={<a href="#/academy" className="text-accent">Open Academy</a>}>
      {exam && <p className="m-0"><span className="clock">{countdown(exam.date, today)}</span> <span className="text-text-muted">to {title(exam.subject)} {exam.paper}</span></p>}
      {!loaded ? <p className="m-0 text-text-muted">Loading…</p> : !sheetId ? <p className="m-0 text-text-muted">Connect your tracker in Academy.</p> : next.length === 0 ? <p className="m-0 text-text-muted">No revision priorities.</p> : (
        <ol className="m-0 pl-[var(--space-lg)] flex flex-col gap-[var(--space-xs)]">
          {next.map((r) => (
            <li key={r.topic.id}>{r.topic.name} <span className="text-text-muted text-[length:var(--size-caption)]">· {title(r.topic.subject)} · {r.score === null ? 'Never reviewed · Taught · Reserved slot · unscored' : `${ageLine(r.topic, today)} · Score ${r.score}`}</span></li>
          ))}
        </ol>
      )}
    </Panel>
  );
}

async function forgeSuggestions() {
  const studios = await listStudios();
  const out: Array<{ studio: string; skill: string }> = [];
  for (const st of studios) for (const sk of practiceSuggestions(st.def, (await studioEvidence(st)).current).slice(0, 1)) out.push({ studio: st.name, skill: sk.name });
  return { studios: studios.length, items: out.slice(0, 3) };
}

function ForgeSuggestions() {
  const s = useLive(forgeSuggestions);
  return (
    <Panel icon={<Hammer aria-hidden className="icon text-accent" />} title="Forge practice suggestions" actions={<a href="#/forge" className="text-accent">Open Forge</a>}>
      {!s.data ? <p className="m-0 text-text-muted">Loading…</p> : s.data.studios === 0 ? <p className="m-0 text-text-muted">Create a studio in Forge.</p> : s.data.items.length === 0 ? <p className="m-0 text-text-muted">No practice suggestions.</p> : (
        <ol className="m-0 pl-[var(--space-lg)]">{s.data.items.map((i) => <li key={i.studio + i.skill}>{i.skill} <span className="text-text-muted text-[length:var(--size-caption)]">· {i.studio} · Ready to demonstrate</span></li>)}</ol>
      )}
    </Panel>
  );
}

function DailyQuote({ dayStart }: { dayStart: number }) {
  // One quote per learning day from the Cockpit selection: kept across reloads, replaced at once
  // if withdrawn, cycling through every eligible quote before repeating.
  const day = londonDate(dayStart);
  const pick = useLive(async () => {
    const [quotes, cols, fav, prev] = await Promise.all([listAllQuotes(), listQuoteCollections(), getMeta(FAVOURITES_COCKPIT), getDailyPick()]);
    const eligible = eligibleQuotes(quotes, cols, fav === '1');
    const next = pickDaily(prev, eligible.map((q) => q.id), day);
    if (next !== prev) await setDailyPick(next);
    return quotes.find((q) => q.id === next.id) ?? null;
  }, [day]);
  const q = pick.data;
  if (!q) return null;
  return (
    <figure className="hud-tile transmission m-0 rounded-panel bg-surface p-[var(--space-lg)] flex flex-col gap-[var(--space-xs)]">
      <h2 className="hud-label">Transmission</h2>
      <blockquote className="m-0 whitespace-pre-wrap">“{q.text}”</blockquote>
      <figcaption className="text-text-muted text-[length:var(--size-caption)]">{[displayAuthor(q.author), q.sourceTitle, q.locator].filter(Boolean).join(' · ')} · <a href={`#/athena?item=${q.itemId}`}>Open in Athena</a></figcaption>
    </figure>
  );
}
