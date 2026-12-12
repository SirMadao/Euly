import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ROADMAPS, SKILL_LABEL, TEMPLATES, allSkills, reviewRoadmap, roadmapMissing, type Template, criterionMet, criterionProgress, loopedSkills, takeQualifies, threshold, focusSpans, focusTotals, learningDayStart, londonDate, newId,
  nextLearningDayStart, skillStatuses, validateDef, type Criterion, type Skill, type StudioDef
} from '@euly/shared';
import { ChartColumn, NotebookPen, Play } from 'lucide-react';
import {
  addEvidence, addMeasurement, createStudio, deleteStudio, setActivityArchived, duplicateStudio, listActivities, listMeasurements, listStudios, practiceLog, sessionsBetween,
  studioEvidence, listDefs, usedInStudio, getMeta, setMeta, type EvidenceRow, type Studio
} from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, Swatch, activeCard, inputClass } from '../ui/kit';
import { duration, time } from '../ui/format';
import { SUBJECT_COLOURS, type SubjectColour } from '../styles/subjects';
import { useSession } from './Sanctuary';
import { gameOn } from '../db/repo';
import { LinkedResources } from './Athena';
import { DefinitionEditor, EvidenceLine, Roadmap, criterionSummary } from './ForgeEditor';
import { StudioSpace, studioHref, useStudioView } from './Studio';


const longDate = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function Forge() {
  const studios = useLive(listStudios);
  const { studioId } = useStudioView();
  const [creating, setCreating] = useState(false);
  if (!studios.data) return <p className="text-text-muted">Loading…</p>;
  const list = studios.data;
  const studio = list.find((s) => s.id === studioId) ?? list[0] ?? null;
  return (
    <div className="euly-view euly-night hud forge-view flex flex-col gap-[var(--space-xl)]">
      <nav aria-label="Studios" className="panel rounded-panel border border-surface-raised bg-surface p-[var(--space-lg)] xl:p-[var(--space-xl)] flex flex-wrap gap-[var(--space-sm)]">
        {list.map((s) => {
          const cur = !creating && s.id === studio?.id;
          return (
            <a key={s.id} href={studioHref(s.id)} aria-current={cur ? 'true' : undefined} onClick={() => setCreating(false)}
              className={`inline-flex items-center min-h-[var(--layout-target)] px-[var(--space-md)] rounded-control border no-underline text-text ${cur ? 'border-accent bg-surface-raised' : 'border-border bg-transparent'}`}>
              {s.name}{cur && <span className="sr-only"> (current)</span>}
            </a>
          );
        })}
        <Button variant={list.length ? 'secondary' : 'primary'} onClick={() => setCreating(true)}>Create studio</Button>
      </nav>
      {creating || !studio ? (
        <CreateStudio existing={list} onDone={(id) => { setCreating(false); if (id) location.hash = studioHref(id); }} canCancel={list.length > 0 || creating} />
      ) : (
        <StudioHome key={studio.id} studio={studio} />
      )}
    </div>
  );
}

// ---------------- studio home ----------------

function StudioHome({ studio }: { studio: Studio }) {
  const [mode, setMode] = useState<'home' | 'edit' | 'roadmap' | 'duplicate' | { version: number }>('home');
  const [notice, setNotice] = useState<string | null>(null);
  const roadmap = roadmapFor(studio);
  const used = useLive(() => usedInStudio(studio.id), [studio.id, studio.defVersion]);
  // The roadmap draft is made once, when Dan opens it: a version published elsewhere meanwhile must
  // not silently replace the draft he is reviewing (the editor reports the conflict instead).
  const [roadmapDraft, setRoadmapDraft] = useState<{ def: StudioDef; name: string; notes: string[] } | null>(null);
  useEffect(() => {
    if (mode !== 'roadmap') setRoadmapDraft(null);
    else if (!roadmapDraft && roadmap && used.data) setRoadmapDraft({ ...reviewRoadmap(studio.def, roadmap.def, used.data), name: roadmap.name });
  }, [mode, roadmapDraft, roadmap, used.data, studio.def]);
  if (mode === 'edit') return <DefinitionEditor studio={studio} onDone={(m) => { setMode('home'); setNotice(m); }} />;
  if (mode === 'roadmap' && roadmapDraft) {
    return <DefinitionEditor studio={studio} initial={roadmapDraft.def} notes={roadmapDraft.notes} onDone={(m) => { setMode('home'); setNotice(m); }}
      intro={`This draft brings in the full ${roadmapDraft.name} roadmap. Your pages, notes, sessions and evidence are not touched. Your own skills and wording are kept, and so are skills and measurements you have recorded anything against. Check the changes, then publish.`} />;
  }
  if (mode === 'duplicate') return <DuplicateStudio studio={studio} onDone={() => setMode('home')} />;
  if (typeof mode === 'object') return <PreviousVersion studio={studio} version={mode.version} onBack={() => setMode('home')} />;
  return <StudioSpace studio={studio} header={<StudioHeader studio={studio} notice={notice} onMode={setMode} roadmap={roadmap} />} home={<StudioMain studio={studio} />} />;
}

/** The piano or chess roadmap a studio follows: by its template, or by name for one started blank. */
function roadmapFor(s: Studio): Template | null {
  // Software development is a template, but a studio made from its earlier, thinner version is offered the full roadmap too.
  return [...ROADMAPS, ...TEMPLATES.filter((t) => t.id === 'software')].find((r) => r.id === s.template) ?? ROADMAPS.find((r) => r.name.toLowerCase() === s.name.trim().toLowerCase() && !TEMPLATES.some((t) => t.id === s.template && t.id !== 'blank')) ?? null;
}

/** A short fingerprint of a roadmap's content (not just its counts). */
function roadmapRevision(r: Template): string {
  let h = 0;
  for (const ch of JSON.stringify(r.def)) h = (Math.imul(h, 31) + ch.charCodeAt(0)) | 0;
  return `${r.id}:${(h >>> 0).toString(36)}`;
}

/** Offers the studio's roadmap while parts of it are missing, until applied or dismissed. */
function RoadmapOffer({ studio, roadmap, onReview }: { studio: Studio; roadmap: Template; onReview: () => void }) {
  const key = `forge.roadmap.dismissed.${studio.id}`;
  const missing = roadmapMissing(studio.def, roadmap.def);
  const dismissed = useLive(() => getMeta(key), [key]);
  // Dismissal holds for this revision of the roadmap only: any change to its content brings it back.
  const stamp = roadmapRevision(roadmap);
  if (!missing || dismissed.data === undefined || dismissed.data === stamp) return null;
  return (
    <Alert tone="warning">
      <p className="m-0">The full {roadmap.name} roadmap is ready for this studio: {roadmap.def.stages.length} stages and {allSkills(roadmap.def).length} skills, each with its own test.</p>
      <div className="flex flex-wrap gap-[var(--space-sm)] mt-[var(--space-sm)]">
        <Button variant="primary" onClick={onReview}>Review and apply</Button>
        <Button onClick={() => void setMeta(key, stamp)}>Not now</Button>
      </div>
    </Alert>
  );
}

function StudioHeader({ studio, notice, onMode, roadmap }: { studio: Studio; notice: string | null; onMode: (m: 'edit' | 'roadmap' | 'duplicate' | { version: number }) => void; roadmap: Template | null }) {
  const now = useNow(1000);
  const acts = useLive(() => listActivities(true));
  const activity = acts.data?.find((a) => a.id === studio.activityId) ?? null;
  const ev = useLive(() => listDefs(studio.id).then((versions) => ({ versions })), [studio.id, studio.defVersion]);
  const { session, state } = useSession(now);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [studio.id]);
  const running = state.kind !== 'idle' && state.kind !== 'complete';
  const here = running && session?.activityId === studio.activityId;

  const [deleting, setDeleting] = useState(false);
  const [alsoArchive, setAlsoArchive] = useState(true);

  function practise() {
    if (studio.activityId) sessionStorage.setItem('euly-preselect', studio.activityId);
    location.hash = '#/sanctuary';
  }

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      <div className="flex flex-wrap items-center gap-[var(--space-md)] justify-between">
        <div>
          <h2 ref={heading} tabIndex={-1} className="flex items-center gap-[var(--space-sm)]">{activity && <Swatch colour={activity.colour} />}{studio.name}</h2>
          <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Definition version {studio.defVersion}</p>
        </div>
        <div className="flex flex-wrap gap-[var(--space-sm)]">
          <Button onClick={() => onMode('edit')}>Edit definition</Button>
          {roadmap && roadmapMissing(studio.def, roadmap.def) > 0 && <Button onClick={() => onMode('roadmap')}>Review roadmap</Button>}
          <Button onClick={() => onMode('duplicate')}>Duplicate studio</Button>
          <Button disabled={here} title={here ? 'Finish the running session first' : undefined} onClick={() => setDeleting(true)}>Delete studio</Button>
          {(ev.data?.versions.length ?? 0) > 1 && (
            <select aria-label="View previous version" className={inputClass} value="" onChange={(e) => e.target.value && onMode({ version: Number(e.target.value) })}>
              <option value="">View previous version…</option>
              {ev.data!.versions.filter((v) => v.version !== studio.defVersion).map((v) => <option key={v.version} value={v.version}>Version {v.version} · {new Date(v.createdAt).toLocaleDateString('en-GB')}</option>)}
            </select>
          )}
        </div>
        {running && !here ? (
          <a href="#/sanctuary" className="btn-link">Another activity is running · Open current session</a>
        ) : (
          <Button variant="primary" icon={<Play aria-hidden className="icon icon-sm" />} onClick={practise}>{here ? 'Open session' : 'Practise'}</Button>
        )}
      </div>
      {notice && <Alert tone="success">{notice}</Alert>}
      {roadmap && <RoadmapOffer studio={studio} roadmap={roadmap} onReview={() => onMode('roadmap')} />}
      {deleting && (
        <div role="alertdialog" aria-label={`Delete ${studio.name}`} className="rounded-control border border-border p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
          <p className="m-0">Delete {studio.name}? It leaves Forge with its pages, skills, evidence and measurements, and Athena links to it are removed. Practice time already recorded stays in Sanctuary, Observatory and your XP.</p>
          {activity && !activity.archived && (
            <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]">
              <input type="checkbox" checked={alsoArchive} onChange={(e) => setAlsoArchive(e.target.checked)} />
              Also archive its practice activity, {activity.name}, in Sanctuary
            </label>
          )}
          <span className="flex flex-wrap gap-[var(--space-sm)]">
            <Button variant="primary" onClick={async () => {
              await deleteStudio(studio.id);
              if (alsoArchive && activity && !activity.archived) await setActivityArchived(activity.id, true);
              location.hash = '#/forge';
            }}>Delete studio</Button>
            <Button onClick={() => setDeleting(false)}>Cancel</Button>
          </span>
        </div>
      )}
    </div>
  );
}

function StudioMain({ studio }: { studio: Studio }) {
  const now = useNow(1000);
  const today = londonDate(now);
  const acts = useLive(() => listActivities(true));
  const activity = acts.data?.find((a) => a.id === studio.activityId) ?? null;
  const ev = useLive(() => studioEvidence(studio), [studio.id, studio.defVersion]);
  const evidence = { data: ev.data?.current };
  const measurements = useLive(() => listMeasurements(studio.id), [studio.id]);
  const log = useLive(() => (studio.activityId ? practiceLog(studio.activityId) : Promise.resolve([])), [studio.activityId]);
  const dayStart = learningDayStart(now);
  const todays = useLive(() => sessionsBetween(dayStart, nextLearningDayStart(dayStart)), [dayStart]);
  const { session, state } = useSession(now);
  const game = useLive(gameOn);

  const statuses = useMemo(() => skillStatuses(studio.def, evidence.data ?? []), [studio.def, evidence.data]);
  const practiceToday = useMemo(() => {
    if (!todays.data || !studio.activityId) return null;
    return focusTotals(focusSpans(todays.data.intervals, dayStart, nextLearningDayStart(dayStart), now)).byActivity[studio.activityId] ?? 0;
  }, [todays.data, studio.activityId, dayStart, now]);
  const running = state.kind !== 'idle' && state.kind !== 'complete';
  const here = running && session?.activityId === studio.activityId;

  function practise() {
    if (studio.activityId) sessionStorage.setItem('euly-preselect', studio.activityId);
    location.hash = '#/sanctuary';
  }

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-3">
        <Panel title="Skill roadmap" className="xl:col-span-2">
          <ol className="m-0 p-0 list-none flex flex-col gap-[var(--space-lg)]">
            {studio.def.stages.map((st, i) => (
              <li key={st.key}>
                <h3 className="text-[length:var(--size-body)] text-text-muted mb-[var(--space-sm)]">Stage {i + 1} · {st.name}</h3>
                {st.skills.length === 0 ? <p className="m-0 text-text-muted">No skills in this stage yet.</p> : (
                  <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
                    {st.skills.map((sk) => <SkillRow key={sk.key} studio={studio} skill={sk} status={statuses.get(sk.key)!} statuses={statuses} evidence={evidence.data ?? []} all={ev.data?.all ?? []} versions={ev.data?.versions ?? []} today={today} />)}
                  </ul>
                )}
              </li>
            ))}
          </ol>
        </Panel>
        <div className="flex flex-col gap-[var(--space-xl)]">
          <Panel title="Effort this learning day" style={here && state.kind === 'focusing' && activity ? activeCard(activity.colour) : undefined}>
            <div><p className="m-0 text-text-muted">Practice</p><p className="m-0 clock text-[length:var(--size-page)]">{practiceToday === null ? '—' : duration(practiceToday)}</p></div>
            {game.data !== false && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Studio XP unavailable: XP is earned across all activities and isn't split by studio yet.</p>}
            {here && <p className="m-0">{state.kind === 'focusing' ? 'Focusing now' : 'On a break'} · <a href="#/sanctuary">Sanctuary</a></p>}
          </Panel>
          <Panel icon={<NotebookPen aria-hidden className="icon text-accent" />} title="Practice log">
            {!log.data?.length ? <p className="m-0 text-text-muted">No practice recorded.</p> : (
              <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
                {log.data.map((s) => (
                  <li key={s.sessionId} className="flex flex-wrap gap-x-[var(--space-sm)]">
                    <span>{new Date(s.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })} {time(s.at)}</span>
                    <span className="clock">{duration(s.creditedMs)}</span>
                    {s.breakMs > 0 && <span className="text-text-muted">· break {duration(s.breakMs)} (not counted)</span>}
                    {s.running && <span className="text-text-muted">· running</span>}
                  </li>
                ))}
              </ul>
            )}
            <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Credited time for this activity, including minutes moved here; overlapping time is counted once, as in Sanctuary.</p>
          </Panel>
        </div>
      </div>
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-3">
        <Measurements studio={studio} list={measurements.data ?? []} today={today} />
        <LinkedResources targetType="studio" targetId={studio.id} label={studio.name} />
        <Panel title="Milestones and achievements"><p className="m-0 text-text-muted">No milestones yet.</p></Panel>
      </div>
    </div>
  );
}

function SkillRow({ studio, skill, status, statuses, evidence, all, versions, today }: { studio: Studio; skill: Skill; status: 'blocked' | 'ready' | 'demonstrated'; statuses: Map<string, string>; evidence: EvidenceRow[]; all: EvidenceRow[]; versions: Parameters<typeof EvidenceLine>[0]['versions']; today: string }) {
  const [open, setOpen] = useState(false);
  const [recording, setRecording] = useState<Criterion | null>(null);
  const byKey = new Map(allSkills(studio.def).map((s) => [s.key, s]));
  const unmet = skill.requires.filter((r) => statuses.get(r) !== 'demonstrated');
  const tone = status === 'demonstrated' ? 'var(--success)' : status === 'ready' ? 'var(--accent)' : 'var(--text-muted)';
  return (
    <li className="rounded-control border border-border p-[var(--space-md)] flex flex-col gap-[var(--space-sm)]">
      <div className="flex flex-wrap items-baseline gap-x-[var(--space-md)]">
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex-1 text-left bg-transparent border-0 px-0 min-h-[var(--layout-target)] text-text cursor-pointer font-[number:var(--weight-medium)]">{skill.name}</button>
        <span className="text-[length:var(--size-caption)]" style={{ color: tone }}>{SKILL_LABEL[status]}</span>
      </div>
      {status === 'blocked' && (
        <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Requires: {unmet.map((r) => byKey.get(r)?.name ?? r).join(', ')}</p>
      )}
      {open && (
        <ul className="m-0 pl-[var(--space-lg)] flex flex-col gap-[var(--space-sm)]">
          {skill.criteria.length === 0 && <li className="text-text-muted">No criteria yet, so this skill can't be demonstrated.</li>}
          {skill.criteria.map((c) => {
            const p = criterionProgress(c, skill.key, evidence);
            const counting = new Set(evidence.map((e) => e.id));
            const records = all.filter((e) => e.skill === skill.key && e.criterion === c.key);
            return (
              <li key={c.key} className="flex flex-col gap-[var(--space-xs)]">
                <span><span className="text-text-muted">Criterion:</span> {c.text}</span>
                <span className="text-text-muted text-[length:var(--size-caption)]">{criterionSummary(c, studio.def)} · Expected evidence: {c.evidence}{c.judge ? ` · Judge: ${c.judge}` : ''}</span>
                <span className="text-[length:var(--size-caption)]" style={{ color: p.have >= p.need ? 'var(--success)' : undefined }}>{p.have} of {p.need} qualifying take{p.need === 1 ? '' : 's'}</span>
                {records.length === 0 ? <span className="text-text-muted">No evidence yet.</span> : records.map((e) => {
                  const q = counting.has(e.id) ? takeQualifies(c, e) : null;
                  return (
                    <span key={e.id} className="text-[length:var(--size-caption)]">
                      <EvidenceLine e={e} versions={versions} />{e.reference && <> · <a href={/^https?:\/\//.test(e.reference) ? e.reference : undefined} target="_blank" rel="noreferrer">{e.reference}</a></>}
                      {e.selfAssessed && ' · Self-assessed'}
                      {q === null ? <span className="text-text-muted"> · Kept under version {e.defVersion}; not counted for this version</span> : q.ok ? <span style={{ color: 'var(--success)' }}> · Qualifies</span> : <span className="text-text-muted"> · {q.reason}</span>}
                    </span>
                  );
                })}
                {recording?.key === c.key ? (
                  <EvidenceForm studio={studio} skill={skill} criterion={c} today={today} onDone={() => setRecording(null)} />
                ) : status !== 'blocked' && <Button variant="link" className="self-start" onClick={() => setRecording(c)}>Record evidence</Button>}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
}

function EvidenceForm({ studio, skill, criterion, today, onDone }: { studio: Studio; skill: Skill; criterion: Criterion; today: string; onDone: () => void }) {
  const [id] = useState(newId);
  // The studio and version the form was opened for: saving checks they are still current.
  const [opened] = useState(() => ({ id: studio.id, defVersion: studio.defVersion }));
  const measure = criterion.measure ? studio.def.measures.find((m) => m.key === criterion.measure!.key) : undefined;
  const [date, setDate] = useState(today);
  const [note, setNote] = useState('');
  const [reference, setReference] = useState('');
  const [value, setValue] = useState('');
  const [self, setSelf] = useState(true);
  const [quality, setQuality] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const t = threshold(criterion);
  return (
    <form className="flex flex-col gap-[var(--space-sm)] rounded-control bg-canvas p-[var(--space-md)]" onSubmit={async (e) => {
      e.preventDefault();
      if (!note.trim() && !reference.trim()) return setErr('Describe what you demonstrated or link to it.');
      if (measure && !/^\d+(\.\d+)?$/.test(value)) return setErr(`Enter the ${measure.name.toLowerCase()} in ${measure.unit}.`);
      if (date > today) return setErr('The date can’t be in the future.');
      try {
        await addEvidence(id, opened, { skill: skill.key, criterion: criterion.key, observedOn: date, note, reference, selfAssessed: self, value: measure ? Number(value) : null, measureKey: measure?.key ?? null, qualityOk: criterion.quality ? quality : null });
        onDone();
      } catch (x) { setErr(`Not saved: ${(x as Error).message}. Your entry is still here.`); }
    }}>
      <Field label="What you demonstrated" error={err}><textarea rows={2} className={`${inputClass} py-[var(--space-sm)]`} value={note} onChange={(e) => setNote(e.target.value)} autoFocus /></Field>
      <div className="grid gap-[var(--space-sm)] sm:grid-cols-2">
        <Field label="Date observed"><input type="date" max={today} className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        {measure && <Field label={`${measure.name} (${measure.unit})${t ? `, ${t.op === 'atLeast' ? 'at least' : 'at most'} ${t.value}` : ''}`}><input inputMode="decimal" className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} /></Field>}
        <Field label="Link or reference (optional)"><input className={inputClass} value={reference} onChange={(e) => setReference(e.target.value)} /></Field>
      </div>
      {criterion.takeContext && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">One take: {criterion.takeContext}</p>}
      {criterion.quality && <label className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="checkbox" checked={quality} onChange={(e) => setQuality(e.target.checked)} />Confirmed for this take: {criterion.quality}</label>}
      <label className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="checkbox" checked={self} onChange={(e) => setSelf(e.target.checked)} />Self-assessed</label>
      <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save evidence</Button><Button onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

function Measurements({ studio, list, today }: { studio: Studio; list: Awaited<ReturnType<typeof listMeasurements>>; today: string }) {
  const [adding, setAdding] = useState(false);
  const fmt = (v: number, p: number) => v.toFixed(p);
  return (
    <Panel icon={<ChartColumn aria-hidden className="icon text-accent" />} title="Measurements" actions={studio.def.measures.some((m) => !m.retired) && !adding && <Button onClick={() => setAdding(true)}>Record</Button>}>
      {studio.def.measures.length === 0 && <p className="m-0 text-text-muted">This studio has no measurements.</p>}
      {adding && <MeasurementForm studio={studio} today={today} onDone={() => setAdding(false)} />}
      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
        {studio.def.measures.map((m) => {
          const ms = list.filter((x) => x.measureKey === m.key);
          const [latest] = ms;
          const prev = latest && ms.find((x) => x.id !== latest.id && x.context === latest.context);
          return (
            <li key={m.key}>
              <p className="m-0">{m.name}</p>
              {latest ? (
                <p className="m-0 text-text-muted text-[length:var(--size-caption)]">
                  <span className="clock text-text text-[length:var(--size-section)]">{fmt(latest.value, m.precision)}</span> {m.unit}{latest.context && ` · ${latest.context}`} · {longDate(latest.observedOn)}
                  {prev && ` · previously ${fmt(prev.value, m.precision)} on ${longDate(prev.observedOn)}`}
                </p>
              ) : <p className="m-0 text-text-muted">No measurement yet.</p>}
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}

function MeasurementForm({ studio, today, onDone }: { studio: Studio; today: string; onDone: () => void }) {
  const [id] = useState(newId);
  const [key, setKey] = useState(studio.def.measures.find((x) => !x.retired)!.key);
  const m = studio.def.measures.find((x) => x.key === key)!;
  const [value, setValue] = useState('');
  const [context, setContext] = useState('');
  const [date, setDate] = useState(today);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (e) => {
      e.preventDefault();
      if (!/^-?\d+(\.\d+)?$/.test(value)) return setErr(`Enter a number in ${m.unit}.`);
      try { await addMeasurement(id, studio, { measureKey: key, value: Number(value), context, observedOn: date }); onDone(); } catch (x) { setErr((x as Error).message); }
    }}>
      <Field label="Measurement"><select className={inputClass} value={key} onChange={(e) => setKey(e.target.value)}>{studio.def.measures.filter((x) => !x.retired).map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</select></Field>
      <Field label={`Value (${m.unit})`} error={err}><input inputMode="decimal" className={inputClass} value={value} onChange={(e) => setValue(e.target.value)} autoFocus /></Field>
      <Field label={m.context || 'Context'}><input className={inputClass} value={context} onChange={(e) => setContext(e.target.value)} /></Field>
      <Field label="Date observed"><input type="date" max={today} className={inputClass} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
      <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save</Button><Button onClick={onDone}>Cancel</Button></div>
    </form>
  );
}

// ---------------- create studio ----------------

function CreateStudio({ onDone, canCancel, existing }: { onDone: (id: string | null) => void; canCancel: boolean; existing: Studio[] }) {
  // Piano and chess are one studio each, not templates: offered only while there isn't one.
  const options = useMemo(() => [...ROADMAPS.filter((r) => !existing.some((s) => roadmapFor(s) === r)), ...TEMPLATES], [existing]);
  const [id] = useState(newId);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [template, setTemplate] = useState(options[0]!.id);
  const [name, setName] = useState(options[0]!.name);
  const [def, setDef] = useState<StudioDef>(options[0]!.def);
  const acts = useLive(() => listActivities());
  const practice = (acts.data ?? []).filter((a) => a.kind === 'practice');
  const [actChoice, setActChoice] = useState<string>('new');
  const [colour, setColour] = useState<SubjectColour>('amber');
  const [problems, setProblems] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [step]);

  const pick = (tid: string) => {
    const t = options.find((x) => x.id === tid)!;
    setTemplate(tid);
    setName(tid === 'blank' ? '' : t.name);
    setDef(structuredClone(t.def));
    const match = practice.find((a) => a.name.toLowerCase() === t.name.toLowerCase());
    setActChoice(match ? match.id : 'new');
  };
  const renameSkill = (key: string, v: string) => setDef((d) => ({ ...d, stages: d.stages.map((s) => ({ ...s, skills: s.skills.map((k) => (k.key === key ? { ...k, name: v } : k)) })) }));
  const renameStage = (key: string, v: string) => setDef((d) => ({ ...d, stages: d.stages.map((s) => (s.key === key ? { ...s, name: v } : s)) }));
  const nameTaken = practice.some((a) => a.name.trim().toLowerCase() === name.trim().toLowerCase());
  const actProblem = actChoice === 'new' && nameTaken ? `A Practice activity called "${name.trim()}" already exists. Choose it instead.` : null;

  const [start, setStart] = useState<'starter' | 'import'>('starter');
  async function save() {
    const p = validateDef(name, def);
    if (actProblem) p.push(actProblem);
    setProblems(p);
    if (p.length) return;
    setSaving(true);
    try {
      await createStudio(id, name, template, def, actChoice === 'new' ? { create: { name, colour } } : { id: actChoice }, start === 'starter');
      onDone(id);
      if (start === 'import') location.hash = studioHref(id, 'import');
    } catch (e) {
      setProblems([`Not saved: ${(e as Error).message}. Your draft is still here.`]);
    } finally { setSaving(false); }
  }

  const steps = ['Choose template', 'Define studio', 'Review'];
  return (
    <Panel className="studio-wizard euly-lead">
      <ol aria-label="Steps" className="[&>li]:rounded-control [&>li]:p-[var(--space-sm)] [&>[aria-current]]:bg-surface-raised [&>[aria-current]]:text-accent! m-0 p-0 list-none flex flex-wrap gap-[var(--space-md)] text-[length:var(--size-caption)]">
        {steps.map((s, i) => <li key={s} aria-current={step === i + 1 ? 'step' : undefined} className={step === i + 1 ? 'text-text' : 'text-text-muted'}>{i + 1}. {s}</li>)}
      </ol>
      <h2 ref={heading} tabIndex={-1}>{steps[step - 1]}</h2>
      {problems.length > 0 && <Alert>{problems.map((p) => <p key={p} className="m-0">{p}</p>)}</Alert>}

      {step === 1 && (
        <div role="radiogroup" aria-label="Template" className="studio-tiles grid gap-[var(--space-md)] sm:grid-cols-2">
          {options.map((t) => (
            <label key={t.id} className={`flex gap-[var(--space-sm)] items-start cursor-pointer rounded-panel border p-[var(--space-lg)] hover:border-accent focus-within:border-accent ${template === t.id ? 'border-accent bg-surface-raised' : 'border-border bg-canvas'}`}>
              <svg aria-hidden className="studio-mark" viewBox="0 0 64 64" stroke="currentColor" fill="none" strokeWidth="2">
                <path d="M4 40 32 56 60 40M4 47 32 63 60 47M4 31 32 15 60 31 32 47Z" /><path d="M4 31 32 15 60 31 32 47Z" fill="currentColor" fillOpacity=".23" />
                <path d="M32 1 45 25 32 36 19 25Z" fill="var(--ink)" /><path d="M32 1V36L19 25Z" fill="currentColor" />
              </svg>
              <input type="radio" name="template" className="mt-1" checked={template === t.id} onChange={() => pick(t.id)} />
              <span className="flex flex-col gap-[var(--space-xs)]">
                <strong className="text-[length:var(--size-section)]">{t.name}</strong>
                <span className="text-text-muted text-[length:var(--size-caption)]">{t.summary}</span>
                <span className="text-text-muted text-[length:var(--size-caption)]">{t.def.stages.length} stage{t.def.stages.length === 1 ? '' : 's'} · {allSkills(t.def).length} skills · {t.def.measures.map((m) => m.name).join(', ') || 'no measurements'}</span>
              </span>
            </label>
          ))}
        </div>
      )}

      {step === 2 && (
        <div className="flex flex-col gap-[var(--space-md)]">
          <Field label="Studio name"><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <fieldset className="border-0 p-0 m-0 flex flex-col gap-[var(--space-xs)]">
            <legend className="text-text-muted text-[length:var(--size-caption)]">Sanctuary Practice activity</legend>
            {practice.map((a) => (
              <label key={a.id} className="flex items-center gap-[var(--space-sm)]"><input type="radio" name="act" checked={actChoice === a.id} onChange={() => setActChoice(a.id)} /><Swatch colour={a.colour} />{a.name}</label>
            ))}
            <label className="flex items-center gap-[var(--space-sm)]"><input type="radio" name="act" checked={actChoice === 'new'} onChange={() => setActChoice('new')} />Create a new Practice activity called “{name.trim() || '…'}”</label>
            {actChoice === 'new' && (
              <div className="flex flex-wrap gap-[var(--space-xs)] pl-[var(--space-lg)]" role="radiogroup" aria-label="Colour">
                {SUBJECT_COLOURS.map((c) => (
                  <label key={c} className="cursor-pointer inline-flex items-center justify-center rounded-control min-w-[var(--layout-target)] min-h-[var(--layout-target)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[color:var(--focus)]" title={c}>
                    <input type="radio" name="colour" className="sr-only peer" checked={colour === c} onChange={() => setColour(c)} />
                    <span className="block rounded-full peer-checked:outline peer-checked:outline-2 peer-checked:outline-offset-2 peer-checked:outline-text" style={{ width: 20, height: 20, background: `var(--subject-${c})` }} />
                    <span className="sr-only">{c}</span>
                  </label>
                ))}
              </div>
            )}
            {actProblem && <span className="text-danger">{actProblem}</span>}
          </fieldset>
          <fieldset className="border-0 p-0 m-0 flex flex-col gap-[var(--space-sm)]">
            <legend className="text-text-muted text-[length:var(--size-caption)]">Stages and skills (names can be edited; criteria are editable starting points you can change later)</legend>
            {def.stages.map((st) => (
              <div key={st.key} className="flex flex-col gap-[var(--space-xs)]">
                <input aria-label="Stage name" className={`${inputClass} font-[number:var(--weight-medium)]`} value={st.name} onChange={(e) => renameStage(st.key, e.target.value)} />
                {st.skills.map((k) => <input key={k.key} aria-label={`Skill name in ${st.name}`} className={`${inputClass} ml-[var(--space-lg)]`} value={k.name} onChange={(e) => renameSkill(k.key, e.target.value)} />)}
              </div>
            ))}
          </fieldset>
        </div>
      )}

      {step === 3 && (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-[var(--space-lg)] gap-y-[var(--space-xs)] m-0">
          <dt className="text-text-muted">Studio</dt><dd className="m-0">{name.trim() || '—'}</dd>
          <dt className="text-text-muted">Activity</dt><dd className="m-0">{actChoice === 'new' ? `New Practice activity “${name.trim()}” will be created` : practice.find((a) => a.id === actChoice)?.name}</dd>
          <dt className="text-text-muted">Roadmap</dt>
          <dd className="m-0"><ol className="m-0 pl-[var(--space-lg)]">{def.stages.map((s) => <li key={s.key}>{s.name}: {s.skills.map((k) => k.name).join(', ') || 'no skills yet'}</li>)}</ol></dd>
          <dt className="text-text-muted">Measurements</dt><dd className="m-0">{def.measures.map((m) => `${m.name} (${m.unit})`).join(', ') || 'None'}</dd>
        </dl>
      )}
      {step === 3 && (
        <fieldset className="border-0 p-0 m-0 flex flex-col">
          <legend className="font-[number:var(--weight-medium)]">Pages</legend>
          <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="radio" name="start" checked={start === 'starter'} onChange={() => setStart('starter')} />Start with the template's starter pages</label>
          <label className="flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)]"><input type="radio" name="start" checked={start === 'import'} onChange={() => setStart('import')} />Start from my Obsidian notes (opens Import Markdown next)</label>
        </fieldset>
      )}

      <div className="flex flex-wrap gap-[var(--space-sm)]">
        {step > 1 && <Button onClick={() => setStep((s) => (s - 1) as 1 | 2)}>Back</Button>}
        {canCancel && <Button onClick={() => onDone(null)}>Cancel</Button>}
        <span className="flex-1" />
        {step < 3 ? <Button variant="primary" onClick={() => { setProblems([]); setStep((s) => (s + 1) as 2 | 3); }}>Continue</Button> : <Button variant="primary" disabled={saving} onClick={save}>Create studio</Button>}
      </div>
    </Panel>
  );
}

function DuplicateStudio({ studio, onDone }: { studio: Studio; onDone: () => void }) {
  const [name, setName] = useState(`${studio.name} (copy)`);
  const [colour, setColour] = useState<SubjectColour>('violet');
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel title={`Duplicate ${studio.name}`} description="Copies version ${studio.defVersion}'s stages, skills, criteria and measurements. The copy starts at version 1 with no evidence, measurements, practice or achievements, and gets its own new Practice activity.">
      <form className="flex flex-col gap-[var(--space-md)]" onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return setErr('Name the new studio.');
        try { await duplicateStudio(studio, studio.def, name.trim(), colour); onDone(); } catch (x) { setErr((x as Error).message); }
      }}>
        <Field label="New studio name" error={err}><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus /></Field>
        <div role="radiogroup" aria-label="Colour" className="flex flex-wrap gap-[var(--space-xs)]">
          {SUBJECT_COLOURS.map((c) => (
            <label key={c} className="cursor-pointer inline-flex items-center justify-center rounded-control min-w-[var(--layout-target)] min-h-[var(--layout-target)] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[color:var(--focus)]" title={c}>
              <input type="radio" name="dup-colour" className="sr-only peer" checked={colour === c} onChange={() => setColour(c)} />
              <span className="block rounded-full peer-checked:outline peer-checked:outline-2 peer-checked:outline-offset-2 peer-checked:outline-text" style={{ width: 20, height: 20, background: `var(--subject-${c})` }} />
              <span className="sr-only">{c}</span>
            </label>
          ))}
        </div>
        <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Duplicate studio</Button><Button onClick={onDone}>Cancel</Button></div>
      </form>
    </Panel>
  );
}

function PreviousVersion({ studio, version, onBack }: { studio: Studio; version: number; onBack: () => void }) {
  const data = useLive(() => studioEvidence(studio), [studio.id]);
  if (!data.data) return <p className="text-text-muted">Loading…</p>;
  const v = data.data.versions.find((x) => x.version === version);
  if (!v) return <Alert>Version {version} could not be read.</Alert>;
  const ev = data.data.all.filter((e) => e.defVersion <= version);
  return (
    <Panel title={`${studio.name} · version ${version} (read-only)`} description={`Published ${new Date(v.createdAt).toLocaleDateString('en-GB')}. Evidence as recorded under this version.`} actions={<Button variant="link" onClick={onBack}>Back to current version</Button>}>
      <Roadmap def={v.def} ev={ev.filter((e) => e.defVersion === version)} loops={loopedSkills(v.def)} />
      <h3 className="m-0 text-[length:var(--size-section)]">Records</h3>
      {ev.length === 0 ? <p className="m-0 text-text-muted">No evidence recorded.</p> : (
        <ul className="m-0 pl-[var(--space-lg)]">{ev.map((e) => <li key={e.id}>{allSkills(v.def).find((s) => s.key === e.skill)?.name ?? e.skill} · <EvidenceLine e={e} versions={data.data!.versions} /></li>)}</ul>
      )}
    </Panel>
  );
}
