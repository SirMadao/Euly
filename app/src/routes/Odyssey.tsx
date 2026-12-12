import './xp-instruments.css';
import { dialMarks } from '../ui/DialMarks';
import { nightSky } from '../ui/NightSky';
import { CalendarDays, ChartColumn, Flag, GraduationCap, History, Layers, Medal, Target, Trophy } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  SUBJECT_TABS, achievements, countdown, daysSince, explainSpans, focusSpans, focusTotals, learningDayKey, learningDayStart, levelFor, xpToAdvance, QUEST_MIN_MS,
  eligibleSpans, levelMilestones, londonDate, nextLearningDayStart, statusOf, totalXp, weekEnd, weekStart, QUESTS, QUEST_RULE, QUEST_XP, questName, questProgress, derivedId, type LedgerEntry, type QuestFacts, type SpanAward, type Interval, type OffPeriod, type Session
} from '@euly/shared';
import { allSessions, demonstrations, evidenceTimes, reviewFacts, gameOn, getMeta, setMeta, rewardFacts, ledger, listActivities, listExams, setGame, type Activity } from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Button, LevelMeter, Panel, Swatch } from '../ui/kit';
import { duration, time } from '../ui/format';
import { useTracker } from './Academy';

const dayLabel = (key: string) => new Date(key + 'T12:00:00').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
/** Where each quest's award appears in XP history's source filter. */
const QUEST_SOURCE: Record<string, Source> = { session: 'quests', 'focus-days': 'quests', evidence: 'forge', topics: 'academy' };
type Source = 'all' | 'sanctuary' | 'academy' | 'forge' | 'athena' | 'quests';
const SOURCES: Array<[Source, string]> = [['all', 'All sources'], ['sanctuary', 'Sanctuary'], ['academy', 'Academy'], ['forge', 'Forge'], ['athena', 'Athena'], ['quests', 'Quests']];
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
    <div className="euly-view euly-night hud odyssey-view flex flex-col gap-[var(--space-xl)]">
      <div className="flex flex-wrap items-center gap-[var(--space-md)] [&_a]:rounded-control [&_a]:bg-surface-raised [&_a]:px-[var(--space-md)] [&_a]:inline-flex [&_a]:items-center [&_a]:min-h-[var(--layout-target)]"><a href="#/xp">XP history</a><a href="#/ascension">View attribute growth</a><a href="#/settings">Game settings</a></div>
      <Panel icon={<Layers aria-hidden className="icon text-accent" />} className="scene profile-card" title="Your profile">
        {nightSky}
        <div className="level-hero">
          <div className="level-seal">
            {dialMarks}
            <svg className="crest" aria-hidden viewBox="0 0 100 110" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M50 3 95 28V80L50 106 5 80V28Z" fill="var(--canvas)" />
            <path d="M50 10 89 32V76L50 99 11 76V32Z" fill="var(--glass-ink)" />
            <path d="M50 19 58 43 76 51 58 59 50 84 42 59 24 51 42 43Z" fill="currentColor" />
            <path d="M50 26V76L56 56 70 51 56 46Z" fill="var(--canvas)" stroke="none" />
            </svg>
          </div>
          <div className="level-info xp-instrument">
            <LevelMeter level={lvl.level} into={lvl.intoLevel} needed={lvl.needed} />
            <p className="m-0 clock">{lvl.intoLevel} of {lvl.needed} XP towards level {lvl.level + 1}</p>
          </div>
        </div>
        <p className="m-0 euly-tile flex items-center justify-between gap-[var(--space-sm)]">Lifetime XP <span className="clock text-[length:var(--size-page)] text-accent">{data.xp}</span></p>
        <HowLevels xp={data.xp} level={lvl.level} />
        <p className="m-0 text-text-muted">{ach.some((a) => a.unlockedOn) ? `Title: ${[...ach].reverse().find((a) => a.unlockedOn)!.name}` : 'No title earned'}</p>
        <p className="sr-only">XP comes from credited focus time (the first 4 hours each learning day earn full XP, the next 4 hours half, then none) and finished quests (+10 daily, +30 weekly). Your level records activity. It says nothing about your worth.</p>
      </Panel>
      <Quests now={now} sessions={data.sessions} settled={facts.data.settled} off={facts.data.off} ledger={data.ledger} />
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
        <Panel icon={<ChartColumn aria-hidden className="icon text-accent" />} title="XP by activity" description="Each activity's share of the XP above. Not a measure of skill.">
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
        <RecentXp rows={data.rows} ledger={data.ledger} actName={(id) => data.activities.find((a) => a.id === id)?.name ?? 'Unassigned'} />
      </div>
        <Streak settled={facts.data.settled} off={facts.data.off} now={now} />
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
        <Panel icon={<Flag aria-hidden className="icon text-accent" />} title="Campaigns"><p className="m-0 text-text-muted">The Scholar, The Return and other campaigns arrive in a later update.</p></Panel>
        <ExamBosses now={now} />
        <Panel icon={<Trophy aria-hidden className="icon text-accent" />} title="Achievements">
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
            {ach.map((a) => (
              <li key={a.key} style={{ ['--hue' as string]: `var(--rarity-${a.rarity})` }}>
                <p className="m-0">{a.name} · <span style={{ color: 'var(--hue)' }}>{RARITY_TEXT[a.rarity]}</span> · <span className="text-text-muted">{a.unlockedOn ? `Unlocked ${dayLabel(a.unlockedOn)}` : 'Not yet unlocked'}</span></p>
                <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{a.criterion}</p>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel icon={<Medal aria-hidden className="icon text-accent" />} title="Hall of fame">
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
  const evidence = useLive(evidenceTimes);
  const reviews = useLive(reviewFacts);
  // Progress uses the same settled, eligible facts as the XP rebuild (shared/quests.ts), so what
  // is shown here is exactly what earns the reward.
  const f: QuestFacts = {
    sessions, spans: eligibleSpans(settled, off, now), off, now,
    evidence: evidence.data ?? [],
    reviews: reviews.data ?? []
  };
  const earned = new Set(ledger.filter((e) => e.ruleId === QUEST_RULE.id).map((e) => e.id));
  const item = (key: (typeof QUESTS)[number]['key'], source: string) => {
    const q = QUESTS.find((x) => x.key === key)!;
    const start = q.cycle === 'daily' ? dayStart : wk;
    const { done } = questProgress(q, f, start);
    const got = earned.has(derivedId(QUEST_RULE.id, QUEST_RULE.version, q.key, learningDayKey(start)));
    return (
      <li className="quest-row flex flex-col">
        <svg aria-hidden viewBox="0 0 36 40" className="quest-gem" fill="none" stroke="currentColor"><path d="M18 2 34 11V29L18 38 2 29V11Z" fill="currentColor" fillOpacity=".12" /><path d="M18 8 25 20 18 32 11 20Z" fill="currentColor" /><path d="M18 12 22 20 18 28Z" fill="var(--canvas)" stroke="none" /></svg>
        <span className="flex justify-between gap-[var(--space-md)]"><span>{q.name}</span><span className="clock" style={{ color: done >= q.of ? 'var(--success)' : undefined }}>{Math.min(done, q.of)} of {q.of}</span></span>
        <progress className="quest-progress" aria-hidden="true" value={Math.min(done, q.of)} max={q.of} />
        <span className="text-text-muted text-[length:var(--size-caption)] clock">{source} · {got ? <a href={`#/xp?source=${QUEST_SOURCE[q.key]}&day=`}>Award recorded · +{QUEST_XP[q.cycle]} XP</a> : done >= q.of ? 'Complete · award pending' : `Reward +${QUEST_XP[q.cycle]} XP`}</span>
      </li>
    );
  };
  const latest = sessions.filter((s) => s.endedAt !== null && s.endedAt >= dayStart).sort((a, b) => b.endedAt! - a.endedAt!)[0];
  const range = `${new Date(wk).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} to ${new Date(wkEnd).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}, 04:00`;
  return (
    <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
      <Panel icon={<Target aria-hidden className="icon text-accent" />} title="Daily quests" description="Today's learning day, until 04:00. Each finished quest adds its reward once, automatically.">
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
          {item('session', latest ? `Latest: ${time(latest.endedAt!)}` : 'Sanctuary')}
          {item('evidence', 'Forge')}
        </ul>
      </Panel>
      <Panel icon={<CalendarDays aria-hidden className="icon text-accent" />} title="Weekly quests" description={`Monday to Monday: ${range}`}>
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
          {item('focus-days', 'Sanctuary')}
          {item('topics', 'Reviews recorded this week')}
        </ul>
      </Panel>
      <p className="m-0 text-text-muted xl:col-span-2">Rest days cost no XP, and nothing resets when you rest.</p>
    </div>
  );
}

function ExamBosses({ now }: { now: number }) {
  const exams = useLive(listExams);
  const { parsed } = useTracker();
  const today = londonDate(now);
  const title = (k: string) => SUBJECT_TABS.find((s) => s.key === k)?.title ?? k;
  return (
    <Panel icon={<GraduationCap aria-hidden className="icon text-accent" />} title="Exam bosses">
      <p className="sr-only">Preparation counts topics reviewed in the last 28 days. It makes no prediction about marks.</p>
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
  const [source, setSource] = useState<Source>((SOURCES.find(([k]) => k === q.get('source'))?.[0]) ?? 'all');
  const [open, setOpen] = useState<string | null>(null);
  const reviews = useLive(reviewFacts);
  const { parsed } = useTracker();
  if (on.data === false) return <GameOff />;
  if (!data) return <p className="text-text-muted">Loading…</p>;
  const shift = (n: number) => { const d = new Date((day ?? learningDayKey(now)) + 'T12:00:00'); d.setDate(d.getDate() + n); setDay(learningDayKey(learningDayStart(d.getTime()))); };
  const rows = source === 'all' || source === 'sanctuary' ? data.rows.filter((r) => (!day || r.day === day) && (!activity || r.award.activityId === activity)).sort((a, b) => b.award.at - a.award.at) : [];
  // Quest rewards belong to no activity, so an activity filter leaves them out. Academy and Forge
  // show the quests their records support; Quests shows every quest award.
  const questKeys = source === 'all' || source === 'quests' ? null : source === 'academy' ? ['topics'] : source === 'forge' ? ['evidence'] : [];
  const quests = activity ? [] : data.ledger.filter((e) => e.ruleId === QUEST_RULE.id && (!day || e.period === day) && (!questKeys || questKeys.includes(e.sourceId.split(':')[0]!))).sort((a, b) => b.period.localeCompare(a.period));
  const topicName = (id: string) => { for (const p of parsed) { const t = p.topics.find((x) => x.id === id); if (t) return `${t.ref} ${t.name}`.trim(); } return 'Topic no longer in the tracker'; };
  const contributing = (e: LedgerEntry) => {
    const [key, cycle] = e.sourceId.split(':') as [string, string];
    if (key !== 'topics') return null;
    const from = learningDayStart(Date.parse(`${cycle}T12:00:00Z`)), to = weekEnd(from);
    const ids = [...new Set((reviews.data ?? []).filter((r) => r.at >= from && r.at < to).map((r) => r.id))];
    return ids.length ? `Topics: ${ids.map(topicName).join(', ')}` : null;
  };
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
          <label className="flex flex-col text-text-muted text-[length:var(--size-caption)]">Source
            <select className="min-h-[var(--layout-target)] rounded-control border border-border bg-canvas text-text px-[var(--space-md)]" value={source} onChange={(e) => setSource(e.target.value as Source)}>
              {SOURCES.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </label>
          <Button onClick={() => { setDay(learningDayKey(now)); setActivity(null); setSource('all'); }}>Clear filters</Button>
        </div>
        <h2>{count} entr{count === 1 ? 'y' : 'ies'} · {total} XP credited{day ? ` on ${dayLabel(day)}` : ''}{activity ? ` for ${actName(activity)}` : ''}{source !== 'all' ? ` · ${SOURCES.find(([k]) => k === source)![1]}` : ''}</h2>
        {(day || activity || source !== 'all') && <p className="m-0 text-text-muted">Filtered subtotal. Lifetime XP: {data.xp}.</p>}
        <p role="status" className="sr-only">{count} entries, {total} XP</p>
        {source === 'athena' && <p className="m-0">No direct Athena XP rule is active. A finished book creates no player XP by itself. <a href="#/athena">Open Athena</a> · <a href="#/ascension?mappings">View attribute mapping in Ascension</a></p>}
        {source === 'academy' && <p className="m-0 text-text-muted">An individual review has no XP rule of its own. Reviews count towards the weekly quest below.</p>}
        {source === 'forge' && <p className="m-0 text-text-muted">A measurement or demonstration earns no XP directly. Recording evidence counts towards the daily quest below.</p>}
        {running && <p className="m-0 text-text-muted">Session in progress. Its XP is provisional and appears here once you finish it. <a href="#/sanctuary">Open Sanctuary</a></p>}
        {quests.length > 0 && (
          <ul className="m-0 p-0 list-none flex flex-col" aria-label="Quest rewards">
            {quests.map((e) => {
              const [key, cycle] = e.sourceId.split(':') as [string, string];
              const weekly = QUESTS.find((q) => q.key === key)?.cycle === 'weekly';
              return (
                <li key={e.id} className="border-t border-border py-[var(--space-sm)] grid gap-x-[var(--space-md)] sm:grid-cols-[1fr_6rem_10rem_10rem] items-baseline">
                  <span>{dayLabel(e.period)} <span className="text-text-muted">· {key === 'topics' ? 'Quest · Academy reviews' : key === 'evidence' ? 'Quest · Forge evidence' : 'Quest'}: {questName(key)}{weekly ? ` (week of ${dayLabel(cycle)})` : ''}</span>{contributing(e) && <span className="block text-text-muted text-[length:var(--size-caption)]">{contributing(e)}</span>}</span>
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
                  <span className="sr-only">Focus time v2</span>
                  <span className="sr-only">{r.award.cap}</span>
                </div>
                <Button variant="link" className="self-start" aria-expanded={open === r.award.key} onClick={() => setOpen(open === r.award.key ? null : r.award.key)}>{open === r.award.key ? 'Hide details' : 'View details'}</Button>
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
        <div className="sr-only">
        {row('Already counted that day', `${a.minutesBefore} min before this entry's first minute (minutes count in time order)`)}
          {row('Rule', 'Focus time v2: first 240 min a day at 1 XP/min, next 240 min at ½ XP/min, then 0')}
          {row('This session', `${a.fullMin} min full rate + ${a.halfMin} min half rate${a.noneMin ? ` + ${a.noneMin} min past the daily limit` : ''}`)}
        </div>
        {row('Credited', `${a.xp} XP`)}
      </dl>
    </section>
  );
}

/** The level curve and its arithmetic (design: How levels work). */
function HowLevels({ xp, level }: { xp: number; level: number }) {
  const start = (L: number) => { let t = 0; for (let k = 1; k < L; k++) t += xpToAdvance(k); return t; };
  const next = start(level + 1);
  return (
    <details>
      <summary className="min-h-[var(--layout-target)] flex items-center cursor-pointer">How levels work</summary>
      <div className="flex flex-col gap-[var(--space-xs)] text-[length:var(--size-caption)]">
        <p className="sr-only">Level 1 starts at 0 XP. Advancing from level L costs 120 × L<sup>1.35</sup> XP, rounded to the nearest whole XP. Thresholds add up.</p>
        <p className="m-0">Level {level} started at {start(level)} XP. Level {level + 1} starts at {next} XP<span className="sr-only">: 120 × {level}<sup>1.35</sup> = {xpToAdvance(level)} XP after level {level}</span>. You need {next - xp} more.</p>
        <ol className="m-0 pl-[var(--space-lg)]" aria-label="Level thresholds">{[1, 2, 3, 4, 5, 6].map((L) => <li key={L} value={L}>Level {L} at {start(L)} XP</li>)}</ol>
        <p className="m-0 text-text-muted">A rest day leaves your XP and level unchanged.</p>
      </div>
    </details>
  );
}

type AwardRow = { day: string; award: SpanAward };
function RecentXp({ rows, ledger: l, actName }: { rows: AwardRow[]; ledger: LedgerEntry[]; actName: (id: string) => string }) {
  const items = [
    ...rows.filter((r) => r.award.xp > 0).map((r) => ({ key: r.award.key, at: r.award.at, day: r.day, xp: r.award.xp, text: `Sanctuary · ${actName(r.award.activityId)}`, href: `#/xp?day=${r.day}&source=sanctuary` })),
    ...l.filter((e) => e.ruleId === QUEST_RULE.id).map((e) => ({ key: e.id, at: learningDayStart(Date.parse(`${e.period}T12:00:00Z`)) + 1, day: e.period, xp: e.units, text: `Quest · ${questName(e.sourceId.split(':')[0]!)}`, href: `#/xp?day=${e.period}&source=${QUEST_SOURCE[e.sourceId.split(':')[0]!] ?? 'quests'}` }))
  ].sort((a, b) => b.day.localeCompare(a.day) || b.at - a.at).slice(0, 5);
  return (
    <Panel icon={<History aria-hidden className="icon text-accent" />} title="Recent XP">
      {items.length === 0 ? <p className="m-0 text-text-muted">No XP recorded yet. A finished Sanctuary session earns XP for its credited focus time.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
          {items.map((i) => <li key={i.key} className="flex flex-wrap justify-between gap-[var(--space-sm)]"><span><span className="clock">+{i.xp} XP</span> {i.text} <span className="text-text-muted">· {dayLabel(i.day)}</span></span><a href={i.href}>View details</a></li>)}
        </ul>
      )}
    </Panel>
  );
}

/**
 * Optional rest-safe practice streak: learning days with at least QUEST_MIN_MS of eligible,
 * settled focus. Days in between never reset it, and it earns nothing.
 */
function Streak({ settled, off, now }: { settled: Interval[]; off: OffPeriod[]; now: number }) {
  const shown = useLive(() => getMeta('odyssey.streak'));
  const [open, setOpen] = useState(false);
  const days = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of eligibleSpans(settled, off, now)) {
      for (let a = p.start; a < p.end; ) { const b = Math.min(p.end, nextLearningDayStart(a)); const k = learningDayKey(a); m.set(k, (m.get(k) ?? 0) + (b - a)); a = b; }
    }
    return [...m].sort((a, b) => b[0].localeCompare(a[0]));
  }, [settled, off, now]);
  if (shown.data === undefined) return null;
  if (shown.data !== '1') return <Panel title="Practice streak · optional"><p className="m-0 text-text-muted">Hidden.<span className="sr-only"> It counts days with at least 10 minutes of focus; rest days never reset it.</span></p><Button onClick={() => void setMeta('odyssey.streak', '1')}>Show practice streak</Button></Panel>;
  const counted = days.filter(([, ms]) => ms >= QUEST_MIN_MS);
  return (
    <Panel title="Practice streak · optional">
      <p className="m-0"><span className="clock">{counted.length}</span> active day{counted.length === 1 ? '' : 's'} · rest days preserved</p>
      <p className="sr-only">A day counts once when it has 10 minutes of credited focus. There are no resets, freezes or streak bonuses, and it earns no XP.</p>
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Hide days' : 'View days'}</Button>
        <Button onClick={() => void setMeta('odyssey.streak', '0')}>Hide streak</Button>
      </div>
      {open && (days.length === 0 ? <p className="m-0 text-text-muted">No focus recorded yet.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]" aria-label="Days with focus">
          {days.map(([d, ms]) => <li key={d}>{dayLabel(d)} · {duration(ms)} · {ms >= QUEST_MIN_MS ? <a href={`#/xp?day=${d}&source=sanctuary`}>Counted</a> : <span className="text-text-muted">Not counted</span>}</li>)}
        </ul>
      ))}
    </Panel>
  );
}
