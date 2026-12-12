import './telemetry.css';
// Observatory (design/screens/observatory.md): where time went, what changed, and the records
// behind each figure. Every chart has an equivalent table built from the same panel dataset.
import { BookOpen, GraduationCap, Hammer, Layers, Timer } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import {
  SUBJECT_TABS, coverage, coverageSeries, dateLabel, finishedIn, firstReviews, isCurrent, lastReviewedByDate,
  londonDate, measureSeries, questXp, totalXp, parseTab, periodFor, progressText, rangeLabel, seriesChange, shiftPeriod, sumBuckets, termError, timeBuckets,
  unsettled, weekStart, type AcademyObservation, type Bucket, type ItemType, type MeasureObs, type Period, type PeriodKind, type ReadingObs,
  type Term, type Topic
} from '@euly/shared';
import {
  academyHistory, focusFacts, gameOn, getMeta, ledger, listActivities, listExams, listItems, listMeasurements, listSnapshots, listStudios,
  readingHistory, setMeta, studioDemonstrations, type Activity, type Item, type Studio
} from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, Swatch, inputClass } from '../ui/kit';
import { duration, time } from '../ui/format';
import { studioHref } from './Studio';

const READING_TYPES: ItemType[] = ['book', 'article', 'paper'];
const TERMS_KEY = 'observatory.terms';

async function loadTerms(): Promise<Term[]> {
  const raw = await getMeta(TERMS_KEY);
  return raw ? (JSON.parse(raw) as Term[]) : [];
}
const saveTerms = (t: Term[]) => setMeta(TERMS_KEY, JSON.stringify([...t].sort((a, b) => a.first.localeCompare(b.first))));

const asOf = (ms: number) => new Date(ms).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

// ---------------- shared pieces ----------------

export function ViewToggle({ table, onChange, label }: { table: boolean; onChange: (t: boolean) => void; label: string }) {
  return (
    <div role="group" aria-label={`${label} view`} className="flex gap-[var(--space-xs)]">
      <Button aria-pressed={!table} variant={table ? 'secondary' : 'primary'} onClick={() => onChange(false)}>Chart</Button>
      <Button aria-pressed={table} variant={table ? 'primary' : 'secondary'} onClick={() => onChange(true)}>View table</Button>
    </div>
  );
}

export function Metric({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-text-muted text-[length:var(--size-caption)]">{label}</span>
      <span className="clock text-[length:var(--size-title,1.25rem)]">{value}</span>
      {note && <span className="text-text-muted text-[length:var(--size-caption)]">{note}</span>}
    </div>
  );
}

export function Table({ caption, head, rows, foot }: { caption: string; head: string[]; rows: ReactNode[][]; foot?: ReactNode[] }) {
  return (
    <div className="overflow-x-auto max-w-full">
      <table className="obs-table">
        <caption>{caption}</caption>
        <thead><tr>{head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j} data-label={head[j]}>{c}</td>))}</tr>)}</tbody>
        {foot && <tfoot><tr>{foot.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j} data-label={head[j]}>{c}</td>))}</tr></tfoot>}
      </table>
    </div>
  );
}

const radio = (name: string, value: string, current: string, set: (v: string) => void, label: ReactNode) => (
  <label key={value} className="obs-choice">
    <input type="radio" name={name} value={value} checked={current === value} onChange={() => set(value)} />
    <span>{label}</span>
  </label>
);

// ---------------- period ----------------

function usePeriod(now: number, terms: Term[]) {
  const q = new URLSearchParams(location.hash.split('?')[1] ?? '');
  const [kind, setKind] = useState<PeriodKind>((q.get('period') as PeriodKind) ?? 'week');
  const [anchor, setAnchor] = useState<number>(now);
  const [termName, setTermName] = useState<string | null>(null);
  const term = terms.find((t) => t.name === termName) ?? terms.find((t) => londonDate(now) >= t.first && londonDate(now) <= t.last) ?? terms[terms.length - 1];
  const period: Period | null = kind === 'term' ? (term ? periodFor('term', 0, term) : null) : periodFor(kind, anchor);
  const shift = (dir: -1 | 1) => {
    if (!period) return;
    const next = shiftPeriod(period, dir, terms);
    if (!next) return;
    if (next.kind === 'term') setTermName(next.term!.name);
    else setAnchor(next.start);
  };
  return { kind, setKind, period, shift, setAnchor, setTermName, term };
}

function TermForm({ terms, onDone }: { terms: Term[]; onDone: () => void }) {
  const [t, setT] = useState<Term>({ name: '', first: '', last: '' });
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="flex flex-wrap items-end gap-[var(--space-sm)]" onSubmit={async (e) => {
      e.preventDefault();
      const problem = termError(t, terms);
      setErr(problem);
      if (problem) return;
      await saveTerms([...terms, { name: t.name.trim(), first: t.first, last: t.last }]);
      onDone();
    }}>
      <Field label="Term name"><input className={inputClass} value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} /></Field>
      <Field label="First learning date"><input type="date" className={inputClass} value={t.first} onChange={(e) => setT({ ...t, first: e.target.value })} /></Field>
      <Field label="Last learning date"><input type="date" className={inputClass} value={t.last} onChange={(e) => setT({ ...t, last: e.target.value })} /></Field>
      <Button type="submit" variant="primary">Save term</Button>
      <Button onClick={onDone}>Cancel</Button>
      {err && <p role="alert" className="m-0 w-full text-danger">{err}</p>}
    </form>
  );
}

function PeriodBar({ p, now, terms }: { p: ReturnType<typeof usePeriod>; now: number; terms: Term[] }) {
  const [adding, setAdding] = useState(false);
  const period = p.period;
  return (
    <Panel className="lg:grid! lg:grid-cols-[auto_1fr] lg:items-center [&>p]:col-span-full [&>form]:col-span-full">
      <div className="seg [&>label]:border-0! [&>label]:px-3!" role="radiogroup" aria-label="Reporting period">
        {(['day', 'week', 'term'] as const).map((k) => radio('obs-period', k, p.kind, (v) => p.setKind(v as PeriodKind), k === 'day' ? 'Day' : k === 'week' ? 'Week' : 'Term'))}
      </div>
      {p.kind === 'term' && terms.length > 1 && (
        <Field label="Term">
          <select className={inputClass} value={p.term?.name ?? ''} onChange={(e) => p.setTermName(e.target.value)}>
            {terms.map((t) => <option key={t.name} value={t.name}>{t.name}</option>)}
          </select>
        </Field>
      )}
      {period ? (
        <div className="flex flex-wrap items-center gap-[var(--space-sm)]">
          <Button onClick={() => p.shift(-1)} disabled={!shiftPeriod(period, -1, terms)}>Previous</Button>
          <strong className="tabular-nums text-[length:var(--size-section)]" aria-live="polite">{period.label}</strong>
          <Button onClick={() => p.shift(1)} disabled={!shiftPeriod(period, 1, terms) || (period.kind !== 'term' && period.end > now)}>Next</Button>
          {period.kind !== 'term' && !isCurrent(period, now) && <Button variant="link" onClick={() => p.setAnchor(now)}>{period.kind === 'day' ? 'Today' : 'This week'}</Button>}
        </div>
      ) : <p className="m-0">No term dates yet. Add a term to see it as one period.</p>}
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">
        Learning days begin at 04:00{Intl.DateTimeFormat().resolvedOptions().timeZone !== 'Europe/London' && ' · Europe/London'}{period && isCurrent(period, now) ? ` · So far, as of ${time(now)}` : ''}
      </p>
      {p.kind === 'term' && (adding ? <TermForm terms={terms} onDone={() => setAdding(false)} /> : (
        <div className="flex flex-wrap gap-[var(--space-sm)]">
          <Button onClick={() => setAdding(true)}>Set term dates</Button>
          {p.term && <Button variant="link" onClick={() => saveTerms(terms.filter((t) => t.name !== p.term!.name))}>Remove {p.term.name}</Button>}
        </div>
      ))}
    </Panel>
  );
}

// ---------------- time ----------------

type FocusData = Awaited<ReturnType<typeof focusFacts>>;

function TimePanel({ period, now, facts, activities, studios }: { period: Period; now: number; facts: FocusData; activities: Activity[]; studios: Studio[] }) {
  const [table, setTable] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const buckets = useMemo(() => timeBuckets(facts.settled, period, now), [facts, period, now]);
  const extra = useMemo(() => unsettled(facts.all, facts.running, facts.awaiting, period, now), [facts, period, now]);
  const tot = sumBuckets(buckets);
  const act = (id: string) => activities.find((a) => a.id === id);
  const mapped = new Set(studios.map((s) => s.activityId));
  const nameOf = (id: string) => {
    const a = act(id);
    if (!a) return 'Unassigned activity';
    return a.kind === 'practice' && !mapped.has(id) ? `Unassigned practice · ${a.name}` : `${a.name}${a.archived ? ' (archived)' : ''}`;
  };
  const max = Math.max(1, ...buckets.map((b) => b.study + b.practice));
  const unit = period.kind === 'day' ? 'activity' : period.kind === 'week' ? 'day' : 'week';
  if (!facts.sessions.length) {
    return (
      <Panel icon={<Timer aria-hidden className="icon text-accent" />} className="euly-lead" title="Time recorded" description="Sanctuary · credited focus time">
        <p className="m-0">Your first finished session will appear here.</p>
        <a href="#/sanctuary">Open Sanctuary</a>
      </Panel>
    );
  }
  const summary = `${duration(tot.study)} of study and ${duration(tot.practice)} of practice recorded, ${period.label}${isCurrent(period, now) ? ', so far' : ''}.`;
  const rowsFor = (b: Bucket) => Object.entries(b.byActivity).sort(([, x], [, y]) => y.study + y.practice - x.study - x.practice);
  const dayRows = period.kind === 'day' ? rowsFor(buckets[0]!) : [];
  return (
    <Panel icon={<Timer aria-hidden className="icon text-accent" />} className="euly-lead" title="Time recorded" description="Sanctuary · credited focus time">
      <p className="sr-only">Breaks excluded, each minute counted once.</p>
      <div className="hud-metrics recorded-metrics flex flex-wrap gap-[var(--space-xl,2rem)]">
        <Metric label="Study" value={duration(tot.study)} />
        <Metric label="Practice" value={duration(tot.practice)} />
        <Metric label="Total" value={duration(tot.study + tot.practice)} />
      </div>
      {extra.running > 0 && <p className="m-0 text-text-muted">Provisional · still running: {duration(extra.running)} not yet included. <a href="#/sanctuary">Open Sanctuary</a></p>}
      {extra.awaiting > 0 && <p className="m-0 text-text-muted">Awaiting review: {duration(extra.awaiting)} not yet included until you keep or trim it.</p>}
      <p className="m-0">{summary}</p>
      <ViewToggle table={table} onChange={setTable} label="Time recorded" />
      {table ? (
        period.kind === 'day' ? (
          <Table caption={`Focus time by activity, ${period.label}`} head={['Activity', 'Study', 'Practice', 'Total']}
            rows={dayRows.map(([id, t]) => [nameOf(id), duration(t.study), duration(t.practice), duration(t.study + t.practice)])}
            foot={['Total', duration(tot.study), duration(tot.practice), duration(tot.study + tot.practice)]} />
        ) : (
          <Table caption={`Focus time by ${unit}, ${period.label}`} head={[unit === 'day' ? 'Day' : 'Week', 'Study', 'Practice', 'Total', 'Sessions']}
            rows={buckets.map((b) => [b.label, duration(b.study), duration(b.practice), duration(b.study + b.practice), String(b.sessions.length)])}
            foot={['Total', duration(tot.study), duration(tot.practice), duration(tot.study + tot.practice), '']} />
        )
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]" aria-label={`Study and practice by ${unit}`}>
          {(period.kind === 'day' ? dayRows.map(([id, t]) => ({ key: id, label: nameOf(id), study: t.study, practice: t.practice, colour: act(id)?.colour })) : buckets.map((b) => ({ key: b.key, label: b.label, study: b.study, practice: b.practice, colour: undefined }))).map((r) => {
            const m = period.kind === 'day' ? Math.max(1, ...dayRows.map(([, t]) => t.study + t.practice)) : max;
            return (
              <li key={r.key} className="obs-bar-row">
                <span className="flex items-center gap-[var(--space-xs)]">{r.colour && <Swatch colour={r.colour} />}{r.label}</span>
                <span className="obs-bars" aria-hidden>
                  <span className="obs-bar obs-study" style={{ width: `${(r.study / m) * 100}%` }} />
                  <span className="obs-bar obs-practice" style={{ width: `${(r.practice / m) * 100}%` }} />
                </span>
                <span className={r.study + r.practice ? '' : 'text-text-muted'}>Study {duration(r.study)} · Practice {duration(r.practice)}</span>
                {period.kind !== 'day' && r.study + r.practice > 0 && <Button variant="link" className="justify-self-start" aria-expanded={open === r.key} onClick={() => setOpen(open === r.key ? null : r.key)}>{open === r.key ? 'Hide breakdown' : 'Breakdown by activity'}</Button>}
                {open === r.key && <Breakdown bucket={buckets.find((b) => b.key === r.key)!} nameOf={nameOf} facts={facts} now={now} />}
              </li>
            );
          })}
          <li className="text-text-muted text-[length:var(--size-caption)] flex gap-[var(--space-md)]"><span><span className="obs-key obs-study" /> Study</span><span><span className="obs-key obs-practice" /> Practice</span></li>
        </ul>
      )}
      {period.kind === 'day' && <Breakdown bucket={buckets[0]!} nameOf={nameOf} facts={facts} now={now} sessionsOnly />}
    </Panel>
  );
}

function Breakdown({ bucket, nameOf, facts, now, sessionsOnly = false }: { bucket: Bucket; nameOf: (id: string) => string; facts: FocusData; now: number; sessionsOnly?: boolean }) {
  const sessions = bucket.sessions.map((id) => facts.sessions.find((s) => s.id === id)).filter((s) => !!s);
  const credited = (sid: string) => {
    const b = timeBuckets(facts.settled.filter((i) => i.sessionId === sid), { kind: 'day', start: bucket.start, end: bucket.end, first: bucket.key, last: bucket.key, label: '' }, now)[0]!;
    return b.study + b.practice;
  };
  return (
    <div className="flex flex-col gap-[var(--space-sm)] w-full">
      {!sessionsOnly && (
        <Table caption={`Activities, ${bucket.label}`} head={['Activity', 'Study', 'Practice', 'Total']}
          rows={Object.entries(bucket.byActivity).map(([id, t]) => [nameOf(id), duration(t.study), duration(t.practice), duration(t.study + t.practice)])} />
      )}
      {sessions.length > 0 ? (
        <ul className="m-0 p-0 list-none" aria-label={`Source sessions, ${bucket.label}`}>
          {sessions.map((s) => (
            <li key={s.id} className="border-t border-border py-[var(--space-xs)]">
              Session {new Date(s.startedAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{s.endedAt ? `–${time(s.endedAt)}` : ''} · {nameOf(s.activityId)} · {facts.all.find((i) => i.sessionId === s.id && i.phase === 'focus')?.kind === 'practice' ? 'Practice' : 'Study'} · {duration(credited(s.id))} in this period
            </li>
          ))}
        </ul>
      ) : <p className="m-0 text-text-muted">0 min recorded.</p>}
    </div>
  );
}

// ---------------- Academy ----------------

function AcademyPanel({ period, history, topics, fetched }: { period: Period; history: AcademyObservation[]; topics: Map<string, Topic[]>; fetched: Map<string, number> }) {
  const subjects = SUBJECT_TABS.filter((s) => topics.has(s.key));
  const [subject, setSubject] = useState(subjects[0]?.key ?? '');
  const [table, setTable] = useState(false);
  const exams = useLive(listExams);
  if (!subjects.length) {
    return (
      <Panel icon={<GraduationCap aria-hidden className="icon text-accent" />} title="Academy · Coverage and review dates" description="Academy tracker">
        <p className="m-0">Connect your tracker to see coverage and review dates.</p>
        <a href="#/academy">Open Academy</a>
      </Panel>
    );
  }
  const tab = SUBJECT_TABS.find((s) => s.key === subject) ?? subjects[0]!;
  const list = topics.get(tab.key) ?? [];
  const today = londonDate(Date.now());
  const cov = coverage(list, tab.expected, today);
  const series = coverageSeries(history.filter((h) => h.subject === tab.key));
  const recent = lastReviewedByDate(list, period.first, period.last);
  const firsts = firstReviews(history.filter((h) => h.subject === tab.key)).filter((f) => f.on >= period.first && f.on <= period.last);
  const byId = new Map(list.map((t) => [t.id, t]));
  const papers = (exams.data ?? []).filter((e) => e.subject === tab.key).sort((a, b) => a.date.localeCompare(b.date));
  const maxCount = Math.max(1, ...recent.map((r) => r.topics.length));
  return (
    <Panel icon={<GraduationCap aria-hidden className="icon text-accent" />} title={`Academy · ${tab.title} ${tab.board}`} description={`Academy tracker · last synced ${asOf(fetched.get(tab.key) ?? 0)} · review dates are Sheet calendar dates`}>
      <div role="radiogroup" aria-label="Subject" className="flex flex-wrap gap-[var(--space-sm)]">
        {subjects.map((s) => radio('obs-subject', s.key, tab.key, setSubject, s.title))}
      </div>
      <p className="m-0"><strong>{cov.reviewed} of {cov.total} mapped topics reviewed</strong>{cov.total !== cov.expected ? ` · ${cov.expected} expected` : ''}{cov.unresolved ? ` · ${cov.unresolved} to check in the Sheet` : ''}</p>
      <ViewToggle table={table} onChange={setTable} label="Academy" />
      <h3 className="m-0">Coverage over time</h3>
      {series.length < 2 ? (
        <p className="m-0 text-text-muted">History starts {series[0] ? `with the sync on ${dateLabel(series[0].observedOn)}` : 'with your next sync'}. Euly now saves one dated observation per day you sync, so a coverage chart appears from the second one. Earlier coverage can't be rebuilt, because the Sheet keeps only each topic's latest review.</p>
      ) : table ? (
        <Table caption={`${tab.title} coverage at each observation`} head={['Observed', 'Reviewed', 'Roster', 'Percentage', 'To check']}
          rows={series.map((s) => [`${dateLabel(s.observedOn)}${s.rosterChanged ? ' (roster changed)' : ''}`, String(s.reviewed), String(s.roster), `${Math.round((s.reviewed / Math.max(1, s.roster)) * 100)}%`, String(s.unresolved)])} />
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]" aria-label="Coverage at each observation">
          {series.map((s) => (
            <li key={s.observedOn} className="obs-bar-row">
              <span>{dateLabel(s.observedOn, false)}{s.rosterChanged ? ' · roster changed' : ''}</span>
              <span className="obs-bars" aria-hidden><span className="obs-bar obs-study" style={{ width: `${(s.reviewed / Math.max(1, s.roster)) * 100}%` }} /></span>
              <span>{s.reviewed} of {s.roster}</span>
            </li>
          ))}
        </ul>
      )}
      <h3 className="m-0">Topics by latest known review date · {period.label}</h3>
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">The Sheet keeps only each topic's latest review, so this counts topics whose most recent review falls in the period, not every review.</p>
      {recent.length === 0 ? <p className="m-0 text-text-muted">No topic has its latest review in this period.</p> : table ? (
        <Table caption="Topics by latest known review date" head={['Date', 'Topics', 'Which']} rows={recent.map((r) => [dateLabel(r.date), String(r.topics.length), r.topics.map((t) => t.name).join(', ')])} />
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
          {recent.map((r) => (
            <li key={r.date} className="obs-bar-row">
              <span>{dateLabel(r.date, false)}</span>
              <span className="obs-bars" aria-hidden><span className="obs-bar obs-study" style={{ width: `${(r.topics.length / maxCount) * 100}%` }} /></span>
              <details><summary>{r.topics.length} topic{r.topics.length === 1 ? '' : 's'}</summary><ul>{r.topics.map((t) => <li key={t.id}>{t.ref ? `${t.ref} · ` : ''}{t.name}</li>)}</ul></details>
            </li>
          ))}
        </ul>
      )}
      {firsts.length > 0 && <p className="m-0">{firsts.length} topic{firsts.length === 1 ? '' : 's'} received a first recorded review in this period: {firsts.map((f) => byId.get(f.topicId)?.name ?? 'Topic no longer in the Sheet').join(', ')}.</p>}
      {papers.length > 0 && (
        <>
          <h3 className="m-0">Papers</h3>
          <ul className="m-0 pl-[var(--space-lg)]">{papers.map((e) => <li key={e.id}>{e.board} {e.paper} · {e.date ? `${dateLabel(e.date)} ${e.session}` : 'Date unconfirmed'}{e.date >= period.first && e.date <= period.last ? ' · in this period' : ''}</li>)}</ul>
        </>
      )}
      <a href="#/academy">Open Academy</a>
    </Panel>
  );
}

// ---------------- Forge ----------------

function ForgePanel({ period, studios }: { period: Period; studios: Studio[] }) {
  const [studioId, setStudioId] = useState(studios[0]?.id ?? '');
  const [seriesKey, setSeriesKey] = useState<string | null>(null);
  const [table, setTable] = useState(false);
  const studio = studios.find((s) => s.id === studioId) ?? studios[0];
  const ms = useLive(() => (studio ? listMeasurements(studio.id) : Promise.resolve([])), [studio?.id]);
  const ev = useLive(() => (studio ? studioDemonstrations(studio.id) : Promise.resolve([])), [studio?.id, studio?.defVersion]);
  if (!studio) {
    return (
      <Panel icon={<Hammer aria-hidden className="icon text-accent" />} title="Forge · Measurements and skills" description="Forge studios">
        <p className="m-0">Create a studio to record measurements.</p>
        <a href="#/forge">Open Forge</a>
      </Panel>
    );
  }
  const series = measureSeries((ms.data ?? []) as MeasureObs[]);
  const keys = [...series.keys()];
  const key = seriesKey && series.has(seriesKey) ? seriesKey : keys[0];
  // Name and unit as recorded (a measure renamed, re-united or retired later keeps its history's).
  const measureOf = (k: string) => { const o = series.get(k)![0]! as MeasureObs & { name?: string }; const cur = studio.def.measures.find((x) => x.key === o.measureKey); return { name: o.name ?? cur?.name, unit: o.unit ?? cur?.unit ?? '', direction: cur?.direction }; };
  // Summary, chart and table all show the same observations: those inside the period.
  const list = key ? series.get(key)!.filter((o) => o.observedOn >= period.first && o.observedOn <= period.last) : [];
  const m = key ? measureOf(key) : undefined;
  const change = key ? seriesChange(list, period.first, period.last) : null;
  const demos = [...(ev.data ?? [])].sort((a, b) => a.observedOn.localeCompare(b.observedOn) || a.at - b.at);
  const vmax = Math.max(1, ...list.map((o) => o.value));
  return (
    <Panel icon={<Hammer aria-hidden className="icon text-accent" />} title={`Forge · ${studio.name}`} description="Forge studio · observation dates as recorded">
      {studios.length > 1 && <div role="radiogroup" aria-label="Studio" className="flex flex-wrap gap-[var(--space-sm)]">{studios.map((s) => radio('obs-studio', s.id, studio.id, setStudioId, s.name))}</div>}
      {keys.length === 0 ? (
        <>
          <p className="m-0">No measurements recorded in this studio yet.</p>
          <a href={studioHref(studio.id)}>Open studio</a>
        </>
      ) : (
        <>
          <Field label="Measure">
            <select className={inputClass} value={key} onChange={(e) => setSeriesKey(e.target.value)}>
              {keys.map((k) => <option key={k} value={k}>{measureOf(k).name ?? 'Retired measure'}{measureOf(k).unit ? ` (${measureOf(k).unit})` : ''}{series.get(k)![0]!.context ? ` · ${series.get(k)![0]!.context}` : ''}</option>)}
            </select>
          </Field>
          {change ? (
            <p className="m-0">Your recorded {m?.name ?? 'measure'} went from {change.from.value} to {change.to.value} {m?.unit ?? ''} ({dateLabel(change.from.observedOn, false)} to {dateLabel(change.to.observedOn, false)}){change.from.context ? `, ${change.from.context}` : ''}.{m?.direction && m.direction !== 'none' ? ` ${m.direction === 'higher' ? 'Higher' : 'Lower'} is better for this measure.` : ''}</p>
          ) : <p className="m-0 text-text-muted">Fewer than two comparable observations in this period, so no change is shown.</p>}
          {list.length === 0 && <p className="m-0 text-text-muted">No observations of this measure in this period.</p>}
          <ViewToggle table={table} onChange={setTable} label="Forge" />
          {table ? (
            <Table caption={`${m?.name ?? 'Measure'} observations`} head={['Date', 'Value', 'Unit', 'Context']} rows={list.map((o) => [dateLabel(o.observedOn), String(o.value), m?.unit ?? '', o.context || '—'])} />
          ) : (
            <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]" aria-label={`${m?.name ?? 'Measure'} observations`}>
              {list.map((o) => (
                <li key={o.id} className="obs-bar-row">
                  <span>{dateLabel(o.observedOn, false)}</span>
                  <span className="obs-bars" aria-hidden><span className="obs-bar obs-practice" style={{ width: `${(o.value / vmax) * 100}%` }} /></span>
                  <span>{o.value} {m?.unit ?? ''}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {demos.length > 0 && (
        <>
          <h3 className="m-0">First demonstrations · all time</h3>
          <ul className="m-0 pl-[var(--space-lg)]">{demos.map((d) => <li key={d.skill}>{d.name} · observed {dateLabel(d.observedOn)}{d.cause === 'carry' ? ` · counted from version ${d.version} by your carry decision on ${dateLabel(londonDate(d.at))}` : d.cause === 'definition' ? ` · met when version ${d.version} was published on ${dateLabel(londonDate(d.at))}` : ''}</li>)}</ul>
        </>
      )}
      <a href={studioHref(studio.id)}>Open studio</a>
    </Panel>
  );
}

// ---------------- Athena ----------------

function AthenaPanel({ period, items, history }: { period: Period; items: Item[]; history: ReadingObs[] }) {
  const reading = items.filter((i) => READING_TYPES.includes(i.type) && i.status !== 'want');
  const [itemId, setItemId] = useState(reading[0]?.id ?? '');
  const [table, setTable] = useState(false);
  if (!reading.length) {
    return (
      <Panel icon={<BookOpen aria-hidden className="icon text-accent" />} title="Athena · Reading" description="Athena · books, articles and papers">
        <p className="m-0">Nothing in progress or finished yet.</p>
        <a href="#/athena">Add a reading item</a>
      </Panel>
    );
  }
  const item = reading.find((i) => i.id === itemId) ?? reading[0]!;
  const obs = history.filter((o) => o.itemId === item.id);
  const finishes = finishedIn(history, period).map((o) => items.find((i) => i.id === o.itemId)?.title).filter(Boolean);
  const current = progressText(item.progress);
  return (
    <Panel icon={<BookOpen aria-hidden className="icon text-accent" />} title="Athena · Reading" description="Athena · books, articles and papers · progress in each item's own unit">
      <Field label="Item">
        <select className={inputClass} value={item.id} onChange={(e) => setItemId(e.target.value)}>
          {reading.map((i) => <option key={i.id} value={i.id}>{i.title}</option>)}
        </select>
      </Field>
      <p className="m-0">{current ? `Latest saved position: ${current}` : 'No progress saved'}{obs.length ? ` · ${dateLabel(londonDate(obs[obs.length - 1]!.observedAt))}` : ' · Date unknown'}</p>
      {obs.length === 0 ? <p className="m-0 text-text-muted">Dated progress starts with your next change to this item.</p> : (
        <>
          <ViewToggle table={table} onChange={setTable} label="Athena" />
          {table || obs.length < 2 ? (
            <Table caption={`${item.title} progress observations`} head={['Observed', 'Status', 'Value', 'Unit', 'Known total']}
              rows={obs.map((o) => [asOf(o.observedAt), o.status === 'finished' ? 'Finished' : o.status === 'in-progress' ? 'In progress' : 'Want', o.progress.value === null ? '—' : String(o.progress.value), o.progress.unit ?? '—', o.progress.total === null ? '—' : String(o.progress.total)])} />
          ) : (
            <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]" aria-label="Progress observations">
              {obs.map((o) => (
                <li key={o.id} className="obs-bar-row">
                  <span>{dateLabel(londonDate(o.observedAt), false)}</span>
                  <span className="obs-bars" aria-hidden>{o.progress.total && o.progress.value !== null ? <span className="obs-bar obs-study" style={{ width: `${Math.min(100, (o.progress.value / o.progress.total) * 100)}%` }} /> : null}</span>
                  <span>{progressText(o.progress) ?? (o.status === 'finished' ? 'Finished' : '—')}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {finishes.length > 0 && <p className="m-0">Finished in this period: {finishes.join(', ')}.</p>}
      <a href={`#/athena?item=${encodeURIComponent(item.id)}`}>Open {item.title}</a>
    </Panel>
  );
}

// ---------------- Odyssey ----------------

function OdysseyPanel({ period }: { period: Period }) {
  const on = useLive(gameOn);
  const l = useLive(ledger);
  // Reward figures are omitted everywhere while gamification is off.
  if (on.data !== true || !l.data) return null;
  const inPeriod = l.data.filter((e) => e.period >= period.first && e.period <= period.last);
  const quests = questXp(inPeriod);
  return (
    <Panel icon={<Layers aria-hidden className="icon text-accent" />} title="Odyssey · Settled XP" description={`Odyssey ledger · ${period.label} · daily caps applied`}>
      <Metric label="Settled XP" value={`${totalXp(inPeriod)} XP`} note={quests ? `Includes ${quests} XP from quests` : undefined} />
      <a href={`#/xp${period.kind === 'day' ? `?day=${period.first}` : ''}`}>Open XP history</a>
    </Panel>
  );
}

// ---------------- pages ----------------

function useObservatoryData(now: number) {
  const minute = Math.floor(now / 60000);
  const facts = useLive(() => focusFacts(Date.now()), [minute]);
  const acts = useLive(() => listActivities(true));
  const studios = useLive(listStudios);
  const snaps = useLive(listSnapshots);
  const hist = useLive(academyHistory);
  const items = useLive(listItems);
  const reading = useLive(readingHistory);
  const terms = useLive(loadTerms);
  const topics = useMemo(() => new Map((snaps.data ?? []).map((s) => [s.subject, parseTab(s.subject, s.rows).topics.filter((t) => !t.duplicateOf)])), [snaps.data]);
  const fetched = useMemo(() => new Map((snaps.data ?? []).map((s) => [s.subject, s.fetchedAt])), [snaps.data]);
  const ready = facts.data && acts.data && studios.data && hist.data && items.data && reading.data && terms.data;
  const error = facts.error ?? acts.error ?? studios.error ?? hist.error ?? items.error ?? reading.error;
  return { ready, error, facts: facts.data!, activities: acts.data!, studios: studios.data!, history: hist.data!, items: items.data!, reading: reading.data!, terms: terms.data ?? [], topics, fetched };
}

export function Tabs({ current }: { current: 'overview' | 'charts' | 'review' }) {
  return (
    <nav aria-label="Observatory" className="flex gap-[var(--space-sm)]">
      <a href="#/observatory" aria-current={current === 'overview' ? 'page' : undefined} className={`obs-tab ${current === 'overview' ? 'obs-tab-on' : ''}`}>Overview</a>
      <a href="#/observatory-charts" aria-current={current === 'charts' ? 'page' : undefined} className={`obs-tab ${current === 'charts' ? 'obs-tab-on' : ''}`}>Charts</a>
      <a href="#/weekly-review" aria-current={current === 'review' ? 'page' : undefined} className={`obs-tab ${current === 'review' ? 'obs-tab-on' : ''}`}>Weekly review</a>
    </nav>
  );
}

export function Observatory() {
  const now = useNow(60000);
  const d = useObservatoryData(now);
  const p = usePeriod(now, d.terms);
  if (d.error) return <Alert>Observatory couldn't read your records: {d.error}</Alert>;
  if (!d.ready) return <div className="flex flex-col gap-[var(--space-lg)]"><Tabs current="overview" /><p className="text-text-muted">Loading…</p></div>;
  return (
    <div className="euly-view euly-night hud observatory-view flex flex-col gap-[var(--space-lg)]">
      <Tabs current="overview" />
      <PeriodBar p={p} now={now} terms={d.terms} />
      {p.period && (
        <>
          <TimePanel period={p.period} now={now} facts={d.facts} activities={d.activities} studios={d.studios} />
          <div className="obs-pair">
            <AcademyPanel period={p.period} history={d.history} topics={d.topics} fetched={d.fetched} />
            <ForgePanel period={p.period} studios={d.studios} />
          </div>
          <div className="obs-pair">
            <AthenaPanel period={p.period} items={d.items} history={d.reading} />
            <OdysseyPanel period={p.period} />
          </div>
        </>
      )}
    </div>
  );
}

export function WeeklyReview() {
  const now = useNow(60000);
  const d = useObservatoryData(now);
  const [soFar, setSoFar] = useState(false);
  const lastWeek = periodFor('week', weekStart(now) - 1);
  const [week, setWeek] = useState<Period>(lastWeek);
  const period = soFar ? periodFor('week', now) : week;
  const all = useLive(async () => {
    const studios = await listStudios();
    return Promise.all(studios.map(async (s) => ({ studio: s, ms: await listMeasurements(s.id) })));
  });
  if (d.error) return <Alert>Observatory couldn't read your records: {d.error}</Alert>;
  if (!d.ready || !all.data) return <div className="flex flex-col gap-[var(--space-lg)]"><Tabs current="review" /><p className="text-text-muted">Loading…</p></div>;
  const tot = sumBuckets(timeBuckets(d.facts.settled, period, now));
  const lines: Array<{ text: string; link?: { href: string; label: string } }> = [];
  if (tot.study + tot.practice > 0) {
    lines.push({ text: tot.study && tot.practice ? `You recorded ${duration(tot.study)} of study and ${duration(tot.practice)} of practice.` : tot.study ? `You recorded ${duration(tot.study)} of study.` : `You recorded ${duration(tot.practice)} of practice.`, link: { href: '#/observatory', label: 'View time table' } });
  }
  const firsts = firstReviews(d.history).filter((f) => f.on >= period.first && f.on <= period.last);
  for (const tab of SUBJECT_TABS) {
    const n = firsts.filter((f) => f.subject === tab.key).length;
    if (n) lines.push({ text: `${n === 1 ? 'One' : n} ${tab.title} topic${n === 1 ? '' : 's'} received ${n === 1 ? 'its' : 'their'} first recorded review this week.`, link: { href: '#/academy', label: 'Open Academy' } });
  }
  const lastSync = Math.max(0, ...d.fetched.values());
  if (lastSync && lastSync < period.end && lastSync >= period.start) lines.push({ text: `Academy last synced on ${new Date(lastSync).toLocaleDateString('en-GB', { weekday: 'long' })}. Later reviews may be missing.`, link: { href: '#/academy', label: 'Open Academy' } });
  for (const { studio, ms } of all.data) {
    for (const list of measureSeries(ms as MeasureObs[]).values()) {
      const c = seriesChange(list, period.first, period.last);
      if (!c || c.from.value === c.to.value) continue;
      const m = studio.def.measures.find((x) => x.key === c.from.measureKey);
      lines.push({ text: `Your recorded ${m?.name ?? 'measure'} went from ${c.from.value} to ${c.to.value} ${m?.unit ?? ''}${c.from.context ? `, ${c.from.context}` : ''}.`, link: { href: studioHref(studio.id), label: `Open ${studio.name}` } });
      break;
    }
  }
  for (const f of finishedIn(d.reading, period)) {
    const it = d.items.find((i) => i.id === f.itemId);
    if (it) lines.push({ text: `You marked ${it.title} as finished.`, link: { href: `#/athena?item=${encodeURIComponent(it.id)}`, label: `Open ${it.title}` } });
  }
  const moved = d.reading.filter((o) => o.observedAt >= period.start && o.observedAt < period.end && o.status === 'in-progress');
  const lastMoved = moved[moved.length - 1];
  const movedItem = lastMoved && d.items.find((i) => i.id === lastMoved.itemId);
  if (movedItem && progressText(lastMoved.progress)) lines.push({ text: `Your latest saved position in ${movedItem.title} is ${progressText(lastMoved.progress)}.`, link: { href: `#/athena?item=${encodeURIComponent(movedItem.id)}`, label: `Open ${movedItem.title}` } });
  const shift = (dir: -1 | 1) => { setSoFar(false); setWeek(shiftPeriod(week, dir)!); };
  return (
    <div className="flex flex-col gap-[var(--space-lg)] max-w-[44rem]">
      <Tabs current="review" />
      <Panel>
        <div className="flex flex-wrap items-center gap-[var(--space-sm)]">
          <Button onClick={() => shift(-1)}>Previous week</Button>
          <strong aria-live="polite">{rangeLabel(period.first, period.last)}</strong>
          <Button onClick={() => shift(1)} disabled={soFar || week.start >= lastWeek.start}>Next week</Button>
          <Button aria-pressed={soFar} variant={soFar ? 'primary' : 'secondary'} onClick={() => setSoFar(!soFar)}>This week so far</Button>
        </div>
        <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Monday 04:00 to Monday 04:00{Intl.DateTimeFormat().resolvedOptions().timeZone !== 'Europe/London' && ', Europe/London'} · {soFar ? `records up to ${time(now)} today` : `records as of ${asOf(now)}`}</p>
      </Panel>
      <Panel title="What was recorded">
        {lines.length === 0 ? <p className="m-0">No records available for this week yet.</p> : (
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
            {lines.map((l, i) => (
              <li key={i} className="flex flex-col">
                <span>{l.text}</span>
                {l.link && <a href={l.link.href} className="self-start">{l.link.label}</a>}
              </li>
            ))}
          </ul>
        )}
        <p className="m-0 text-text-muted">Time totals: Study {duration(tot.study)} · Practice {duration(tot.practice)}.</p>
      </Panel>
    </div>
  );
}
