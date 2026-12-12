import { MissionSummary } from './Mission';
import { useEffect, useMemo, useState } from 'react';
import { focusSpans, focusTotals, learningDayStart, nextLearningDayStart, newId } from '@euly/shared';
import { listActivities, openSession, provisionalXp, recomputeXp, saveCapture, sessionsBetween, xpStatus } from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Button, LevelMeter, Panel, Swatch, activeCard } from '../ui/kit';
import { clock, duration } from '../ui/format';
import { PendingReviews, readout, useSession } from './Sanctuary';
import { useTracker } from './Academy';
import { SUBJECT_TABS, ageLine, countdown, learningDayKey, londonDate, reviseNext } from '@euly/shared';
import { gameOn, listExams, listStudios, studioEvidence } from '../db/repo';
import { displayAuthor, eligibleQuotes, londonParts, pickDaily, practiceSuggestions } from '@euly/shared';
import { getDailyPick, getMeta, listAllQuotes, listQuoteCollections, setDailyPick } from '../db/repo';
import { FAVOURITES_COCKPIT } from './Quotes';
import { CalendarPanel } from './CalendarPanel';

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
  const longDate = new Date(now).toLocaleDateString('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      <PendingReviews />
      {/* Hero: the time of day beside the live session, which alone gets the active light. */}
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-[minmax(14rem,auto)_1fr]">
        <Panel className="justify-center">
          <p className="m-0 clock text-[length:var(--size-clock)] leading-none" aria-label={`Time ${nowLabel}`}>{nowLabel}</p>
          <p className="m-0 text-text-muted">
            {longDate}
            {londonParts(now).h < 4 && <><br />Still {dateLabel}'s learning day · resets at 04:00</>}
          </p>
        </Panel>
        <section
          aria-label={running ? 'Current session' : 'No active session'}
          className="panel rounded-panel bg-surface border p-[var(--space-lg)] xl:p-[var(--space-xl)] flex flex-wrap items-center gap-[var(--space-xl)]"
          style={{ borderColor: running ? 'var(--accent)' : 'var(--surface-raised)', ...(state.kind === 'focusing' && current ? activeCard(current.colour) : {}) }}
        >
          <div className="flex-1 min-w-[12rem] flex flex-col gap-[var(--space-xs)]">
            <p className="m-0 text-text-muted text-[length:var(--size-caption)] uppercase tracking-wide">{running ? 'Current session' : 'No active session'}</p>
            <h2 className="flex items-center gap-[var(--space-sm)]">{running ? <>{current && <Swatch colour={current.colour} />}{current?.name ?? 'Session'}</> : 'Ready when you are'}</h2>
            {running ? (
              <p className="m-0 text-text-muted">{session!.mode[0]!.toUpperCase() + session!.mode.slice(1)} · {r.phase}</p>
            ) : (
              <p className="m-0 text-text-muted">Pick an activity in Sanctuary to start the clock.</p>
            )}
          </div>
          {running && (
            <div className="flex flex-col gap-[var(--space-xs)]">
              <div className="clock text-[length:var(--size-clock-compact)] leading-none" role="timer" aria-label={`${r.phase} clock`}>{clock(r.clock)}</div>
              {r.sub && <p className="m-0 text-text-muted clock">{r.sub}</p>}
              {game.data !== false && <Provisional key={session!.id} minute={minute} paused={state.kind !== 'focusing'} />}
            </div>
          )}
          <a href="#/sanctuary" className="btn-link bg-accent text-on-accent border-accent">{running ? 'Open Sanctuary' : 'Choose an activity'}</a>
        </section>
      </div>
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-3">
        <MissionSummary now={now} />
        <CalendarPanel now={now} />
        <Panel title="Today's totals" actions={<span className="flex flex-wrap gap-[var(--space-md)]"><a href="#/rhythm" className="text-accent">Open Rhythm</a><a href="#/observatory" className="text-accent">View Observatory</a></span>}>
          <div className="flex gap-[var(--space-xl)]">
            <div><p className="m-0 text-text-muted">Study</p><p className="m-0 clock text-[length:var(--size-section)]">{totals ? duration(totals.study) : '…'}</p></div>
            <div><p className="m-0 text-text-muted">Practice</p><p className="m-0 clock text-[length:var(--size-section)]">{totals ? duration(totals.practice) : '…'}</p></div>
          </div>
          {game.data === false ? null : xp.data ? (
            <a href="#/odyssey" className="no-underline text-text" aria-label={`Open Odyssey. Level ${xp.data.level}, ${xp.data.intoLevel} of ${xp.data.needed} XP`}><LevelMeter level={xp.data.level} into={xp.data.intoLevel} needed={xp.data.needed} /></a>
          ) : (
            <p className="m-0 text-text-muted">Level unavailable</p>
          )}
        </Panel>
      </div>
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
        <AcademyPriorities now={now} />
        <ForgeSuggestions />
      </div>
      <DailyQuote dayStart={dayStart} />
      <QuickCapture />
    </div>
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
    <p className="m-0 text-text-muted">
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
    <Panel title="Quick capture" actions={<a href="#/inbox" className="text-accent">Open Inbox</a>}>
      <label className="sr-only" htmlFor="capture">Quick capture</label>
      <textarea id="capture" rows={3} className="rounded-control border border-border bg-canvas text-text p-[var(--space-md)]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a note…" />
      <div className="flex items-center gap-[var(--space-md)]">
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
          Save
        </Button>
        {status && <span role="status" style={{ color: `var(--${status.tone})` }}>{status.msg}</span>}
      </div>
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
    <Panel title="Academy revision priorities · All papers" description={fetchedAt ? `From your tracker · last synced ${new Date(fetchedAt).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}` : undefined} actions={<a href="#/academy" className="text-accent">Open Academy</a>}>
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
    <Panel title="Forge practice suggestions" actions={<a href="#/forge" className="text-accent">Open Forge</a>}>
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
    <figure className="m-0 rounded-panel bg-surface p-[var(--space-lg)] flex flex-col gap-[var(--space-xs)]">
      <blockquote className="m-0 whitespace-pre-wrap">“{q.text}”</blockquote>
      <figcaption className="text-text-muted text-[length:var(--size-caption)]">{[displayAuthor(q.author), q.sourceTitle, q.locator].filter(Boolean).join(' · ')} · <a href={`#/athena?item=${q.itemId}`}>Open in Athena</a></figcaption>
    </figure>
  );
}
