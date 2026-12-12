import { nightSky } from '../ui/NightSky';
// Mission Control (design/screens/mission-control.md): goals with measured milestones, this
// week's intentions and today's top three. Entered from Cockpit; a goal has a stable address
// (#/mission?goal=<id>). A milestone is met only by its source: manual text, planned time and
// ticking a plan item never count. A goal's own outcome reads "Result pending" until a result
// record exists (none does yet).
import { CalendarDays, Flag, ListOrdered, Target } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SUBJECT_TABS, TOP, academyResult, allSkills, allocate, alreadyListed, carryOver, coverage, criterionProgress, criterionResult, focusSpans, goalSummary,
  learningDayKey, learningDayStart, londonDate, londonInstant, measureResult, moved, newId, nextLearningDayStart, parseTab, practiceSuggestions, reviseNext,
  timeResult, todays, unavailable, weekStart, type Comparator, type Goal, type Milestone, type MilestoneResult, type MilestoneSource, type Priority, type PriorityOrigin
} from '@euly/shared';
import {
  addIntention, addPriority, listBlocks, deleteGoal, deleteIntention, deleteMilestone, focusFacts, listActivities, listGoals, listIntentions, listMeasurements, listMilestones,
  listPriorities, listSnapshots, listStudios, removePriority, reposition, transferPriority, saveGoal, saveMilestone, setPriorityStatus, studioEvidence, type Activity, type Intention, type Studio
} from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { time } from '../ui/format';
import { useTracker } from './Academy';
import { weekCommitments } from './CalendarPanel';
import { studioHref } from './Studio';

const goalParam = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('goal');
const goalHref = (id: string) => `#/mission?goal=${encodeURIComponent(id)}`;
const dayStartOf = (key: string) => { const [y, m, d] = key.split('-').map(Number) as [number, number, number]; return londonInstant(y, m, d, 4); };
const dayLabel = (key: string, opts: Intl.DateTimeFormatOptions = { weekday: 'long', day: 'numeric', month: 'short' }) => new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });
const addDays = (key: string, n: number) => new Date(Date.parse(`${key}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// ---------- milestone results ----------

/** Read every milestone's source once and turn it into a result. Pure display: nothing is written. */
async function evaluate(list: Milestone[], now: number): Promise<Map<string, MilestoneResult>> {
  const out = new Map<string, MilestoneResult>();
  if (!list.length) return out;
  const today = londonDate(now);
  const [snaps, studios, activities] = await Promise.all([listSnapshots(), listStudios(), listActivities(true)]);
  const facts = list.some((m) => m.source.kind === 'time') ? await focusFacts(now) : null;
  const evidence = new Map<string, Awaited<ReturnType<typeof studioEvidence>>>();
  const ev = async (st: Studio) => { if (!evidence.has(st.id)) evidence.set(st.id, await studioEvidence(st)); return evidence.get(st.id)!; };
  for (const m of list) out.set(m.id, await one(m.source));
  return out;

  async function one(s: MilestoneSource): Promise<MilestoneResult> {
    switch (s.kind) {
      case 'academy': {
        const tab = SUBJECT_TABS.find((t) => t.key === s.subject);
        const snap = snaps.find((x) => x.subject === s.subject);
        if (!tab) return unavailable('Subject no longer in Academy');
        if (!snap) return unavailable(`No ${tab.title} tracker copy yet. Refresh Academy`);
        const p = parseTab(s.subject, snap.rows);
        if (!p.headerOk) return unavailable(`${tab.title} tracker headers changed. Check Academy`);
        return academyResult(coverage(p.topics, tab.expected, today), s.target, londonDate(snap.fetchedAt));
      }
      case 'time': {
        const a = activities.find((x) => x.id === s.activityId);
        if (!a) return unavailable('Activity deleted');
        const from = dayStartOf(s.from), to = nextLearningDayStart(dayStartOf(s.to));
        const sum = (ivs: Parameters<typeof focusSpans>[0]) => allocate(focusSpans(ivs, from, to, now)).filter((p) => p.activityId === a.id).reduce((t, p) => t + (p.end - p.start), 0) / 60_000;
        const settled = sum(facts!.settled), all = sum(facts!.all);
        return timeResult(settled, Math.max(0, all - settled), s.targetMin);
      }
      case 'criterion': {
        const st = studios.find((x) => x.id === s.studioId);
        if (!st) return unavailable('Studio deleted');
        const sk = allSkills(st.def).find((x) => x.key === s.skill);
        const c = sk?.criteria.find((x) => x.key === s.criterion);
        if (!sk || !c) return unavailable(`No longer in ${st.name}'s current definition`);
        // The criterion keeps the meaning Dan linked: a changed one waits for him to relink it.
        if (s.was && JSON.stringify(s.was) !== JSON.stringify(c)) return unavailable(`This criterion changed in ${st.name}'s version ${st.defVersion}. Edit the milestone to link the new version`);
        const p = criterionProgress(c, sk.key, (await ev(st)).current);
        return criterionResult(p.have, p.need);
      }
      case 'measure': {
        const st = studios.find((x) => x.id === s.studioId);
        if (!st) return unavailable('Studio deleted');
        const ctx = s.context.trim().toLowerCase();
        // Only the unit Dan linked counts: a key reused for another unit is a different series.
        const unit = s.unit ?? st.def.measures.find((x) => x.key === s.measureKey)?.unit ?? '';
        const obs = (await listMeasurements(st.id)).filter((o) => o.measureKey === s.measureKey && o.context.trim().toLowerCase() === ctx && (o.unit ?? unit) === unit);
        return measureResult(obs, s.op, s.target, unit);
      }
    }
  }
}

/** Shown while a result is still being read: neither met nor partial. */
const PENDING: MilestoneResult = { met: false, text: 'Checking…', value: null, target: null, provisional: null, unavailable: null };

function useResults(list: Milestone[] | undefined, now: number) {
  const minute = Math.floor(now / 60_000);
  return useLive(() => evaluate(list ?? [], now), [list, minute]);
}

function ResultLine({ r }: { r: MilestoneResult | undefined }) {
  if (!r) return <span className="text-text-muted">Checking…</span>;
  return (
    <span className="flex flex-col">
      <span>{r.met ? 'Met · ' : ''}{r.text}</span>
      {r.provisional && <span className="text-text-muted text-[length:var(--size-caption)]">{r.provisional}</span>}
      {r.unavailable && <span className="text-text-muted text-[length:var(--size-caption)]">Source unavailable</span>}
    </span>
  );
}

// ---------- screen ----------

export function MissionControl() {
  const now = useNow(30_000);
  const [goalId, setGoalId] = useState(goalParam);
  useEffect(() => { const on = () => setGoalId(goalParam()); addEventListener('hashchange', on); return () => removeEventListener('hashchange', on); }, []);
  const goals = useLive(listGoals);
  const milestones = useLive(listMilestones);
  const results = useResults(milestones.data, now);
  const goal = goalId ? goals.data?.find((g) => g.id === goalId) : null;
  if (goalId && goals.data && !goal) return <Panel title="Goal not found"><p className="m-0">This goal was deleted.</p><a href="#/mission">Back to Mission Control</a></Panel>;
  if (goal) return <GoalView goal={goal} milestones={(milestones.data ?? []).filter((m) => m.goalId === goal.id)} results={results.data} now={now} />;
  return (
    <div className="euly-view euly-night hud mission-view flex flex-col gap-[var(--space-xl)]">
      <p className="m-0 flex flex-wrap gap-[var(--space-md)] [&_a]:min-h-[var(--layout-target)] [&_a]:inline-flex [&_a]:items-center"><a href="#/bushido">Bushido · principles, commitments and reflections</a><a href="#/chronos">Chronos</a></p>
      <div className="flex flex-col gap-[var(--space-xl)] [overflow-wrap:anywhere]">
        <div className="grid gap-[var(--space-xl)] xl:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)]">
          <Goals goals={goals.data} milestones={milestones.data ?? []} results={results.data} />
          <TopThree now={now} goals={goals.data ?? []} milestones={milestones.data ?? []} results={results.data} />
        </div>
        <Week now={now} goals={goals.data ?? []} milestones={milestones.data ?? []} />
      </div>
    </div>
  );
}

// ---------- goals ----------

function Goals({ goals, milestones, results }: { goals: Goal[] | undefined; milestones: Milestone[]; results: Map<string, MilestoneResult> | undefined }) {
  const [adding, setAdding] = useState(false);
  return (
    <Panel icon={<Target aria-hidden className="icon text-accent" />} className="scene goal-card" title="Goals" actions={!adding && <Button onClick={() => setAdding(true)}>Add goal</Button>}>
      {nightSky}
      {adding && <GoalForm onDone={(id) => { setAdding(false); if (id) location.hash = goalHref(id); }} />}
      {!goals ? <p className="m-0 text-text-muted">Loading…</p> : goals.length === 0 ? !adding && <p className="m-0">What would you like to work towards? Add goal to start.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
          {goals.map((g) => {
            const mine = milestones.filter((m) => m.goalId === g.id);
            const sum = goalSummary(mine.map((m) => ({ title: m.title, result: results?.get(m.id) ?? PENDING })));
            return (
              <li key={g.id} className="euly-tile flex flex-col gap-[var(--space-xs)] rounded-control bg-surface-raised p-[var(--space-md)]">
                <a href={goalHref(g.id)} className="font-[number:var(--weight-medium)]">{g.title}</a>
                <span>{results || !mine.length ? sum.text : 'Checking…'}{sum.names.length ? `: ${sum.names.join(', ')}` : ''}{sum.partial && results ? ' · partial' : ''}</span>
                {g.outcome && <span className="text-text-muted text-[length:var(--size-caption)]">{g.outcome} · Result pending</span>}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}

function GoalForm({ goal, onDone }: { goal?: Goal; onDone: (id: string | null) => void }) {
  const [title, setTitle] = useState(goal?.title ?? '');
  const [horizon, setHorizon] = useState(goal?.horizon ?? '');
  const [outcome, setOutcome] = useState(goal?.outcome ?? '');
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (e) => {
      e.preventDefault();
      if (!title.trim()) { setErr('Give the goal a title.'); return; }
      const id = goal?.id ?? newId();
      await saveGoal({ id, title, horizon, outcome }, !goal);
      onDone(id);
    }}>
      <Field label="Goal" error={err}><input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A* in Further Maths" autoFocus /></Field>
      <Field label="Horizon (optional)"><input className={inputClass} value={horizon} onChange={(e) => setHorizon(e.target.value)} placeholder="June 2027" /></Field>
      <Field label="Intended outcome (optional)"><input className={inputClass} value={outcome} onChange={(e) => setOutcome(e.target.value)} placeholder="A* grade" /></Field>
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">The outcome stays “Result pending” until a result is recorded. Milestones measure the preparation.</p>
      <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">{goal ? 'Save goal' : 'Add goal'}</Button><Button onClick={() => onDone(null)}>Cancel</Button></div>
    </form>
  );
}

function GoalView({ goal, milestones, results, now }: { goal: Goal; milestones: Milestone[]; results: Map<string, MilestoneResult> | undefined; now: number }) {
  const [editing, setEditing] = useState(false);
  const [adding, setAdding] = useState(false);
  const [changing, setChanging] = useState<Milestone | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ordered = [...milestones].sort((a, b) => a.position - b.position);
  const sum = goalSummary(ordered.map((m) => ({ title: m.title, result: results?.get(m.id) ?? PENDING })));
  const move = async (m: Milestone, by: -1 | 1) => {
    const order = ordered.map((x) => x.id);
    const i = order.indexOf(m.id), j = i + by;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j]!, order[i]!];
    await reposition('mc_milestone', order.map((id, k) => ({ id, position: k + 1 })));
    const keep = by < 0 ? (j > 0 ? `ms-${m.id}` : `ms-${m.id}-down`) : (j < order.length - 1 ? `ms-${m.id}-down` : `ms-${m.id}`);
    requestAnimationFrame(() => document.getElementById(keep)?.focus());
  };
  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      <a href="#/mission">← Mission Control</a>
      <Panel title={goal.title} description={[goal.horizon, goal.outcome && `${goal.outcome} · Result pending`].filter(Boolean).join(' · ') || undefined}
        actions={!editing && <span className="flex gap-[var(--space-sm)]"><Button onClick={() => setEditing(true)}>Edit goal</Button><Button onClick={() => setConfirmDelete(true)}>Delete goal</Button></span>}>
        {editing && <GoalForm goal={goal} onDone={() => setEditing(false)} />}
        {confirmDelete && (
          <div role="alertdialog" aria-label={`Delete ${goal.title}`} className="rounded-control border border-border p-[var(--space-sm)] flex flex-col gap-[var(--space-sm)]">
            <p className="m-0">Delete “{goal.title}” and its milestones? Your sessions, evidence and plans stay; plan items keep their text.</p>
            <span className="flex gap-[var(--space-sm)]"><Button variant="primary" onClick={async () => { await deleteGoal(goal.id); location.hash = '#/mission'; }}>Delete goal</Button><Button onClick={() => setConfirmDelete(false)}>Cancel</Button></span>
          </div>
        )}
        <p className="m-0" role="status">{sum.text}{sum.names.length ? `: ${sum.names.join(', ')}` : ''}{sum.partial && results ? '. Some sources are provisional or unavailable.' : ''}</p>
      </Panel>
      <Panel icon={<Flag aria-hidden className="icon text-accent" />} title="Milestones" description="Each one answers “What would count?” and “Where can I see it?”" actions={!adding && !changing && <Button onClick={() => setAdding(true)}>Add milestone</Button>}>
        {(adding || changing) && <MilestoneForm goalId={goal.id} milestone={changing ?? undefined} before={changing ? results?.get(changing.id) : undefined} now={now} onDone={() => { setAdding(false); setChanging(null); }} />}
        {ordered.length === 0 ? !adding && <p className="m-0">Choose a measure: add a milestone from Academy, Sanctuary or Forge.</p> : (
          <ol className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
            {ordered.map((m, i) => (
              <li key={m.id} className="flex flex-wrap items-start gap-[var(--space-sm)] border-t border-border pt-[var(--space-sm)]">
                <span className="flex-1 min-w-[14rem] flex flex-col gap-[var(--space-xs)]">
                  <strong>{m.title}</strong>
                  <ResultLine r={results?.get(m.id)} />
                  <a href={sourceHref(m.source)} className="text-[length:var(--size-caption)]">{sourceLink(m.source)}</a>
                </span>
                <span className="flex flex-wrap gap-[var(--space-xs)]">
                  <Button id={`ms-${m.id}`} disabled={i === 0} aria-label={`Move ${m.title} up`} onClick={() => move(m, -1)}>Move up</Button>
                  <Button id={`ms-${m.id}-down`} disabled={i === ordered.length - 1} aria-label={`Move ${m.title} down`} onClick={() => move(m, 1)}>Move down</Button>
                  <Button aria-label={`Change ${m.title}`} onClick={() => { setAdding(false); setChanging(m); }}>Change</Button>
                  <Button aria-label={`Remove ${m.title}`} onClick={() => deleteMilestone(m.id)}>Remove</Button>
                </span>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </div>
  );
}

const sourceHref = (s: MilestoneSource) => (s.kind === 'academy' ? '#/academy' : s.kind === 'time' ? '#/sanctuary' : studioHref(s.studioId));
const sourceLink = (s: MilestoneSource) => (s.kind === 'academy' ? 'Open in Academy' : s.kind === 'time' ? 'Open Sanctuary history' : 'Open in Forge');

type Draft = { title: string; kind: MilestoneSource['kind']; subject: string; target: string; activityId: string; from: string; to: string; hours: string; studioId: string; crit: string; measureKey: string; context: string; op: Comparator };

function draftOf(m: Milestone | undefined, today: string): Draft {
  const d: Draft = { title: m?.title ?? '', kind: m?.source.kind ?? 'academy', subject: SUBJECT_TABS[1]!.key, target: '', activityId: '', from: today, to: addDays(today, 27), hours: '8', studioId: '', crit: '', measureKey: '', context: '', op: 'atLeast' };
  const s = m?.source;
  if (s?.kind === 'academy') Object.assign(d, { subject: s.subject, target: String(s.target) });
  if (s?.kind === 'time') Object.assign(d, { activityId: s.activityId, from: s.from, to: s.to, hours: String(s.targetMin / 60) });
  if (s?.kind === 'criterion') Object.assign(d, { studioId: s.studioId, crit: `${s.skill}\u0000${s.criterion}` });
  if (s?.kind === 'measure') Object.assign(d, { studioId: s.studioId, measureKey: s.measureKey, context: s.context, op: s.op, target: String(s.target) });
  return d;
}

function sourceOf(d: Draft, studios: Studio[]): MilestoneSource | string {
  const n = Number(d.target);
  const studio = studios.find((x) => x.id === d.studioId);
  switch (d.kind) {
    case 'academy': {
      const tab = SUBJECT_TABS.find((t) => t.key === d.subject)!;
      if (!Number.isInteger(n) || n <= 0) return 'Give the number of topics to review.';
      return n > tab.expected ? `${tab.title} has ${tab.expected} topics; choose ${tab.expected} or fewer.` : { kind: 'academy', subject: d.subject, target: n };
    }
    case 'time': {
      const h = Number(d.hours);
      if (!d.activityId) return 'Choose an activity.';
      if (!d.from || !d.to || d.to < d.from) return 'Choose a period whose end is on or after its start.';
      return h > 0 ? { kind: 'time', activityId: d.activityId, from: d.from, to: d.to, targetMin: Math.round(h * 60) } : 'Give the hours to record.';
    }
    case 'criterion': {
      const [skill, criterion] = d.crit.split('\u0000');
      const was = studio ? allSkills(studio.def).find((k) => k.key === skill)?.criteria.find((c) => c.key === criterion) : undefined;
      return d.studioId && skill && criterion && was ? { kind: 'criterion', studioId: d.studioId, skill, criterion, was } : 'Choose a studio and a criterion.';
    }
    case 'measure': return d.studioId && d.measureKey && Number.isFinite(n) && d.target.trim() !== '' ? { kind: 'measure', studioId: d.studioId, measureKey: d.measureKey, context: d.context.trim(), op: d.op, target: n, unit: studio?.def.measures.find((m) => m.key === d.measureKey)?.unit ?? '' } : 'Choose a studio, a measure and a target.';
  }
}

function MilestoneForm({ goalId, milestone, before, now, onDone }: { goalId: string; milestone?: Milestone; before?: MilestoneResult; now: number; onDone: () => void }) {
  const today = londonDate(now);
  const [d, setD] = useState<Draft>(() => draftOf(milestone, today));
  const set = (p: Partial<Draft>) => setD((x) => ({ ...x, ...p }));
  const activities = useLive(() => listActivities());
  const studios = useLive(listStudios);
  const src = sourceOf(d, studios.data ?? []);
  const preview = useLive(async () => (typeof src === 'string' ? null : (await evaluate([{ id: 'preview', goalId, position: 0, title: '', source: src }], now)).get('preview')!), [JSON.stringify(src)]);
  const studio = studios.data?.find((s) => s.id === d.studioId);
  const tab = SUBJECT_TABS.find((t) => t.key === d.subject)!;
  useEffect(() => { if (d.kind === 'academy' && !d.target) set({ target: String(tab.expected) }); }, [d.kind, d.subject]);
  const [err, setErr] = useState<string | null>(null);
  const kinds: Array<[MilestoneSource['kind'], string]> = [['academy', 'Academy topics reviewed'], ['time', 'Sanctuary time recorded'], ['criterion', 'Forge criterion demonstrated'], ['measure', 'Forge measurement reached']];
  return (
    <form className="flex flex-col gap-[var(--space-sm)] rounded-control border border-accent p-[var(--space-md)]" onSubmit={async (e) => {
      e.preventDefault();
      if (typeof src === 'string') { setErr(src); return; }
      if (!d.title.trim()) { setErr('Give the milestone a name.'); return; }
      await saveMilestone({ id: milestone?.id ?? newId(), goalId, title: d.title, source: src }, !milestone);
      onDone();
    }}>
      <Field label="Milestone"><input className={inputClass} value={d.title} onChange={(e) => set({ title: e.target.value })} placeholder="Review every Further Maths topic once" autoFocus /></Field>
      <fieldset className="m-0 p-0 border-0 flex flex-col">
        <legend className="mb-[var(--space-xs)]">What would count</legend>
        {kinds.map(([k, label]) => <label key={k} className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="radio" name="ms-kind" checked={d.kind === k} onChange={() => set({ kind: k, target: '' })} />{label}</label>)}
      </fieldset>
      {d.kind === 'academy' && (
        <div className="grid gap-[var(--space-sm)] sm:grid-cols-2">
          <Field label="Subject"><select className={inputClass} value={d.subject} onChange={(e) => set({ subject: e.target.value, target: '' })}>{SUBJECT_TABS.map((t) => <option key={t.key} value={t.key}>{t.title}</option>)}</select></Field>
          <Field label={`Distinct topics reviewed (of ${tab.expected})`}><input className={inputClass} inputMode="numeric" value={d.target} onChange={(e) => set({ target: e.target.value })} /></Field>
        </div>
      )}
      {d.kind === 'time' && (
        <div className="grid gap-[var(--space-sm)] sm:grid-cols-2">
          <Field label="Activity"><select className={inputClass} value={d.activityId} onChange={(e) => set({ activityId: e.target.value })}><option value="">Choose…</option>{(activities.data ?? []).map((a: Activity) => <option key={a.id} value={a.id}>{a.name}</option>)}</select></Field>
          <Field label="Hours of settled focus"><input className={inputClass} inputMode="decimal" value={d.hours} onChange={(e) => set({ hours: e.target.value })} /></Field>
          <Field label="From (learning day)"><input type="date" className={inputClass} value={d.from} onChange={(e) => set({ from: e.target.value })} /></Field>
          <Field label="To (learning day)"><input type="date" className={inputClass} value={d.to} onChange={(e) => set({ to: e.target.value })} /></Field>
        </div>
      )}
      {(d.kind === 'criterion' || d.kind === 'measure') && (
        <Field label="Studio"><select className={inputClass} value={d.studioId} onChange={(e) => set({ studioId: e.target.value, crit: '', measureKey: '' })}><option value="">Choose…</option>{(studios.data ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select></Field>
      )}
      {d.kind === 'criterion' && studio && (
        <Field label="Criterion"><select className={inputClass} value={d.crit} onChange={(e) => set({ crit: e.target.value })}><option value="">Choose…</option>{allSkills(studio.def).flatMap((s) => s.criteria.map((c) => <option key={`${s.key}:${c.key}`} value={`${s.key}\u0000${c.key}`}>{s.name}: {c.text.length > 70 ? `${c.text.slice(0, 70)}…` : c.text}</option>))}</select></Field>
      )}
      {d.kind === 'measure' && studio && (
        <div className="grid gap-[var(--space-sm)] sm:grid-cols-2">
          <Field label="Measure"><select className={inputClass} value={d.measureKey} onChange={(e) => set({ measureKey: e.target.value })}><option value="">Choose…</option>{studio.def.measures.filter((m) => !m.retired).map((m) => <option key={m.key} value={m.key}>{m.name} ({m.unit})</option>)}</select></Field>
          <Field label={`Context (${studio.def.measures.find((m) => m.key === d.measureKey)?.context ?? 'as recorded'})`}><input className={inputClass} value={d.context} onChange={(e) => set({ context: e.target.value })} placeholder="Lichess rapid" /></Field>
          <Field label="Reached when"><select className={inputClass} value={d.op} onChange={(e) => set({ op: e.target.value as Comparator })}><option value="atLeast">at least</option><option value="atMost">at most</option></select></Field>
          <Field label="Target"><input className={inputClass} inputMode="decimal" value={d.target} onChange={(e) => set({ target: e.target.value })} /></Field>
        </div>
      )}
      <div role="status" className="flex flex-col gap-[var(--space-xs)]">
        {typeof src === 'string' ? <span className="text-text-muted">{src}</span> : (
          <>
            {milestone && before && <span>Before: {before.text}</span>}
            <span>{milestone ? 'After: ' : 'Now: '}{preview.data ? preview.data.text : 'Checking…'}</span>
            {preview.data?.provisional && <span className="text-text-muted text-[length:var(--size-caption)]">{preview.data.provisional}</span>}
          </>
        )}
      </div>
      {err && <Alert>{err}</Alert>}
      <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">{milestone ? 'Save change' : 'Add milestone'}</Button><Button onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

// ---------- this week ----------

function Week({ now, goals, milestones }: { now: number; goals: Goal[]; milestones: Milestone[] }) {
  const week = learningDayKey(weekStart(now));
  const today = learningDayKey(now);
  const intentions = useLive(() => listIntentions(week), [week]);
  const events = useLive(() => weekCommitments(week), [week, today]);
  const civilToday = londonDate(now);
  // A Chronos block that names an intention schedules it (the shared plan id).
  const planned = useLive(async () => { const from = learningDayStart(weekStart(now)); return listBlocks(from, from + 8 * 86_400_000); }, [week]);
  const scheduled = (id: string) => (planned.data ?? []).filter((b) => b.intentionId === id).sort((a, b) => a.startAt - b.startAt)[0];
  const [title, setTitle] = useState('');
  const [ms, setMs] = useState('');
  const label = (id: string | null) => { const m = milestones.find((x) => x.id === id); return m ? `${goals.find((g) => g.id === m.goalId)?.title ?? ''} · ${m.title}` : null; };
  const days = Array.from({ length: 7 }, (_, i) => addDays(week, i));
  return (
    <Panel icon={<CalendarDays aria-hidden className="icon text-accent" />} className="weekly-agenda" title="This week" description={`${dayLabel(week, { day: 'numeric', month: 'short' })} to ${dayLabel(days[6]!, { day: 'numeric', month: 'short' })} · Monday to Sunday`}>
      <div className="grid gap-[var(--space-lg)] xl:grid-cols-2">
        <div className="min-w-0 flex flex-col gap-[var(--space-md)]">
          <h3 className="m-0">Calendar commitments</h3>
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]" aria-label="Calendar commitments this week">
            {days.map((k) => (
              <li key={k} className="grid grid-cols-[5rem_minmax(0,1fr)] gap-[var(--space-sm)] rounded-control bg-surface-raised p-[var(--space-sm)]">
                <span className="text-accent tabular-nums">{dayLabel(k, { weekday: 'short', day: 'numeric' })}</span>
                {k < civilToday ? <span className="text-text-muted">Past</span>
                  : events.data === undefined ? <span className="text-text-muted">Checking…</span>
                  : events.data === null ? <span className="text-text-muted">Availability unknown · choose calendars in Cockpit</span>
                  : !events.data.known.has(k) ? <span className="text-text-muted">Availability unknown · refresh the week in Chronos</span>
                  : !events.data.byDay.get(k)?.length ? <span>Nothing on your calendar</span>
                  : <span>{events.data.byDay.get(k)!.map((e) => `${e.allDay ? 'All day' : time(e.start)} ${e.title}`).join(' · ')}</span>}
              </li>
            ))}
          </ul>
          <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Read-only. Euly reads today's agenda only, so other days show as unknown.</p>
        </div>
        <div className="min-w-0 flex flex-col gap-[var(--space-md)]">
          <h3 className="m-0">Intentions</h3>
          {intentions.data?.length ? (
            <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
              {intentions.data.map((x: Intention) => (
                <li key={x.id} className="flex flex-wrap items-center gap-[var(--space-sm)]">
                  <span className="flex-1">{x.title}{label(x.milestoneId) && <span className="text-text-muted text-[length:var(--size-caption)]"> · {label(x.milestoneId)}</span>}</span>
                  {scheduled(x.id) ? <a className="text-[length:var(--size-caption)]" href="#/chronos">Scheduled · {new Date(scheduled(x.id)!.startAt).toLocaleString('en-GB', { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/London' })}</a> : <span className="text-text-muted text-[length:var(--size-caption)]">Unscheduled</span>}
                  <Button aria-label={`Remove ${x.title}`} onClick={() => deleteIntention(x.id)}>Remove</Button>
                </li>
              ))}
            </ul>
          ) : <p className="m-0 text-text-muted">No intentions this week. A sparse week is fine.</p>}
          <form className="flex flex-wrap items-end gap-[var(--space-sm)]" onSubmit={async (e) => { e.preventDefault(); if (!title.trim()) return; await addIntention(newId(), week, title, ms || null); setTitle(''); setMs(''); }}>
            <Field label="Intended action"><input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Two sessions on complex numbers" /></Field>
            <Field label="For milestone (optional)"><select className={inputClass} value={ms} onChange={(e) => setMs(e.target.value)}><option value="">None</option>{milestones.map((m) => <option key={m.id} value={m.id}>{label(m.id)}</option>)}</select></Field>
            <Button type="submit">Add intention</Button>
          </form>
          <p className="m-0"><a href="#/chronos">Plan the week in Chronos</a></p>
          <p className="m-0 text-text-muted text-[length:var(--size-caption)]">An intention is scheduled once a Chronos block names it. Google Calendar changes only after you confirm a preview in Chronos.</p>
        </div>
      </div>
    </Panel>
  );
}

// ---------- today's top three ----------

type Candidate = { title: string; origin: PriorityOrigin };

async function forgeCandidates(): Promise<Candidate[]> {
  const out: Candidate[] = [];
  for (const st of await listStudios()) for (const sk of practiceSuggestions(st.def, (await studioEvidence(st)).current).slice(0, 2)) {
    out.push({ title: `Practise ${sk.name}`, origin: { kind: 'forge', ref: `${st.id}:${sk.key}`, why: `${st.name} · ready to demonstrate`, href: studioHref(st.id) } });
  }
  return out;
}

function TopThree({ now, goals, milestones, results }: { now: number; goals: Goal[]; milestones: Milestone[]; results: Map<string, MilestoneResult> | undefined }) {
  const today = learningDayKey(now);
  const all = useLive(() => listPriorities(addDays(today, -14)), [today]);
  const list = todays(all.data ?? [], today);
  const earlier = carryOver(all.data ?? [], today);
  const [choosing, setChoosing] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const announce = (t: string) => setMsg(t);
  const move = async (p: Priority, by: -1 | 1) => {
    await reposition('mc_priority', moved(list, p.id, by));
    announce(`${p.title} moved ${by < 0 ? 'up' : 'down'}.`);
    // Keep focus on the moved item: the same control if it is still enabled, else the other one.
    const at = list.findIndex((x) => x.id === p.id) + by, last = list.length - 1;
    const keep = by < 0 ? (at > 0 ? `pr-${p.id}` : `pr-${p.id}-down`) : (at < last ? `pr-${p.id}-down` : `pr-${p.id}`);
    requestAnimationFrame(() => document.getElementById(keep)?.focus());
  };
  return (
    <Panel icon={<ListOrdered aria-hidden className="icon text-accent" />} title={`Daily top three · ${dayLabel(today, { weekday: 'long' })}`} actions={!choosing && <Button onClick={() => setChoosing(true)}>Choose priorities</Button>}>
      {msg && <p role="status" className="m-0 text-text-muted">{msg}</p>}
      {list.length === 0 && !choosing && <p className="m-0 text-text-muted">No priorities today. Rest is a valid plan.</p>}
      {list.length > 0 && (
        <ol className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]" aria-label="Today's priorities">
          {list.map((p, i) => (
            <li key={p.id} className="flex flex-wrap items-center gap-[var(--space-sm)] border-t border-border pt-[var(--space-sm)]">
              <span className="clock rounded-control bg-surface-raised text-accent p-[var(--space-sm)]">{i + 1}</span>
              <span className="flex-1 min-w-[12rem] flex flex-col">
                <span style={p.status === 'done' ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : undefined}>{p.title}</span>
                <span className="text-text-muted text-[length:var(--size-caption)]">{p.status === 'done' ? 'Planning action done · ' : ''}{p.origin.why}</span>
              </span>
              {p.origin.href && <a href={p.origin.href}>{p.origin.kind === 'academy' ? 'Open in Academy' : p.origin.kind === 'forge' ? 'Open in Forge' : p.origin.kind === 'milestone' ? 'Open goal' : 'Open'}</a>}
              <span className="flex flex-wrap gap-[var(--space-xs)]">
                <Button id={`pr-${p.id}`} disabled={i === 0} aria-label={`Move ${p.title} up`} onClick={() => move(p, -1)}>Move up</Button>
                <Button id={`pr-${p.id}-down`} disabled={i === list.length - 1} aria-label={`Move ${p.title} down`} onClick={() => move(p, 1)}>Move down</Button>
                <Button aria-label={p.status === 'done' ? `Mark ${p.title} not done` : `Mark ${p.title} done`} onClick={() => setPriorityStatus(p, p.status === 'done' ? 'open' : 'done')}>{p.status === 'done' ? 'Not done' : 'Done'}</Button>
                <Defer p={p} today={today} onDone={announce} />
                <Button aria-label={`Remove ${p.title}`} onClick={async () => { await removePriority(p.id); announce(`${p.title} removed.`); }}>Remove</Button>
              </span>
            </li>
          ))}
        </ol>
      )}
      {choosing && <Chooser now={now} today={today} list={list} goals={goals} milestones={milestones} results={results} onDone={(t) => { setChoosing(false); if (t) announce(t); }} />}
      {earlier.length > 0 && (
        <div className="flex flex-col gap-[var(--space-xs)]">
          <h3 className="m-0">Still open from earlier days</h3>
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
            {earlier.map((p) => (
              <li key={p.id} className="flex flex-wrap items-center gap-[var(--space-sm)]">
                <span className="flex-1">{p.title} <span className="text-text-muted text-[length:var(--size-caption)]">· {dayLabel(p.day, { weekday: 'short', day: 'numeric', month: 'short' })}</span></span>
                <Button disabled={list.length >= TOP} aria-label={`Add ${p.title} to today`} onClick={async () => {
                  if (await transferPriority(p, today)) announce(`${p.title} added to today.`);
                  else announce('Not added: today already has three, or it was already moved in another window.');
                }}>Add to today</Button>
                <Button aria-label={`Let ${p.title} go`} onClick={() => setPriorityStatus(p, 'deferred', null)}>Let it go</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Panel>
  );
}

function Defer({ p, today, onDone }: { p: Priority; today: string; onDone: (t: string) => void }) {
  const [open, setOpen] = useState(false);
  const [to, setTo] = useState(addDays(today, 1));
  if (!open) return <Button aria-label={`Defer ${p.title}`} onClick={() => setOpen(true)}>Defer</Button>;
  return (
    <span className="flex flex-wrap items-end gap-[var(--space-xs)]">
      <Field label={`Defer ${p.title} to`}><input type="date" className={inputClass} min={addDays(today, 1)} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
      <Button variant="primary" onClick={async () => {
        if (!to || to <= today) return;
        if (!(await transferPriority(p, to))) { onDone(`Not deferred: ${dayLabel(to)} already has three priorities, or it was already moved in another window.`); return; }
        setOpen(false);
        onDone(`${p.title} deferred to ${dayLabel(to)}.`);
      }}>Defer</Button>
      <Button onClick={() => setOpen(false)}>Cancel</Button>
    </span>
  );
}

function Chooser({ now, today, list, goals, milestones, results, onDone }: { now: number; today: string; list: Priority[]; goals: Goal[]; milestones: Milestone[]; results: Map<string, MilestoneResult> | undefined; onDone: (announce: string | null) => void }) {
  const { parsed, taught } = useTracker();
  const forge = useLive(forgeCandidates);
  const intentions = useLive(() => listIntentions(learningDayKey(weekStart(now))), [today]);
  const [own, setOwn] = useState('');
  const [pending, setPending] = useState<Candidate | null>(null);
  const [replace, setReplace] = useState('');
  const first = useRef<HTMLHeadingElement>(null);
  useEffect(() => first.current?.focus(), []);
  const candidates = useMemo(() => {
    const goalOf = (m: Milestone) => goals.find((g) => g.id === m.goalId)?.title ?? '';
    const out: Array<{ group: string; items: Candidate[] }> = [
      { group: 'Milestones not yet met', items: milestones.filter((m) => results && !results.get(m.id)?.met).map((m) => ({ title: m.title, origin: { kind: 'milestone' as const, ref: m.id, why: `${goalOf(m)} · ${results?.get(m.id)?.text ?? ''}`, href: goalHref(m.goalId) } })) },
      { group: "This week's intentions", items: (intentions.data ?? []).map((x) => ({ title: x.title, origin: { kind: 'intention' as const, ref: x.id, why: 'Planned this week', href: '#/mission' } })) },
      { group: 'Academy suggestions', items: reviseNext(parsed.filter((p) => p.headerOk).flatMap((p) => p.topics), londonDate(now), 3, undefined, taught, today).map((r) => ({ title: `Review ${r.topic.name}`, origin: { kind: 'academy' as const, ref: r.topic.id, why: `${SUBJECT_TABS.find((t) => t.key === r.topic.subject)?.title ?? ''} · ${r.score === null ? 'never reviewed, taught in class' : `revise-next score ${r.score}`}`, href: '#/academy' } })) },
      { group: 'Forge suggestions', items: forge.data ?? [] }
    ];
    return out.filter((g) => g.items.length);
  }, [goals, milestones, results, intentions.data, parsed, taught, forge.data, now, today]);
  const full = list.length >= TOP;
  async function take(c: Candidate, swap: string | null) {
    if (full && !swap) { setPending(c); setReplace(''); return; }
    const ok = await addPriority(newId(), today, c.title, c.origin, swap);
    if (!ok) { onDone('Today already has three priorities. Choose which one to replace.'); return; }
    setPending(null);
    onDone(`${c.title} added to today${swap ? `, replacing ${list.find((p) => p.id === swap)?.title ?? 'one'}` : ''}.`);
  }
  return (
    <section aria-labelledby="choose-h" className="flex flex-col gap-[var(--space-sm)] rounded-control border border-accent p-[var(--space-md)]">
      <h3 id="choose-h" ref={first} tabIndex={-1} className="m-0">Choose up to three for {dayLabel(today, { weekday: 'long' })}</h3>
      {pending ? (
        <fieldset className="m-0 p-0 border-0 flex flex-col gap-[var(--space-xs)]">
          <legend>Today has three. Which one should “{pending.title}” replace?</legend>
          {list.map((p) => <label key={p.id} className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="radio" name="replace" checked={replace === p.id} onChange={() => setReplace(p.id)} />{p.title}</label>)}
          <span className="flex gap-[var(--space-sm)]"><Button variant="primary" disabled={!replace} onClick={() => take(pending, replace)}>Replace</Button><Button onClick={() => setPending(null)}>Keep today's three</Button></span>
        </fieldset>
      ) : (
        <>
          {candidates.map((g) => (
            <div key={g.group} className="flex flex-col gap-[var(--space-xs)]">
              <h4 className="m-0 text-text-muted">{g.group}</h4>
              <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
                {g.items.map((c) => {
                  const listed = alreadyListed(list, c);
                  return (
                    <li key={`${c.origin.kind}:${c.origin.ref}:${c.title}`} className="flex flex-wrap items-center gap-[var(--space-sm)]">
                      <span className="flex-1 min-w-[12rem]">{c.title} <span className="text-text-muted text-[length:var(--size-caption)]">· {c.origin.why}</span></span>
                      <Button disabled={listed} aria-label={listed ? `${c.title} is already on today's list` : `Add ${c.title}`} onClick={() => take(c, null)}>{listed ? 'On the list' : 'Add'}</Button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
          <form className="flex flex-wrap items-end gap-[var(--space-sm)]" onSubmit={(e) => { e.preventDefault(); if (own.trim()) void take({ title: own.trim(), origin: { kind: 'own', ref: '', why: 'Your own action', href: '' } }, null); }}>
            <Field label="Something else"><input className={inputClass} value={own} onChange={(e) => setOwn(e.target.value)} /></Field>
            <Button type="submit">Add</Button>
          </form>
          <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Ticking a priority records the plan only; milestones count from their sources.</p>
        </>
      )}
      <Button className="self-start" onClick={() => onDone(null)}>Close</Button>
    </section>
  );
}

/** Cockpit's entry: today's three at a glance and the way in. */
export function MissionSummary({ now }: { now: number }) {
  const today = learningDayKey(now);
  const all = useLive(() => listPriorities(today), [today]);
  const list = todays(all.data ?? [], today);
  return (
    <Panel title="Today's top three" actions={<a href="#/mission" className="text-accent">Open Mission Control</a>}>
      {!all.data ? <p className="m-0 text-text-muted">Loading…</p> : list.length === 0 ? <p className="m-0 text-text-muted">None chosen. Rest is a valid plan.</p> : (
        <ol className="m-0 pl-[var(--space-lg)]">{list.map((p) => <li key={p.id} style={p.status === 'done' ? { textDecoration: 'line-through', color: 'var(--text-muted)' } : undefined}>{p.title}</li>)}</ol>
      )}
    </Panel>
  );
}

