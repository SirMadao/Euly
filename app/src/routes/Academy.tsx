import { useEffect, useMemo, useState } from 'react';
import {
  SUBJECT_TABS, STATUS_LABEL, countdown, coverage, daysSince, focusSpans, focusTotals, learningDayStart, londonDate,
  nextLearningDayStart, parseTab, rank, reviseNext, statusOf, newId, type Exam, type Status, type Topic
} from '@euly/shared';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { deleteExam, getMeta, listActivities, listExams, listSnapshots, saveExam, saveSnapshots, seedExams, sessionsBetween, setMeta, type Activity } from '../db/repo';
import { readTracker, spreadsheetIdFrom } from '../google/sheets';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, Swatch, inputClass } from '../ui/kit';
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

/** Parsed tracker from the local snapshot, shared with Cockpit. */
export function useTracker() {
  const snaps = useLive(listSnapshots);
  const sheet = useLive(() => getMeta('academy.sheet'));
  const taughtRaw = useLive(() => getMeta('academy.taught'));
  const parsed = useMemo(() => (snaps.data ?? []).map((s) => ({ ...s, ...parseTab(s.subject, s.rows) })), [snaps.data]);
  // Topics Dan has marked as taught in class: only these can take the never-reviewed slot.
  const taught = useMemo(() => new Set<string>(taughtRaw.data ? (JSON.parse(taughtRaw.data) as string[]) : []), [taughtRaw.data]);
  return { parsed, taught, sheetId: sheet.data ?? null, loaded: snaps.data !== undefined && sheet.data !== undefined };
}

export function Academy() {
  const now = useNow(60000);
  const today = londonDate(now);
  const { parsed, taught, sheetId, loaded } = useTracker();
  const acts = useLive(() => listActivities());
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

  async function refresh() {
    if (!sheetId) return;
    setSync({ busy: true, error: null, done: null });
    try {
      const tabs = await readTracker(sheetId);
      const fetchedAt = Date.now();
      await saveSnapshots(tabs.flatMap((t) => ('rows' in t ? [{ subject: t.subject, fetchedAt, rows: t.rows }] : [])));
      const missing = tabs.filter((t) => 'missing' in t).map((t) => SUBJECT_TABS.find((s) => s.key === t.subject)!.tab);
      setSync({ busy: false, error: missing.length ? `Tab not found: ${missing.join(', ')}. Other tabs updated.` : null, done: 'Sheet read. Nothing was changed in your Sheet.' });
    } catch (e) {
      setSync({ busy: false, error: (e as Error).message, done: null });
    }
  }

  if (!loaded) return <p className="text-text-muted">Loading…</p>;
  if (!sheetId) return <ConnectTracker />;
  if (open) return <TopicDetail topic={open} taught={taught} today={today} sheetId={sheetId} sheetGid={tab.sheetId} subjectTitle={`${tab.title} / ${tab.board}`} onBack={() => setOpen(null)} />;

  const fetchedAt = snap?.fetchedAt ?? Math.max(0, ...parsed.map((p) => p.fetchedAt));
  const list = topics.filter((t) => filter === 'all' || statusOf(t, today) === filter);
  const next = reviseNext(topics, today, 5, undefined, taught);

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      <div className="flex flex-wrap items-center gap-[var(--space-md)] justify-between">
        <p role="status" className="m-0 text-text-muted">
          {sync.busy ? 'Reading your Sheet…' : fetchedAt ? `Saved copy · last synced ${when(fetchedAt)}` : 'Not synced yet'}
        </p>
        <Button icon={<RefreshCw aria-hidden className="icon icon-sm" />} disabled={sync.busy} onClick={refresh}>{fetchedAt ? 'Refresh' : 'Read my Sheet'}</Button>
      </div>
      {sync.error && <Alert>{sync.error}</Alert>}
      {sync.done && !sync.error && <Alert tone="success">{sync.done}</Alert>}

      <nav aria-label="Subjects" className="flex flex-wrap gap-[var(--space-sm)]">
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
        <div role="group" aria-label="Strand" className="flex flex-wrap gap-[var(--space-md)]">
          {[null, ...STRANDS].map((s) => (
            <label key={s ?? 'all'} className="flex items-center gap-[var(--space-xs)] cursor-pointer">
              <input type="radio" name="strand" checked={strand === s} onChange={() => setStrand(s)} />{s ?? 'All strands'}
            </label>
          ))}
        </div>
      )}

      {!snap ? (
        <Panel title={`${tab.title} / ${tab.board}`}><p className="m-0 text-text-muted">No saved copy of this tab yet. Choose “Read my Sheet”.</p></Panel>
      ) : !snap.headerOk ? (
        <Alert>{snap.warnings[0]} Euly won't guess at the columns, so this subject is unavailable until the headers match.</Alert>
      ) : (
        <>
          <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
            <Panel title={`${tab.title} / ${tab.board}${strand ? ` · ${strand}` : ''}`}>
              <div className="flex flex-wrap gap-[var(--space-xl)]">
                <div>
                  <p className="m-0 text-text-muted">Coverage{strand ? ' (whole subject)' : ''}</p>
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
            <ExamPanel subject={subject} today={today} />
          </div>
          <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
            <Panel title="Revise next" description="Days since review + 3 × (difficulty − 1). One place is kept for a never-reviewed topic you have marked as taught.">
              {next.length === 0 ? <p className="m-0 text-text-muted">No revision priorities.</p> : (
                <ol className="m-0 pl-[var(--space-lg)] flex flex-col gap-[var(--space-sm)]">
                  {next.map((r) => (
                    <li key={r.topic.id}>
                      <button type="button" className="text-left bg-transparent border-0 p-0 text-text cursor-pointer hover:underline" onClick={() => setOpen(r.topic)}>
                        <span className="text-text-muted">{r.topic.ref}</span> {r.topic.name}
                      </button>
                      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{r.reason}</p>
                    </li>
                  ))}
                </ol>
              )}
            </Panel>
            <Panel title="Topics">
              <div role="radiogroup" aria-label="Show" className="flex flex-wrap gap-[var(--space-md)]">
                {FILTERS.map((f) => (
                  <label key={f.id} className="flex items-center gap-[var(--space-xs)] cursor-pointer">
                    <input type="radio" name="filter" checked={filter === f.id} onChange={() => setFilter(f.id)} />
                    {f.label} <span className="text-text-muted">({f.id === 'all' ? topics.length : topics.filter((t) => statusOf(t, today) === f.id).length})</span>
                  </label>
                ))}
              </div>
              {list.length === 0 ? <p className="m-0 text-text-muted">No topics in this list.</p> : <TopicList topics={list} today={today} onOpen={setOpen} />}
              {snap.warnings.length > 0 && <p className="m-0 text-warning text-[length:var(--size-caption)]">{snap.warnings.join(' ')}</p>}
            </Panel>
          </div>
        </>
      )}
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">
        Euly reads your tracker but doesn't change it yet. To record a review, use the Sheet. <a href={sheetLink(sheetId, tab.sheetId)} target="_blank" rel="noreferrer">Open {tab.tab} in Google Sheets</a>
      </p>
    </div>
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
  const text = status === 'recent' || status === 'stale' || status === 'overdue' ? `${STATUS_LABEL[status]} · ${days}d` : STATUS_LABEL[status];
  return <span className="text-[length:var(--size-caption)] shrink-0" style={{ color: tone }}>{text}</span>;
}

function TopicDetail({ topic: t, taught, today, sheetId, sheetGid, subjectTitle, onBack }: { topic: Topic; taught: ReadonlySet<string>; today: string; sheetId: string; sheetGid: number; subjectTitle: string; onBack: () => void }) {
  const st = statusOf(t, today);
  const [r] = rank([t], today);
  const row = (k: string, v: string) => (<><dt className="text-text-muted">{k}</dt><dd className="m-0">{v}</dd></>);
  return (
    <div className="flex flex-col gap-[var(--space-lg)]">
      <Button variant="link" className="self-start" onClick={onBack}>Back to {subjectTitle}</Button>
      <Panel title={`${t.ref} ${t.name}`} description={[...new Set([subjectTitle, t.strand, t.section].filter(Boolean))].join(' · ')}>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-[var(--space-lg)] gap-y-[var(--space-xs)] m-0">
          {row('Status', STATUS_LABEL[st])}
          {row('Last reviewed', t.lastReviewed ? longDate(t.lastReviewed) : t.reviews === 0 ? 'Never' : 'Unknown')}
          {row('Days since (calendar days)', daysSince(t, today)?.toString() ?? 'Unknown')}
          {row('Difficulty (1 strongest, 5 weakest)', t.difficulty?.toString() ?? 'Unknown')}
          {row('Reviews', t.reviews?.toString() ?? 'Unknown')}
          {row('Progress', t.progress || '—')}
          {row('Priority score', r ? `${r.score} (${r.reason})` : '—')}
        </dl>
        <div>
          <p className="m-0 text-text-muted">Notes</p>
          <p className="m-0 whitespace-pre-wrap">{t.notes || 'No notes.'}</p>
        </div>
        {st === 'check' && <Alert tone="warning">Check this row in the Sheet: {t.problems.length ? t.problems.join(' ') : t.lastReviewed && daysSince(t, today)! < 0 ? 'The review date is in the future.' : 'The review date, count and Days Since disagree.'}</Alert>}
        {st === 'never' && (
          <label className="flex items-center gap-[var(--space-xs)]">
            <input type="checkbox" checked={taught.has(t.id)} onChange={async (e) => { const next = new Set(taught); if (e.target.checked) next.add(t.id); else next.delete(t.id); await setMeta('academy.taught', JSON.stringify([...next])); }} />
            Taught in class, so it can be suggested as a never-reviewed topic
          </label>
        )}
        <a className="inline-flex items-center gap-[var(--space-xs)]" href={sheetLink(sheetId, sheetGid, t.row)} target="_blank" rel="noreferrer">
          <ExternalLink aria-hidden className="icon icon-sm" />Open row {t.row} in Google Sheets to mark it reviewed
        </a>
      </Panel>
    </div>
  );
}

function ConnectTracker() {
  const [link, setLink] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel title="Connect your tracker" description="Euly reads your topic-tracker Sheet with read-only access. It keeps a copy on this PC so Academy works offline.">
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
    <Panel title="Exam papers" description="Summer 2027 papers you gave. Check them against your statement of entry." actions={!editing && (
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
