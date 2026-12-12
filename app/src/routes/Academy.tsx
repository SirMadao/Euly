import { nightSky } from '../ui/NightSky';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SUBJECT_TABS, STATUS_LABEL, planReview, type ReviewPlan, FOCUS_WINDOW_DAYS, ageLine, checkReasons, countdown, coverage, daysBetween, daysSince, focusSpans, focusTotals, hasMapping,
  learningDayKey, learningDayStart, londonDate, nextLearningDayStart, parseTab, rank, reviseNext, scopeToPaper, score, scoreSentence, statusOf, newId,
  type Exam, type Ranked, type Status, type Topic
} from '@euly/shared';
import { CalendarDays, ExternalLink, GraduationCap, ListOrdered, RefreshCw, Sheet } from 'lucide-react';
import { deleteExam, getMeta, listActivities, listExams, listSnapshots, saveExam, saveSnapshots, seedExams, sessionsBetween, setMeta, type Activity } from '../db/repo';
import { readRowForWrite, readTracker, spreadsheetIdFrom, writeReview } from '../google/sheets';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, Swatch, inputClass } from '../ui/kit';
import { LinkedResources } from './Athena';
import { duration } from '../ui/format';

type Filter = 'all' | 'never' | 'stale' | 'overdue';
const FILTERS: Array<{ id: Filter; label: string }> = [
  { id: 'all', label: 'All' }, { id: 'never', label: 'Never reviewed' }, { id: 'stale', label: 'Stale' }, { id: 'overdue', label: 'Overdue' }
];
const STRANDS = ['Core Pure', 'Further Mechanics 1', 'Further Mechanics 2'];
const sheetLink = (id: string, sheetId: number, row?: number) => `https://docs.google.com/spreadsheets/d/${id}/edit#gid=${sheetId}${row ? `&range=A${row}` : ''}`;
const when = (ms: number) => new Date(ms).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const longDate = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

/** A Sanctuary activity counts for a subject when its name matches the subject's name. */
export const activityFor = (acts: Activity[] | undefined, subject: string) => {
  const title = SUBJECT_TABS.find((s) => s.key === subject)?.title.toLowerCase();
  return acts?.find((a) => a.kind === 'study' && a.name.trim().toLowerCase() === title) ?? null;
};

type Teaching = Record<string, 'taught' | 'not'>;
const TEACHING_KEY = 'academy.teaching';
async function setTeaching(all: Teaching, id: string, v: 'taught' | 'not') {
  await setMeta(TEACHING_KEY, JSON.stringify({ ...all, [id]: v }));
}

/** Parsed tracker from the local snapshot, shared with Cockpit. */
export function useTracker() {
  const snaps = useLive(listSnapshots);
  const sheet = useLive(() => getMeta('academy.sheet'));
  const teachingRaw = useLive(async () => (await getMeta(TEACHING_KEY)) ?? (await getMeta('academy.taught')));
  const parsed = useMemo(() => (snaps.data ?? []).map((s) => ({ ...s, ...parseTab(s.subject, s.rows) })), [snaps.data]);
  // Local teaching status per topic identity (never written to the Sheet). Only Taught topics
  // can take the reserved discovery slot. Older versions stored a plain list of taught ids.
  const teaching = useMemo((): Teaching => {
    if (!teachingRaw.data) return {};
    const v = JSON.parse(teachingRaw.data) as Teaching | string[];
    return Array.isArray(v) ? Object.fromEntries(v.map((id) => [id, 'taught' as const])) : v;
  }, [teachingRaw.data]);
  const taught = useMemo(() => new Set(Object.keys(teaching).filter((k) => teaching[k] === 'taught')), [teaching]);
  return { parsed, taught, teaching, sheetId: sheet.data ?? null, loaded: snaps.data !== undefined && sheet.data !== undefined };
}

export function Academy() {
  const now = useNow(60000);
  const today = londonDate(now);
  const { parsed, taught, teaching, sheetId, loaded } = useTracker();
  const acts = useLive(() => listActivities());
  const exams = useLive(listExams);
  const [scopes, setScopes] = useState<Record<string, string | null>>({});
  const dayStart = learningDayStart(now);
  const todays = useLive(() => sessionsBetween(dayStart, nextLearningDayStart(dayStart)), [dayStart]);
  const [subject, setSubject] = useState(SUBJECT_TABS[1]!.key);
  const [strand, setStrand] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState<Topic | null>(null);
  const [sync, setSync] = useState<{ busy: boolean; error: string | null; done: string | null }>({ busy: false, error: null, done: null });

  const tab = SUBJECT_TABS.find((s) => s.key === subject)!;
  const snap = parsed.find((p) => p.subject === subject);
  const topics = (snap?.topics ?? []).filter((t) => !strand || t.strand === strand);
  const cov = snap ? coverage(snap.topics, tab.expected, today) : null;
  const act = activityFor(acts.data, subject);
  const studyMs = useMemo(() => {
    if (!todays.data || !act) return null;
    return focusTotals(focusSpans(todays.data.intervals, dayStart, nextLearningDayStart(dayStart), now)).byActivity[act.id] ?? 0;
  }, [todays.data, act, dayStart, now]);

  async function refresh(doneText = 'Sheet read. Nothing was changed in your Sheet.') {
    if (!sheetId) return;
    setSync({ busy: true, error: null, done: null });
    try {
      const tabs = await readTracker(sheetId);
      const fetchedAt = Date.now();
      await saveSnapshots(tabs.flatMap((t) => ('rows' in t ? [{ subject: t.subject, fetchedAt, rows: t.rows }] : [])));
      const missing = tabs.filter((t) => 'missing' in t).map((t) => SUBJECT_TABS.find((s) => s.key === t.subject)!.tab);
      setSync({ busy: false, error: missing.length ? `Tab not found: ${missing.join(', ')}. Other tabs updated.` : null, done: doneText });
    } catch (e) {
      setSync({ busy: false, error: (e as Error).message, done: null });
    }
  }

  if (!loaded) return <p className="text-text-muted">Loading…</p>;
  if (!sheetId) return <ConnectTracker />;
  // Follow the open topic through a refresh (for example after Mark reviewed) by its stable id.
  const openNow = open ? parsed.flatMap((p) => p.topics).find((x) => x.id === open.id) ?? open : null;
  if (openNow) return <TopicDetail topic={openNow} teaching={teaching} today={today} fetchedAt={snap?.fetchedAt ?? 0} sheetId={sheetId} sheetGid={tab.sheetId} subjectTitle={`${tab.title} / ${tab.board}`} onBack={() => setOpen(null)} onWritten={() => refresh('Sheet updated by Mark reviewed, then read again.')} />;

  const fetchedAt = snap?.fetchedAt ?? Math.max(0, ...parsed.map((p) => p.fetchedAt));
  // Paper scope: filters candidates to confirmed mappings before ranking; the formula is unchanged.
  const papers = (exams.data ?? []).filter((e) => e.subject === subject && e.date >= today);
  const scopeId = scopes[subject] ?? null;
  const scopeExam = papers.find((e) => e.id === scopeId) ?? null;
  const scoped = scopeExam ? scopeToPaper(topics, scopeExam.id) : null;
  const pool = scoped ? scoped.topics : topics;
  const list = pool.filter((t) => filter === 'all' || statusOf(t, today) === filter);
  const next = reviseNext(pool, today, 5, undefined, taught, learningDayKey(now));
  const toCheck = (snap?.topics ?? []).filter((t) => statusOf(t, today) === 'check');
  const soon = papers.find((e) => hasMapping(e.id) && daysBetween(today, e.date) <= FOCUS_WINDOW_DAYS && e.id !== scopeId);
  const scopeLabel = scopeExam ? `${scopeExam.paper} / ${scopeExam.code} · ${longDate(scopeExam.date)}` : 'All papers';

  return (
    <div className="euly-view euly-night hud academy-view flex flex-col gap-[var(--space-xl)]">
      <div className="flex flex-wrap items-center gap-[var(--space-md)] justify-between">
        <p role="status" className="m-0 text-text-muted">
          {sync.busy ? 'Reading your Sheet…' : fetchedAt ? `Sheet data as at ${when(fetchedAt)} · Age calculated for ${longDate(today)}` : 'Not synced yet'}
        </p>
        <Button icon={<RefreshCw aria-hidden className="icon icon-sm" />} disabled={sync.busy} onClick={() => refresh()}>{fetchedAt ? 'Refresh' : 'Read my Sheet'}</Button>
      </div>
      {sync.error && <Alert>{sync.error}</Alert>}
      {sync.done && !sync.error && <Alert tone="success">{sync.done}</Alert>}

      <nav aria-label="Subjects" className="panel rounded-panel border border-surface-raised bg-surface p-[var(--space-lg)] xl:p-[var(--space-xl)] flex flex-wrap gap-[var(--space-sm)]">
        {SUBJECT_TABS.map((s) => {
          const a = activityFor(acts.data, s.key);
          const cur = s.key === subject;
          return (
            <button key={s.key} type="button" aria-current={cur ? 'true' : undefined} onClick={() => { setSubject(s.key); setStrand(null); }}
              className={`flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control border cursor-pointer text-text ${cur ? 'border-accent' : 'border-border bg-transparent'}`}
              style={cur ? { background: a ? `var(--tint-selected-${a.colour})` : 'var(--surface-raised)' } : undefined}>
              {a && <Swatch colour={a.colour} />}{s.title} / {s.board}{cur && <span className="sr-only"> (current)</span>}
            </button>
          );
        })}
      </nav>
      {subject === 'further-maths' && (
        <div role="radiogroup" aria-label="Strand" className="seg">
          {[null, ...STRANDS].map((s) => (
            <label key={s ?? 'all'}>
              <input type="radio" name="strand" checked={strand === s} onChange={() => setStrand(s)} />{s ?? 'All strands'}
            </label>
          ))}
        </div>
      )}

      {snap?.headerOk && papers.length > 0 && (
        <div className="flex flex-col gap-[var(--space-xs)]">
          <span className="text-text-muted text-[length:var(--size-caption)]">Paper scope</span>
          <div role="radiogroup" aria-label="Paper scope" className="seg">
            <label>
              <input type="radio" name="scope" checked={!scopeExam} onChange={() => setScopes({ ...scopes, [subject]: null })} />All papers
            </label>
            {papers.map((e) => (
              <label key={e.id}>
                <input type="radio" name="scope" disabled={!hasMapping(e.id)} checked={scopeExam?.id === e.id} onChange={() => setScopes({ ...scopes, [subject]: e.id })} />
                {e.paper} / {new Date(e.date + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}{!hasMapping(e.id) && ' · Topic mapping unavailable'}
              </label>
            ))}
          </div>
          {soon && <Button variant="link" className="self-start" onClick={() => setScopes({ ...scopes, [subject]: soon.id })}>Focus on {soon.paper} · {longDate(soon.date)}</Button>}
          {scoped && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{scoped.topics.length} topics mapped to this paper{scoped.unmapped ? ` · ${scoped.unmapped} unmapped topics are in All papers only` : ''}. <Button variant="link" onClick={() => setScopes({ ...scopes, [subject]: null })}>Clear scope</Button></p>}
        </div>
      )}

      {!snap ? (
        <Panel title={`${tab.title} / ${tab.board}`}><p className="m-0 text-text-muted">No saved copy of this tab yet. Choose “Read my Sheet”.</p></Panel>
      ) : !snap.headerOk ? (
        <Alert>{snap.warnings[0]} Euly won't guess at the columns, so this subject is unavailable until the headers match.</Alert>
      ) : (
        <>
          <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
            <Panel icon={<GraduationCap aria-hidden className="icon text-accent" />} className="order-1 xl:order-none" title={`${tab.title} / ${tab.board}${strand ? ` · ${strand}` : ''}`}>
              <div className="flex flex-wrap gap-[var(--space-xl)]">
                <div>
                  <p className="m-0 text-text-muted">Coverage{strand || scopeExam ? ' · Whole subject' : ''}</p>
                  <p className="m-0 clock text-[length:var(--size-page)]">{cov!.reviewed} <span className="text-[length:var(--size-body)] text-text-muted">of {cov!.total} reviewed</span></p>
                  {cov!.provisional && <p className="m-0 text-warning text-[length:var(--size-caption)]">Provisional: {cov!.total} imported · {cov!.expected} expected{cov!.unresolved ? ` · ${cov!.unresolved} to check` : ''}</p>}
                </div>
                <div>
                  <p className="m-0 text-text-muted">Study this learning day</p>
                  <p className="m-0 clock text-[length:var(--size-page)]">{studyMs === null ? '—' : duration(studyMs)}</p>
                  {!act && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">No Sanctuary activity named “{tab.title}”</p>}
                </div>
              </div>
            </Panel>
            <div className="order-3 xl:order-none"><ExamPanel subject={subject} today={today} /></div>
            <Panel icon={<ListOrdered aria-hidden className="icon text-accent" />} className="[&_li]:bg-surface-raised [&_li]:rounded-control [&_li]:p-[var(--space-md)] order-2 xl:order-none" title={`Revise next / ${scopeLabel}`}>
              <p className="sr-only">Days since review + 3 × (difficulty − 1). Difficulty 1 is strongest, 5 weakest.</p>
              {next.length === 0 ? (
                <p className="m-0 text-text-muted">{scoped ? <>No eligible topics for this paper. <Button variant="link" onClick={() => setScopes({ ...scopes, [subject]: null })}>Clear scope</Button></> : 'No revision priorities.'}</p>
              ) : (
                <ol className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
                  {next.map((r) => <RankedCard key={r.topic.id} r={r} today={today} onOpen={() => setOpen(r.topic)} />)}
                </ol>
              )}
            </Panel>
            <Panel className="order-4 xl:order-none" title="Topics">
              <div role="radiogroup" aria-label="Show" className="seg">
                {FILTERS.map((f) => (
                  <label key={f.id}>
                    <input type="radio" name="filter" checked={filter === f.id} onChange={() => setFilter(f.id)} />
                    {f.label} <span className="seg-count">({f.id === 'all' ? topics.length : topics.filter((t) => statusOf(t, today) === f.id).length})</span>
                  </label>
                ))}
              </div>
              {list.length === 0 ? <p className="m-0 text-text-muted">No topics in this list.</p> : <TopicList topics={list} today={today} onOpen={setOpen} />}
              {snap.warnings.length > 0 && <p className="m-0 text-warning text-[length:var(--size-caption)]">{snap.warnings.join(' ')}</p>}
            </Panel>
          </div>
          {toCheck.length > 0 && (
            <Panel title="Records to check" description="These rows are left out of Revise next until they are fixed in the Sheet.">
              <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
                {toCheck.map((t) => (
                  <li key={t.id} className="flex flex-wrap gap-x-[var(--space-md)] items-baseline">
                    <Button variant="link" onClick={() => setOpen(t)}>{t.ref} {t.name}</Button>
                    <span style={{ color: 'var(--warning)' }}>Check Sheet record</span>
                    <span className="text-text-muted">{checkReasons(t, today).join(' ')}</span>
                    <a href={sheetLink(sheetId, tab.sheetId, t.row)} target="_blank" rel="noreferrer">Open row {t.row}</a>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}
      <LinkedResources targetType="subject" targetId={tab.key} label={`${tab.title} / ${tab.board}`} />
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">
        Euly reads your tracker but doesn't change it yet. To record a review, use the Sheet. <a href={sheetLink(sheetId, tab.sheetId)} target="_blank" rel="noreferrer">Open {tab.tab} in Google Sheets</a>
      </p>
    </div>
  );
}

/** A Revise next card: the visible result has a screen-reader explanation. */
export function RankedCard({ r, today, onOpen }: { r: Ranked; today: string; onOpen?: () => void }) {
  const name = <><span className="text-text-muted">{r.topic.ref}</span> {r.topic.name}</>;
  return (
    <li className="rounded-control border border-border p-[var(--space-sm)] flex flex-col gap-[var(--space-xs)]">
      <div className="flex items-baseline gap-[var(--space-md)]">
        {onOpen ? <button type="button" className="flex-1 text-left bg-transparent border-0 p-0 text-text cursor-pointer hover:underline" onClick={onOpen}>{name}</button> : <span className="flex-1">{name}</span>}
        <span className={r.score === null ? 'text-text-muted text-[length:var(--size-caption)]' : 'clock'}>{r.score === null ? 'Reserved discovery' : `Priority ${r.score}`}</span>
      </div>
      {r.score === null ? (
        <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Never reviewed · Taught · Days: no prior review · Difficulty: {r.topic.difficulty ? `${r.topic.difficulty}/5` : 'unrated'} · Reserved slot · unscored</p>
      ) : (
        <>
          <p className="sr-only">{scoreSentence(r.topic, today)}</p>
          <p className="m-0 text-[length:var(--size-caption)]">{ageLine(r.topic, today)}</p>
        </>
      )}
    </li>
  );
}

function TopicList({ topics, today, onOpen }: { topics: Topic[]; today: string; onOpen: (t: Topic) => void }) {
  const sections = [...new Set(topics.map((t) => t.section))];
  return (
    <div className="flex flex-col gap-[var(--space-md)] max-h-[32rem] overflow-y-auto">
      {sections.map((sec) => (
        <section key={sec} aria-label={sec || 'Topics'}>
          {sec && <h3 className="text-[length:var(--size-body)] text-text-muted mb-[var(--space-xs)]">{sec}</h3>}
          <ul className="m-0 p-0 list-none flex flex-col">
            {topics.filter((t) => t.section === sec).map((t) => {
              const st = statusOf(t, today);
              return (
                <li key={t.id}>
                  <button type="button" onClick={() => onOpen(t)} className="w-full flex gap-[var(--space-sm)] items-baseline text-left bg-transparent border-0 text-text px-[var(--space-sm)] py-[var(--space-xs)] rounded-control hover:bg-surface-raised cursor-pointer">
                    <span className="text-text-muted w-14 shrink-0">{t.ref}</span>
                    <span className="flex-1">{t.name}</span>
                    <StatusText status={st} days={daysSince(t, today)} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function StatusText({ status, days }: { status: Status; days: number | null }) {
  const tone = status === 'overdue' ? 'var(--danger)' : status === 'stale' ? 'var(--warning)' : status === 'check' ? 'var(--warning)' : 'var(--text-muted)';
  const text = status === 'overdue' && days === 28 ? 'Due for review · 28d' : status === 'recent' || status === 'stale' || status === 'overdue' ? `${STATUS_LABEL[status]} · ${days}d` : STATUS_LABEL[status];
  return <span className="text-[length:var(--size-caption)] shrink-0" style={{ color: tone }}>{text}</span>;
}

function TopicDetail({ topic: t, teaching, today, fetchedAt, sheetId, sheetGid, subjectTitle, onBack, onWritten }: { topic: Topic; teaching: Teaching; today: string; fetchedAt: number; sheetId: string; sheetGid: number; subjectTitle: string; onBack: () => void; onWritten: () => Promise<void> }) {
  const st = statusOf(t, today);
  const sc = score(t, today);
  const reasons = st === 'check' ? checkReasons(t, today) : [];
  const teach = teaching[t.id];
  const [saved, setSaved] = useState<string | null>(null);
  const row = (k: string, v: string) => (<><dt className="text-text-muted">{k}</dt><dd className="m-0">{v}</dd></>);
  const diffText = t.difficulty === null ? 'Difficulty unrated (+0)' : `Difficulty ${t.difficulty}/5 (+${3 * (t.difficulty - 1)})`;
  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      <Button variant="link" className="self-start" onClick={onBack}>Back to {subjectTitle}</Button>
      <Panel title={`${t.ref} ${t.name}`} description={[...new Set([subjectTitle, t.strand, t.section].filter(Boolean))].join(' · ')}>
        <p className="m-0" style={st === 'check' ? { color: 'var(--warning)' } : undefined}>{ageLine(t, today)}</p>
        {reasons.length > 0 && <Alert tone="warning">Check Sheet record: {reasons.join(' ')} It is left out of Revise next and coverage counts it as unresolved.</Alert>}
        <dl className="grid grid-cols-[max-content_1fr] gap-x-[var(--space-lg)] gap-y-[var(--space-xs)] m-0">
          {row('Last reviewed', t.lastReviewed ? longDate(t.lastReviewed) : t.reviews === 0 ? 'Never' : 'Unknown')}
          {row('Days since (calendar days)', st === 'date-unknown' ? `Unknown${t.sheetDaysSince !== null ? ` (Sheet shows ${t.sheetDaysSince} as at ${when(fetchedAt)})` : ''}` : daysSince(t, today)?.toString() ?? (t.reviews === 0 ? 'No prior review' : 'Unknown'))}
          {row('Difficulty', t.difficulty === null ? 'Unrated' : `${t.difficulty}/5`)}
          {row('Reviews', t.reviews?.toString() ?? 'Unknown')}
          {row('Progress', t.progress || '—')}
          {row('Priority', sc !== null ? String(sc) : st === 'never' ? 'Unscored (never reviewed)' : st === 'date-unknown' ? 'Not scored: review date unknown' : 'Not scored')}
          {row('Source', `${subjectTitle} · row ${t.row}${t.ref ? ` · spec ref ${t.ref}` : ''} · synced ${when(fetchedAt)}`)}
        </dl>
        <p className="sr-only">{diffText}. {sc !== null && scoreSentence(t, today)}</p>
        <div>
          <p className="m-0 text-text-muted">Notes</p>
          <p className="m-0 whitespace-pre-wrap">{t.notes || 'No notes.'}</p>
        </div>
        {st === 'never' && (
          <fieldset className="border-0 p-0 m-0 flex flex-col gap-[var(--space-xs)]">
            <legend>Has this topic been taught?</legend>
            {!teach && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Teaching status unknown. Choose Taught to let it take the reserved discovery slot.</p>}
            <div role="radiogroup" className="flex gap-[var(--space-lg)]">
              {(['taught', 'not'] as const).map((v) => (
                <label key={v} className="flex items-center gap-[var(--space-xs)] cursor-pointer">
                  <input type="radio" name="teaching" checked={teach === v} onChange={async () => { await setTeaching(teaching, t.id, v); setSaved(v === 'taught' ? 'Saved on this device: taught.' : 'Saved on this device: not yet taught. It stays in Never reviewed.'); }} />
                  {v === 'taught' ? 'Taught' : 'Not yet taught'}
                </label>
              ))}
            </div>
            {saved && <p role="status" className="m-0 text-text-muted text-[length:var(--size-caption)]">{saved}</p>}
          </fieldset>
        )}
        <MarkReviewed topic={t} today={today} sheetId={sheetId} sheetGid={sheetGid} subjectTitle={subjectTitle} onWritten={onWritten} />
        <a className="inline-flex items-center gap-[var(--space-xs)]" href={sheetLink(sheetId, sheetGid, t.row)} target="_blank" rel="noreferrer">
          <ExternalLink aria-hidden className="icon icon-sm" />Open {subjectTitle} row {t.row} ({t.name}) in Google Sheets{st === 'check' ? ' to fix it' : ''}
        </a>
      </Panel>
    </div>
  );
}

type MarkState =
  | { k: 'idle' } | { k: 'busy'; text: string } | { k: 'error'; text: string }
  | { k: 'preview'; plan: Extract<ReviewPlan, { ok: true }>; tab: string; note?: string }
  | { k: 'done'; text: string } | { k: 'unconfirmed' };

/**
 * Mark reviewed (design/screens/academy.md): read the row as stored, show exactly what will change,
 * write only after Confirm, then read it back. Two cells at most: Last Reviewed and # of Reviews.
 */
function MarkReviewed({ topic: t, today, sheetId, sheetGid, subjectTitle, onWritten }: { topic: Topic; today: string; sheetId: string; sheetGid: number; subjectTitle: string; onWritten: () => Promise<void> }) {
  const [s, setS] = useState<MarkState>({ k: 'idle' });
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => { const f = () => setOnline(navigator.onLine); addEventListener('online', f); addEventListener('offline', f); return () => { removeEventListener('online', f); removeEventListener('offline', f); }; }, []);
  const heading = useRef<HTMLHeadingElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (s.k === 'preview') heading.current?.focus(); }, [s.k]);
  const st = statusOf(t, today);

  async function preview(note?: string) {
    setS({ k: 'busy', text: 'Checking the Sheet…' });
    try {
      const r = await readRowForWrite(sheetId, sheetGid, t.row);
      const plan = planReview(t, r.row, today);
      setS(plan.ok ? { k: 'preview', plan, tab: r.title, note } : { k: 'error', text: plan.reason });
    } catch (e) { setS({ k: 'error', text: (e as Error).message }); }
  }
  async function confirm(plan: Extract<ReviewPlan, { ok: true }>) {
    setS({ k: 'busy', text: 'Checking update…' });
    try {
      const r = await writeReview(sheetId, sheetGid, t.id, plan);
      if (!r.ok && r.reason === 'changed') return preview('The row changed in the Sheet since this preview. Here is what would change now.');
      if (!r.ok) return setS({ k: 'unconfirmed' });
      await onWritten();
      setS({ k: 'done', text: `Sheet updated: ${plan.changes.map((c) => `${c.label} ${c.after}`).join(', ')}.` });
    } catch (e) { setS({ k: 'error', text: `${(e as Error).message} Nothing is assumed written; Refresh to see the Sheet as it is.` }); }
  }

  if (st === 'check') return <p className="m-0 text-text-muted">Mark reviewed is unavailable until this row is fixed in the Sheet.</p>;
  if (!online) return <p className="m-0 text-text-muted">Reconnect to confirm a Sheet update.</p>;
  if (s.k === 'preview') {
    const { plan } = s;
    return (
      <section aria-labelledby="mr-h" className="rounded-control border border-accent p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
        <h3 id="mr-h" ref={heading} tabIndex={-1} className="m-0">Update your Sheet?</h3>
        {s.note && <Alert tone="warning">{s.note}</Alert>}
        <p className="m-0">{s.tab} · row {plan.row} · {t.ref} {t.name}</p>
        <p className="m-0">{plan.again ? `Already marked reviewed today. This records a second review on ${longDate(today)}.` : `Reviewed on ${longDate(today)}.`}</p>
        <table className="md-table">
          <thead><tr><th>Cell</th><th>Before</th><th>After</th></tr></thead>
          <tbody>{plan.changes.map((c) => <tr key={c.col}><td>{c.label}</td><td>{c.before}</td><td>{c.after}</td></tr>)}</tbody>
        </table>
        {plan.recalculated.length > 0 && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Recalculated by Sheet: {plan.recalculated.join(', ')}. Its formula is kept.</p>}
        <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Nothing else in the row changes: difficulty, progress, notes and headers are left as they are.</p>
        <div className="flex flex-wrap gap-[var(--space-sm)]">
          <Button variant="primary" onClick={() => confirm(plan)}>Confirm Sheet update</Button>
          <Button onClick={() => { setS({ k: 'idle' }); setTimeout(() => action.current?.focus()); }}>Cancel</Button>
        </div>
      </section>
    );
  }
  return (
    <div className="flex flex-col gap-[var(--space-xs)]">
      <div className="flex flex-wrap items-center gap-[var(--space-md)]">
        <Button ref={action} disabled={s.k === 'busy'} onClick={() => preview()}>{t.lastReviewed === today ? 'Mark reviewed again today' : 'Mark reviewed today'}</Button>
        {s.k === 'busy' && <span role="status" className="text-text-muted">{s.text}</span>}
      </div>
      {s.k === 'error' && <Alert>{s.text}</Alert>}
      {s.k === 'done' && <Alert tone="success">{s.text}</Alert>}
      {s.k === 'unconfirmed' && <Alert tone="warning">Euly sent the update but couldn’t see it in the Sheet afterwards. Open the row in Google Sheets to check before trying again. <Button variant="link" onClick={() => preview()}>Check again</Button></Alert>}
      {s.k === 'idle' && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Shows exactly what will change in {subjectTitle} before anything is written. The first time, Google asks for permission to update your Sheets.</p>}
    </div>
  );
}

function ConnectTracker() {
  const [link, setLink] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel icon={<Sheet aria-hidden className="icon text-accent" />} className="euly-view euly-night hud scene onboarding tracker-intro min-h-[24rem] [&_form]:text-left [&_form]:w-full [&_form]:max-w-[34rem] [&_p]:max-w-[65ch]" title="Connect your tracker" description="Euly reads your topic-tracker Sheet with read-only access. It keeps a copy on this PC so Academy works offline.">
      {nightSky}
      <svg aria-hidden="true" className="illustration temple" viewBox="0 0 400 300" fill="none">
        <path d="M0 300V275L51 268 98 220 176 209 263 220 324 255 400 266V300Z" fill="#080f24"/>
        <path d="M86 107 200 41 314 107Z" fill="#1a315c" stroke="#cdf7ff" strokeWidth="3"/>
        <path d="M104 100 200 47 296 100Z" fill="#0a1935"/>
        <g fill="#0a132d" stroke="#80c9ee" strokeWidth="1.6">
          <path d="M106 115H122V216H106ZM141 115H157V216H141ZM176 115H192V216H176ZM208 115H224V216H208ZM243 115H259V216H243ZM278 115H294V216H278Z"/>
          <path d="M91 107H309V119H91ZM95 214H305V224H95ZM82 224H318V234H82ZM69 234H331V244H69Z"/>
        </g>
        <path d="M200 57 204 71 218 76 204 81 200 95 196 81 182 76 196 71Z" fill="#abecff"/>
      </svg>
      <form className="flex flex-col gap-[var(--space-md)]" onSubmit={async (e) => {
        e.preventDefault();
        const id = spreadsheetIdFrom(link);
        if (!id) return setErr('Paste the full link to your Google Sheet.');
        await setMeta('academy.sheet', id);
      }}>
        <Field label="Google Sheet link" error={err}>
          <input className={inputClass} value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" />
        </Field>
        <Button variant="primary" type="submit" className="self-start">Save link</Button>
      </form>
    </Panel>
  );
}

function ExamPanel({ subject, today }: { subject: string; today: string }) {
  useEffect(() => { void seedExams(); }, []);
  const exams = useLive(listExams);
  const [editing, setEditing] = useState<Exam | null>(null);
  const mine = (exams.data ?? []).filter((e) => e.subject === subject);
  return (
    <Panel icon={<CalendarDays aria-hidden className="icon text-accent" />} title="Exam papers" description="Summer 2027 papers you gave. Check them against your statement of entry." actions={!editing && (
      <Button onClick={() => { const tab = SUBJECT_TABS.find((s) => s.key === subject)!; setEditing({ id: newId(), subject, board: tab.board, paper: '', code: '', date: today, session: 'PM', minutes: 90 }); }}>Add paper</Button>
    )}>
      {editing ? <ExamForm exam={editing} onDone={() => setEditing(null)} /> : mine.length === 0 ? <p className="m-0 text-text-muted">No exam date recorded.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
          {mine.map((e) => (
            <li key={e.id} className="flex flex-wrap items-baseline gap-x-[var(--space-md)]">
              <span className="flex-1">{e.paper} <span className="text-text-muted">{e.code}</span></span>
              <span className="text-text-muted">{longDate(e.date)} {e.session}</span>
              <span className="clock min-w-20 text-right">{countdown(e.date, today)}</span>
              <Button variant="link" aria-label={`Edit ${e.paper}`} onClick={() => setEditing(e)}>Edit</Button>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function ExamForm({ exam, onDone }: { exam: Exam; onDone: () => void }) {
  const [e, setE] = useState(exam);
  const [err, setErr] = useState<string | null>(null);
  const set = <K extends keyof Exam>(k: K, v: Exam[K]) => setE((x) => ({ ...x, [k]: v }));
  return (
    <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (ev) => {
      ev.preventDefault();
      if (!e.paper.trim()) return setErr('Enter the paper name.');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) return setErr('Choose a date.');
      try { await saveExam({ ...e, paper: e.paper.trim(), code: e.code.trim() }); onDone(); } catch (x) { setErr((x as Error).message); }
    }}>
      <Field label="Paper" error={err}><input className={inputClass} value={e.paper} onChange={(x) => set('paper', x.target.value)} autoFocus /></Field>
      <div className="grid grid-cols-2 gap-[var(--space-sm)]">
        <Field label="Code"><input className={inputClass} value={e.code} onChange={(x) => set('code', x.target.value)} /></Field>
        <Field label="Date"><input type="date" className={inputClass} value={e.date} onChange={(x) => set('date', x.target.value)} /></Field>
        <Field label="Session">
          <select className={inputClass} value={e.session} onChange={(x) => set('session', x.target.value as 'AM' | 'PM')}><option>AM</option><option>PM</option></select>
        </Field>
        <Field label="Minutes"><input className={inputClass} inputMode="numeric" value={e.minutes} onChange={(x) => set('minutes', Number(x.target.value.replace(/\D/g, '')) || 0)} /></Field>
      </div>
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button variant="primary" type="submit">Save</Button>
        <Button onClick={onDone}>Cancel</Button>
        {exam.paper && <Button className="ml-auto" onClick={async () => { await deleteExam(exam.id); onDone(); }}>Delete paper</Button>}
      </div>
    </form>
  );
}
