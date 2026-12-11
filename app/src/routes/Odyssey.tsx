import { useMemo, useState } from 'react';
import {
  SUBJECT_TABS, achievements, countdown, daysSince, explainSpans, focusSpans, focusTotals, learningDayKey, learningDayStart, levelFor,
  eligibleSpans, levelMilestones, londonDate, nextLearningDayStart, statusOf, totalXp, weekEnd, weekStart, QUESTS, QUEST_RULE, QUEST_XP, questName, questProgress, derivedId, type LedgerEntry, type QuestFacts, type SpanAward, type Interval, type OffPeriod, type Session
} from '@euly/shared';
import { allSessions, demonstrations, gameOn, rewardFacts, ledger, listActivities, listEvidence, listExams, listStudios, setGame, type Activity } from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Button, LevelMeter, Panel, Swatch } from '../ui/kit';
import { duration, time } from '../ui/format';
import { useTracker } from './Academy';

const dayLabel = (key: string) => new Date(key + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const RARITY_TEXT = { common: 'Common', uncommon: 'Uncommon', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' } as const;

/** Ledger awards with their session and activity, shared by Odyssey and XP history. */
function useAwards(now: number) {
  const l = useLive(ledger);
  const s = useLive(allSessions);
  const f = useLive(rewardFacts);
  const acts = useLive(() => listActivities(true));
  const minute = Math.floor(now / 60000);
  return useMemo(() => {
    if (!l.data || !s.data || !acts.data || !f.data) return null;
    const sessions = new Map(s.data.sessions.map((x) => [x.id, x]));
    // Explained from chronological credited spans, with each minute's own activity.
    const days = explainSpans(eligibleSpans(f.data.settled, f.data.off, minute * 60000 + 59999));
    const rows = [...days.entries()].flatMap(([day, awards]) => awards.map((a) => ({ day, award: a, session: sessions.get(a.sessionId) ?? null })));
    return { rows, xp: totalXp(l.data), ledger: l.data, sessions: s.data.sessions, activities: acts.data, facts: f.data };
  }, [l.data, s.data, acts.data, f.data, minute]);
}

export function GameOff() {
  return (
    <Panel title="Gamification is off" description="Game features are hidden and no new XP is earned. Your learning records and earlier XP are still saved.">
      <a href="#/settings">Open Settings</a>
    </Panel>
  );
}

export function Odyssey() {
  const on = useLive(gameOn);
  const now = useNow(60000);
  const data = useAwards(now);
  const demo = useLive(demonstrations);
  if (on.data === false) return <GameOff />;
  if (!data || !demo.data) return <p className="text-text-muted">Loading…</p>;
  const facts = { data: data.facts };
  const lvl = levelFor(data.xp);
  const byActivity = new Map<string, number>();
  for (const r of data.rows) {
    const a = r.award.activityId;
    byActivity.set(a, (byActivity.get(a) ?? 0) + r.award.xp);
  }
  const questTotal = data.ledger.filter((e) => e.ruleId === QUEST_RULE.id).reduce((a, e) => a + e.units, 0);
  const ach = achievements(facts.data.settled, demo.data, now, facts.data.off);
  const hall = [
    ...levelMilestones(data.ledger).map((m) => ({ day: m.day, text: `Reached level ${m.level}`, href: `#/xp?day=${m.day}` })),
    ...ach.filter((a) => a.unlockedOn).map((a) => ({ day: a.unlockedOn!, text: `${a.name} (${RARITY_TEXT[a.rarity]})`, href: '' }))
  ].sort((a, b) => b.day.localeCompare(a.day));

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      <div className="flex flex-wrap gap-[var(--space-md)]"><a href="#/xp">XP history</a><a href="#/settings">Game settings</a></div>
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
        <Panel title="Your profile">
          <LevelMeter level={lvl.level} into={lvl.intoLevel} needed={lvl.needed} />
          <p className="m-0">Lifetime XP <span className="clock">{data.xp}</span></p>
          <p className="m-0 text-text-muted">{ach.some((a) => a.unlockedOn) ? `Title: ${[...ach].reverse().find((a) => a.unlockedOn)!.name}` : 'No title earned'}</p>
          <p className="m-0 text-text-muted text-[length:var(--size-caption)]">XP comes from credited focus time (the first 4 hours each learning day earn full XP, the next 4 hours half, then none) and finished quests (+10 daily, +30 weekly). Your level records activity. It says nothing about your worth.</p>
        </Panel>
        <Panel title="XP by activity" description="Each activity's share of the XP above. Not a measure of skill.">
          {questTotal > 0 && <p className="m-0 flex justify-between"><span>Quests</span><a className="clock" href="#/xp?day=">{questTotal} XP</a></p>}
          {byActivity.size === 0 && questTotal === 0 ? <p className="m-0 text-text-muted">No XP yet.</p> : (
            <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
              {[...byActivity].sort((a, b) => b[1] - a[1]).map(([id, xp]) => {
                const a = data.activities.find((x) => x.id === id);
                return <li key={id} className="flex items-center gap-[var(--space-sm)]">{a && <Swatch colour={a.colour} />}<span className="flex-1">{a?.name ?? 'Unassigned'}</span><a className="clock" href={`#/xp?activity=${id}`}>{xp} XP</a></li>;
              })}
            </ul>
          )}
        </Panel>
      </div>
      <Quests now={now} sessions={data.sessions} settled={facts.data.settled} off={facts.data.off} ledger={data.ledger} />
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
        <Panel title="Campaigns"><p className="m-0 text-text-muted">The Scholar, The Return and other campaigns arrive in a later update.</p></Panel>
        <ExamBosses now={now} />
        <Panel title="Achievements">
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
            {ach.map((a) => (
              <li key={a.key}>
                <p className="m-0">{a.name} · <span style={{ color: `var(--rarity-${a.rarity})` }}>{RARITY_TEXT[a.rarity]}</span> · <span className="text-text-muted">{a.unlockedOn ? `Unlocked ${dayLabel(a.unlockedOn)}` : 'Not yet unlocked'}</span></p>
                <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{a.criterion}</p>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title="Hall of fame">
          {hall.length === 0 ? <p className="m-0 text-text-muted">Your first recorded milestone will appear here.</p> : (
            <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
              {hall.map((h) => <li key={h.day + h.text}><span className="text-text-muted">{dayLabel(h.day)}</span> · {h.href ? <a href={h.href}>{h.text}</a> : h.text}</li>)}
            </ul>
          )}
        </Panel>
      </div>
    </div>
  );
}

function Quests({ now, sessions, settled, off, ledger }: { now: number; sessions: Session[]; settled: Interval[]; off: OffPeriod[]; ledger: LedgerEntry[] }) {
  const dayStart = learningDayStart(now);
  const wk = weekStart(now);
  const wkEnd = weekEnd(wk);
  const today = londonDate(now);
  const evidence = useLive(async () => (await Promise.all((await listStudios()).map((s) => listEvidence(s.id)))).flat());
  const { parsed } = useTracker();
  // Progress uses the same settled, eligible facts as the XP rebuild (shared/quests.ts), so what
  // is shown here is exactly what earns the reward.
  const f: QuestFacts = {
    sessions, spans: eligibleSpans(settled, off, now), off, now,
    evidence: (evidence.data ?? []).map((e) => e.createdAt),
    reviews: [...new Map(parsed.flatMap((p) => p.topics).filter((t) => !t.duplicateOf && t.lastReviewed && statusOf(t, today) !== 'check').map((t) => [t.id, { id: t.id, date: t.lastReviewed! }])).values()]
  };
  const earned = new Set(ledger.filter((e) => e.ruleId === QUEST_RULE.id).map((e) => e.id));
  const item = (key: (typeof QUESTS)[number]['key'], source: string) => {
    const q = QUESTS.find((x) => x.key === key)!;
    const start = q.cycle === 'daily' ? dayStart : wk;
    const { done } = questProgress(q, f, start);
    const got = earned.has(derivedId(QUEST_RULE.id, QUEST_RULE.version, q.key, learningDayKey(start)));
    return (
      <li className="flex flex-col">
        <span className="flex justify-between gap-[var(--space-md)]"><span>{q.name}</span><span className="clock" style={{ color: done >= q.of ? 'var(--success)' : undefined }}>{Math.min(done, q.of)} of {q.of}</span></span>
        <span className="text-text-muted text-[length:var(--size-caption)]">{source} · {got ? `Earned +${QUEST_XP[q.cycle]} XP` : done >= q.of ? `+${QUEST_XP[q.cycle]} XP when progress is next saved` : `Reward +${QUEST_XP[q.cycle]} XP`}</span>
      </li>
    );
  };
  const latest = sessions.filter((s) => s.endedAt !== null && s.endedAt >= dayStart).sort((a, b) => b.endedAt! - a.endedAt!)[0];
  const range = `${new Date(wk).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to ${new Date(wkEnd).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, 04:00`;
  return (
    <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
      <Panel title="Daily quests" description="Today's learning day, until 04:00. Each finished quest adds its reward once, automatically.">
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
          {item('session', latest ? `Latest: ${time(latest.endedAt!)}` : 'Sanctuary')}
          {item('evidence', 'Forge')}
        </ul>
      </Panel>
      <Panel title="Weekly quests" description={`Monday to Monday: ${range}`}>
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
          {item('focus-days', 'Sanctuary')}
          {item('topics', parsed.length ? 'From your tracker as last synced' : 'Source unavailable: connect your tracker in Academy')}
        </ul>
      </Panel>
      <p className="m-0 text-text-muted xl:col-span-2">Rest days cost no XP. There is no streak to maintain.</p>
    </div>
  );
}

function ExamBosses({ now }: { now: number }) {
  const exams = useLive(listExams);
  const { parsed } = useTracker();
  const today = londonDate(now);
  const title = (k: string) => SUBJECT_TABS.find((s) => s.key === k)?.title ?? k;
  return (
    <Panel title="Exam bosses" description="Preparation counts topics reviewed in the last 28 days. It makes no prediction about marks.">
      {!exams.data?.length ? <p className="m-0 text-text-muted">No exam dates recorded.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
          {exams.data.map((e) => {
            const topics = parsed.find((p) => p.subject === e.subject)?.topics ?? [];
            const fresh = topics.filter((t) => { const s = statusOf(t, today); return (s === 'recent' || s === 'stale') && (daysSince(t, today) ?? 99) < 28; }).length;
            const c = countdown(e.date, today);
            return (
              <li key={e.id} className={c === 'Finished' ? 'text-text-muted' : ''}>
                <p className="m-0">{title(e.subject)} · {e.paper} <span className="text-text-muted">{e.code}</span></p>
                <p className="m-0 text-text-muted text-[length:var(--size-caption)]">
                  {c === 'Finished' ? 'Exam date passed' : c === 'Today' ? 'Exam today' : `${c} · ${dayLabel(e.date)} ${e.session}`}
                  {topics.length > 0 && c !== 'Finished' && ` · ${fresh} of ${topics.length} topics reviewed recently`} · <a href="#/academy">Open Academy</a>
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

// ---------------- XP history ----------------

export function XpHistory() {
  const on = useLive(gameOn);
  const now = useNow(60000);
  const data = useAwards(now);
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const [day, setDay] = useState<string | null>(q.get('day') ?? learningDayKey(now));
  const [activity, setActivity] = useState<string | null>(q.get('activity'));
  const [open, setOpen] = useState<string | null>(null);
  if (on.data === false) return <GameOff />;
  if (!data) return <p className="text-text-muted">Loading…</p>;
  const shift = (n: number) => { const d = new Date((day ?? learningDayKey(now)) + 'T12:00:00'); d.setDate(d.getDate() + n); setDay(learningDayKey(learningDayStart(d.getTime()))); };
  const rows = data.rows.filter((r) => (!day || r.day === day) && (!activity || r.award.activityId === activity)).sort((a, b) => b.award.at - a.award.at);
  // Quest rewards belong to no activity, so an activity filter leaves them out.
  const quests = activity ? [] : data.ledger.filter((e) => e.ruleId === QUEST_RULE.id && (!day || e.period === day)).sort((a, b) => b.period.localeCompare(a.period));
  const total = rows.reduce((a, r) => a + r.award.xp, 0) + quests.reduce((a, e) => a + e.units, 0);
  const count = rows.length + quests.length;
  const running = data.sessions.find((s) => s.endedAt === null);
  const actName = (id: string | undefined) => data.activities.find((a: Activity) => a.id === id)?.name ?? 'Unassigned';
  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      <a href="#/odyssey" className="self-start">Back to Odyssey</a>
      <Panel>
        <div className="flex flex-wrap items-end gap-[var(--space-sm)]">
          <Button onClick={() => shift(-1)}>Previous day</Button>
          <label className="flex flex-col text-text-muted text-[length:var(--size-caption)]">Day
            <input type="date" className="min-h-[var(--layout-target)] rounded-control border border-border bg-canvas text-text px-[var(--space-md)]" value={day ?? ''} onChange={(e) => setDay(e.target.value || null)} />
          </label>
          <Button onClick={() => shift(1)}>Next day</Button>
          <Button onClick={() => setDay(learningDayKey(now))}>Today</Button>
          <Button onClick={() => setDay(null)}>All dates</Button>
          <label className="flex flex-col text-text-muted text-[length:var(--size-caption)]">Activity
            <select className="min-h-[var(--layout-target)] rounded-control border border-border bg-canvas text-text px-[var(--space-md)]" value={activity ?? ''} onChange={(e) => setActivity(e.target.value || null)}>
              <option value="">All</option>{data.activities.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          </label>
          <Button onClick={() => { setDay(learningDayKey(now)); setActivity(null); }}>Clear filters</Button>
        </div>
        <h2>{count} entr{count === 1 ? 'y' : 'ies'} · {total} XP credited{day ? ` on ${dayLabel(day)}` : ''}{activity ? ` for ${actName(activity)}` : ''}</h2>
        <p role="status" className="sr-only">{count} entries, {total} XP</p>
        {running && <p className="m-0 text-text-muted">Session in progress. Its XP is provisional and appears here once you finish it. <a href="#/sanctuary">Open Sanctuary</a></p>}
        {quests.length > 0 && (
          <ul className="m-0 p-0 list-none flex flex-col" aria-label="Quest rewards">
            {quests.map((e) => {
              const [key, cycle] = e.sourceId.split(':') as [string, string];
              const weekly = QUESTS.find((q) => q.key === key)?.cycle === 'weekly';
              return (
                <li key={e.id} className="border-t border-border py-[var(--space-sm)] grid gap-x-[var(--space-md)] sm:grid-cols-[1fr_6rem_10rem_10rem] items-baseline">
                  <span>{dayLabel(e.period)} <span className="text-text-muted">· Quest: {questName(key)}{weekly ? ` (week of ${dayLabel(cycle)})` : ''}</span></span>
                  <span className="clock">+{e.units} XP</span>
                  <span className="text-text-muted">Quests v1</span>
                  <span className="text-text-muted">{weekly ? 'Weekly quest' : 'Daily quest'}</span>
                </li>
              );
            })}
          </ul>
        )}
        {count === 0 ? <p className="m-0 text-text-muted">{day && !activity ? 'No XP recorded. Rest days cost no XP.' : 'No XP entries match these filters.'}</p> : (
          <ul className="m-0 p-0 list-none flex flex-col">
            {rows.map((r) => (
              <li key={r.award.key} className="border-t border-border py-[var(--space-sm)] flex flex-col gap-[var(--space-xs)]">
                <div className="grid gap-x-[var(--space-md)] sm:grid-cols-[1fr_6rem_10rem_10rem] items-baseline">
                  <span>{dayLabel(r.day)} · {time(r.award.at)} <span className="text-text-muted">· {actName(r.award.activityId)} · Sanctuary</span></span>
                  <span className="clock" aria-label={`${r.award.xp} XP credited for ${actName(r.award.activityId)}, ${r.award.cap.toLowerCase()}`}>{r.award.xp > 0 ? `+${r.award.xp}` : '0'} XP</span>
                  <span className="text-text-muted">Focus time v2</span>
                  <span className="text-text-muted">{r.award.cap}</span>
                </div>
                <Button variant="link" className="self-start" aria-expanded={open === r.award.key} onClick={() => setOpen(open === r.award.key ? null : r.award.key)}>{open === r.award.key ? 'Hide calculation' : 'View calculation'}</Button>
                {open === r.award.key && <Calculation a={r.award} />}
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function Calculation({ a }: { a: SpanAward }) {
  const row = (k: string, v: string) => <><dt className="text-text-muted">{k}</dt><dd className="m-0">{v}</dd></>;
  return (
    <section aria-label="Calculation" className="rounded-control bg-canvas p-[var(--space-md)]">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-[var(--space-lg)] gap-y-[var(--space-xs)] m-0">
        {row('Eligible focus', `${duration(a.ms)} credited this learning day (breaks, overlaps and time with gamification off excluded)`)}
        {row('Already counted that day', `${a.minutesBefore} min before this entry's first minute (minutes count in time order)`)}
        {row('Rule', 'Focus time v2: first 240 min a day at 1 XP/min, next 240 min at ½ XP/min, then 0')}
        {row('This session', `${a.fullMin} min full rate + ${a.halfMin} min half rate${a.noneMin ? ` + ${a.noneMin} min past the daily limit` : ''}`)}
        {row('Credited', `${a.xp} XP`)}
      </dl>
    </section>
  );
}
