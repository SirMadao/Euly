// Forge · Studio definition editor (design/screens/forge-studio-editor.md).
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  DIRECTION_LABEL, SKILL_LABEL, allSkills, criterionProgress, diffDefs, evidenceFor, loopedSkills, newId, skillStatuses, takeQualifies, takesOf,
  threshold, validateDef, type Carry, type Criterion, type DefVersion, type Direction, type Measure, type Skill, type StudioDef
} from '@euly/shared';
import { publishVersion, studioEvidence, type EvidenceRow, type Studio } from '../db/repo';
import { useLive } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';

const key = (p: string) => `${p}-${newId().slice(-8)}`;
const longDate = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const fmt = (v: number, m?: Measure) => (m ? `${v.toFixed(m.precision)} ${m.unit}` : String(v));
const textArea = `${inputClass} py-[var(--space-sm)]`;

/** "at least 80 BPM, 3 distinct takes, confirm no slips" */
export function criterionSummary(c: Criterion, def: StudioDef): string {
  const t = threshold(c);
  const m = t ? def.measures.find((x) => x.key === t.key) : undefined;
  const parts = [t ? `${m?.name ?? 'Measure'} ${t.op === 'atLeast' ? 'at least' : 'at most'} ${fmt(t.value, m)}` : null, `${takesOf(c)} distinct take${takesOf(c) === 1 ? '' : 's'}`, c.quality ? `confirm ${c.quality}` : null];
  return parts.filter(Boolean).join(' · ');
}

type Decision = { mode: 'new' | 'existing' | null; picked: string[] };

export function DefinitionEditor({ studio, onDone, initial, intro, notes }: { studio: Studio; onDone: (msg: string | null) => void; initial?: StudioDef; intro?: string; notes?: string[] }) {
  const data = useLive(() => studioEvidence(studio), [studio.id, studio.defVersion]);
  const [draft, setDraft] = useState<StudioDef>(() => structuredClone(initial ?? studio.def));
  // The version this draft started from (review of PRs 29-34): publishing is checked against it,
  // never against whatever version is live now, so an old draft can't silently undo a newer one.
  const [pinned, setPinned] = useState<{ version: number; def: StudioDef }>(() => ({ version: studio.defVersion, def: studio.def }));
  const stale = studio.defVersion !== pinned.version;
  const newer = useMemo(() => (stale ? diffDefs(pinned.def, studio.def) : []), [stale, pinned, studio.def]);
  const [step, setStep] = useState<'edit' | 'review'>('edit');
  // The evidence the impact review was shown with; publishing checks it has not changed since.
  const [seenRev, setSeenRev] = useState<string | null>(null);
  useEffect(() => { if (step === 'review' && data.data) setSeenRev((r) => r ?? data.data!.rev); if (step === 'edit') setSeenRev(null); }, [step, data.data]);
  const [showCurrent, setShowCurrent] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [msg, setMsg] = useState<{ tone: 'danger' | 'warning'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [step]);

  const base = pinned.def;
  const changed = JSON.stringify(base) !== JSON.stringify(draft);
  const problems = validateDef(studio.name, draft);
  const changes = useMemo(() => diffDefs(base, draft), [base, draft]);

  // Criteria whose requirement changed: old records count only if Dan explicitly selects them.
  const affected = useMemo(() => {
    if (!data.data) return [];
    const next: DefVersion = { version: pinned.version + 1, def: draft, createdAt: Date.now() };
    const counting = new Set(evidenceFor([...data.data.versions, next], next.version, data.data.all, data.data.carries).map((e) => e.id));
    return changes
      .filter((c) => c.what === 'criterion' && (c.kind === 'changed' || c.kind === 'added') && c.skill && c.criterion)
      .map((c) => {
        const skill = allSkills(draft).find((s) => s.key === c.skill)!;
        const crit = skill.criteria.find((x) => x.key === c.criterion)!;
        const oldCrit = allSkills(base).find((s) => s.key === c.skill)?.criteria.find((x) => x.key === c.criterion) ?? null;
        const candidates = data.data!.all.filter((e) => e.skill === c.skill && e.criterion === c.criterion && !counting.has(e.id));
        return { id: `${c.skill}/${c.criterion}`, skill, crit, oldCrit, candidates };
      });
  }, [changes, data.data, draft, base, pinned.version]);
  const removed = changes.filter((c) => c.kind === 'retired' && (c.what === 'criterion' || c.what === 'skill'));
  const undecided = affected.filter((a) => a.candidates.length > 0 && !decisions[a.id]?.mode);

  const carries: Array<Omit<Carry, 'version'>> = affected.flatMap((a) => (decisions[a.id]?.mode === 'existing' ? decisions[a.id]!.picked.map((evidenceId) => ({ skill: a.skill.key, criterion: a.crit.key, evidenceId })) : []));

  const preview = useMemo(() => {
    if (!data.data) return null;
    const def = showCurrent ? base : draft;
    const version = showCurrent ? pinned.version : pinned.version + 1;
    const versions = showCurrent ? data.data.versions : [...data.data.versions, { version, def: draft, createdAt: Date.now() }];
    const extra: Carry[] = showCurrent ? [] : carries.map((c) => ({ ...c, version }));
    const ev = evidenceFor(versions, version, data.data.all, [...data.data.carries, ...extra]);
    return { def, ev, loops: loopedSkills(def), st: skillStatuses(def, ev) };
  }, [data.data, draft, base, showCurrent, carries, pinned.version]);

  // ---- draft mutations ----
  const set = (f: (d: StudioDef) => void) => setDraft((d) => { const n = structuredClone(d); f(n); return n; });
  const findSkill = (d: StudioDef, k: string) => allSkills(d).find((s) => s.key === k)!;
  const move = <T,>(arr: T[], i: number, j: number) => { if (j < 0 || j >= arr.length) return; const [x] = arr.splice(i, 1); arr.splice(j, 0, x!); };
  const dependents = (k: string) => allSkills(draft).filter((s) => s.requires.includes(k));

  async function publish() {
    setBusy(true);
    setMsg(null);
    try {
      if (stale) { setStep('edit'); return; }
      const r = await publishVersion(studio, pinned.version, draft, carries, seenRev ?? data.data!.rev);
      if (r.ok) onDone(`Version ${r.version} published`);
      else { setMsg({ tone: 'warning', text: r.reason }); setSeenRev(null); setStep('edit'); }
    } catch (e) {
      setMsg({ tone: 'danger', text: `Not saved: ${(e as Error).message}. Your draft is kept.` });
    } finally {
      setBusy(false);
    }
  }

  if (!data.data || !preview) return <p className="text-text-muted">Checking evidence…</p>;

  const header = (
    <div className="flex flex-wrap items-center gap-[var(--space-md)] justify-between">
      <div>
        <h2 ref={heading} tabIndex={-1}>{studio.name} / Edit definition</h2>
        <p className="m-0 text-text-muted">Editing version {pinned.version} · Draft for version {pinned.version + 1}</p>
        {intro && <p className="m-0 mt-[var(--space-xs)] max-w-prose">{intro}</p>}
        {notes && notes.length > 0 && (
          <ul aria-label="Before you publish" className="m-0 mt-[var(--space-xs)] pl-[var(--space-lg)] max-w-prose">{notes.map((n) => <li key={n}>{n}</li>)}</ul>
        )}
        {stale && (
          <div role="alert" className="mt-[var(--space-sm)] max-w-prose">
            <Alert tone="warning">
              Version {studio.defVersion} was published in another window while you edited. Your draft is kept and nothing was published.
              {newer.length > 0 && <> That version changed: {newer.slice(0, 8).map((c) => c.text).join('; ')}{newer.length > 8 ? '; …' : ''}.</>}
              {' '}Check your draft against it, then build on it and review again.
            </Alert>
            <Button className="mt-[var(--space-sm)]" onClick={() => { setPinned({ version: studio.defVersion, def: studio.def }); setDecisions({}); setSeenRev(null); setStep('edit'); }}>Build on version {studio.defVersion}</Button>
          </div>
        )}
      </div>
      {confirmLeave ? (
        <div role="alertdialog" aria-label="Discard draft?" className="flex flex-wrap items-center gap-[var(--space-sm)]">
          <span>Discard your changes?</span>
          <Button onClick={() => setConfirmLeave(false)}>Keep editing</Button>
          <Button onClick={() => onDone(null)}>Discard draft</Button>
        </div>
      ) : <Button onClick={() => (changed ? setConfirmLeave(true) : onDone(null))}>Cancel</Button>}
    </div>
  );

  if (step === 'review') {
    return (
      <div className="flex flex-col gap-[var(--space-xl)]">
        {header}
        {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
        <Panel title={`Review changes · version ${pinned.version} → ${pinned.version + 1}`}>
          {problems.length > 0 && <Alert>{problems.map((p) => <p key={p} className="m-0">{p}</p>)}</Alert>}
          {changes.length === 0 ? <p className="m-0">No changes. Publishing isn't needed.</p> : (
            <ol className="m-0 pl-[var(--space-lg)] flex flex-col gap-[var(--space-xs)]">{changes.map((c, i) => <li key={i}><span className="text-text-muted">{c.kind[0]!.toUpperCase() + c.kind.slice(1)} · </span>{c.text}</li>)}</ol>
          )}
          {affected.map((a) => {
            const d = decisions[a.id] ?? { mode: null, picked: [] };
            const setD = (n: Decision) => setDecisions({ ...decisions, [a.id]: n });
            return (
              <fieldset key={a.id} className="border border-border rounded-control p-[var(--space-md)] m-0 flex flex-col gap-[var(--space-sm)]">
                <legend className="px-[var(--space-xs)]">{a.skill.name}</legend>
                <div className="grid gap-[var(--space-md)] sm:grid-cols-2">
                  <div><p className="m-0 text-text-muted">Before (v{pinned.version})</p><p className="m-0">{a.oldCrit ? `${a.oldCrit.text} · ${criterionSummary(a.oldCrit, base)}` : 'New criterion'}</p></div>
                  <div><p className="m-0 text-text-muted">After (v{pinned.version + 1})</p><p className="m-0">{a.crit.text} · {criterionSummary(a.crit, draft)}</p></div>
                </div>
                {a.candidates.length === 0 ? <p className="m-0">New evidence required.</p> : (
                  <>
                    <p className="m-0">The draft counts none of the {a.candidates.length} earlier record{a.candidates.length === 1 ? '' : 's'} towards the revised criterion. Choose:</p>
                    <div role="radiogroup" className="flex flex-wrap gap-[var(--space-lg)]">
                      <label className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="radio" name={`d-${a.id}`} checked={d.mode === 'new'} onChange={() => setD({ mode: 'new', picked: [] })} />Start with new evidence</label>
                      <label className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="radio" name={`d-${a.id}`} checked={d.mode === 'existing'} onChange={() => setD({ mode: 'existing', picked: d.picked })} />Select existing evidence</label>
                    </div>
                    {d.mode === 'existing' && (
                      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
                        {a.candidates.map((e) => {
                          const q = takeQualifies(a.crit, e);
                          return (
                            <li key={e.id}>
                              <label className={`flex items-center gap-[var(--space-sm)] min-h-[var(--layout-target)] ${q.ok ? '' : 'text-text-muted'}`}>
                                <input type="checkbox" disabled={!q.ok} checked={d.picked.includes(e.id)} onChange={(x) => setD({ mode: 'existing', picked: x.target.checked ? [...d.picked, e.id] : d.picked.filter((p) => p !== e.id) })} />
                                <EvidenceLine e={e} versions={data.data!.versions} /> · {q.ok ? 'Qualifies' : `Can't carry: ${q.reason}`}
                              </label>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    <p className="m-0 text-text-muted text-[length:var(--size-caption)]">A carried record keeps its date and version, counts once, and earns no extra XP. Earlier achievements keep their dates.</p>
                  </>
                )}
              </fieldset>
            );
          })}
          {removed.length > 0 && (
            <div>
              {removed.map((r, i) => {
                const n = data.data!.all.filter((e) => e.skill === r.skill && (!r.criterion || e.criterion === r.criterion)).length;
                return <p key={i} className="m-0">{r.text} {n ? `${n} record${n === 1 ? '' : 's'} stay readable under version ${pinned.version}.` : 'No records affected.'}</p>;
              })}
            </div>
          )}
          <h3 className="m-0 text-[length:var(--size-section)]">Readiness after publishing</h3>
          <Roadmap def={draft} ev={preview.ev} loops={loopedSkills(draft)} />
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button onClick={() => setStep('edit')}>Back to editing</Button>
            <span className="flex-1" />
            {changes.length === 0 ? <Button variant="primary" onClick={() => onDone(null)}>Return to studio</Button> : (
              <Button variant="primary" disabled={busy || stale || problems.length > 0 || undecided.length > 0} onClick={publish}>Publish version {pinned.version + 1}</Button>
            )}
          </div>
          {undecided.length > 0 && <p className="m-0 text-text-muted">Choose how to treat earlier evidence for: {undecided.map((u) => u.skill.name).join(', ')}.</p>}
        </Panel>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      {header}
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <nav aria-label="Editor sections" className="flex flex-wrap gap-[var(--space-sm)]">
        <a href="#forge-definition" className="min-h-[var(--layout-target)] inline-flex items-center">Definition</a>
        <a href="#forge-preview" className="min-h-[var(--layout-target)] inline-flex items-center">Roadmap preview</a>
        <Button variant="link" onClick={() => setStep('review')}>Review changes</Button>
      </nav>
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
        <div id="forge-definition" className="flex flex-col gap-[var(--space-lg)]">
          <Panel title="Definition">
            <ol className="m-0 p-0 list-none flex flex-col gap-[var(--space-lg)]">
              {draft.stages.map((st, si) => (
                <li key={st.key} className="flex flex-col gap-[var(--space-sm)]">
                  <div className="flex flex-wrap items-end gap-[var(--space-sm)]">
                    <Field label={`Stage ${si + 1} name`}><input className={inputClass} value={st.name} onChange={(e) => set((d) => { d.stages[si]!.name = e.target.value; })} /></Field>
                    <Button aria-label={`Move ${st.name} up`} disabled={si === 0} onClick={() => set((d) => move(d.stages, si, si - 1))}>Move up</Button>
                    <Button aria-label={`Move ${st.name} down`} disabled={si === draft.stages.length - 1} onClick={() => set((d) => move(d.stages, si, si + 1))}>Move down</Button>
                    <Button aria-label={`Add skill to ${st.name}`} onClick={() => set((d) => { d.stages[si]!.skills.push({ key: key('skill'), name: 'New skill', requires: [], criteria: [] }); })}>Add skill</Button>
                    <Button aria-label={`Remove stage ${st.name}`} disabled={st.skills.length > 0} title={st.skills.length ? 'Move or remove its skills first' : undefined} onClick={() => set((d) => { d.stages.splice(si, 1); })}>Remove stage</Button>
                  </div>
                  {st.skills.length > 0 && <p className="m-0 sr-only">To remove this stage, first move or remove its skills.</p>}
                  <ol className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)] pl-[var(--space-md)] border-l border-border">
                    {st.skills.map((sk, ki) => (
                      <SkillEditor key={sk.key} skill={sk} draft={draft} stageIndex={si} index={ki} dependents={dependents(sk.key)}
                        set={set} move={(to) => set((d) => move(d.stages[si]!.skills, ki, to))}
                        moveStage={(to) => set((d) => { const [x] = d.stages[si]!.skills.splice(ki, 1); d.stages[to]!.skills.push(x!); })}
                        remove={() => set((d) => { d.stages[si]!.skills.splice(ki, 1); })}
                        update={(f) => set((d) => f(findSkill(d, sk.key)))} />
                    ))}
                  </ol>
                </li>
              ))}
            </ol>
            <Button className="self-start" onClick={() => set((d) => { d.stages.push({ key: key('stage'), name: `Stage ${d.stages.length + 1}`, skills: [] }); })}>Add stage</Button>
          </Panel>
          <MeasuresEditor draft={draft} base={base} set={set} />
        </div>
        <div id="forge-preview" className="flex flex-col gap-[var(--space-lg)]">
          <Panel title={showCurrent ? `Current roadmap · version ${pinned.version}` : 'Roadmap preview · Draft'} actions={<Button variant="link" onClick={() => setShowCurrent((v) => !v)}>{showCurrent ? 'Return to draft' : 'View current roadmap'}</Button>}>
            {problems.length > 0 && !showCurrent && <Alert tone="warning">{problems.map((p) => <p key={p} className="m-0">{p}</p>)}</Alert>}
            <Roadmap def={preview.def} ev={preview.ev} loops={preview.loops} />
            <p className="m-0 text-text-muted text-[length:var(--size-caption)]">The preview never records evidence or unlocks achievements. Practice time adds effort, never a demonstration.</p>
          </Panel>
          <div className="flex justify-end"><Button variant="primary" onClick={() => setStep('review')}>Review changes</Button></div>
        </div>
      </div>
    </div>
  );
}

function SkillEditor({ skill, draft, stageIndex, index, dependents, set, move, moveStage, remove, update }: {
  skill: Skill; draft: StudioDef; stageIndex: number; index: number; dependents: Skill[];
  set: (f: (d: StudioDef) => void) => void; move: (to: number) => void; moveStage: (to: number) => void; remove: () => void; update: (f: (s: Skill) => void) => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const stage = draft.stages[stageIndex]!;
  const others = allSkills(draft).filter((s) => s.key !== skill.key && !skill.requires.includes(s.key));
  const name = (k: string) => allSkills(draft).find((s) => s.key === k)?.name ?? 'Missing skill';
  return (
    <li className="flex flex-col gap-[var(--space-sm)]">
      <div className="flex flex-wrap items-end gap-[var(--space-sm)]">
        <Field label="Skill"><input className={inputClass} value={skill.name} onChange={(e) => update((s) => { s.name = e.target.value; })} /></Field>
        <Button aria-expanded={open} aria-label={`${open ? 'Close' : 'Edit'} ${skill.name}`} onClick={() => setOpen((v) => !v)}>{open ? 'Close' : 'Edit skill'}</Button>
        <Button aria-label={`Move ${skill.name} up`} disabled={index === 0} onClick={() => move(index - 1)}>Up</Button>
        <Button aria-label={`Move ${skill.name} down`} disabled={index === stage.skills.length - 1} onClick={() => move(index + 1)}>Down</Button>
        {draft.stages.length > 1 && (
          <Field label="Move to stage">
            <select className={inputClass} value={stageIndex} onChange={(e) => moveStage(Number(e.target.value))}>
              {draft.stages.map((s, i) => <option key={s.key} value={i}>{i + 1}. {s.name}</option>)}
            </select>
          </Field>
        )}
      </div>
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{skill.requires.length ? `Requires ${skill.requires.map(name).join(', ')}` : 'No prerequisites'} · {skill.criteria.length ? `${skill.criteria.length} criteri${skill.criteria.length === 1 ? 'on' : 'a'}` : 'No criteria yet'}</p>
      {open && (
        <div className="flex flex-col gap-[var(--space-md)] rounded-control bg-canvas p-[var(--space-md)]">
          <fieldset className="border-0 p-0 m-0 flex flex-col gap-[var(--space-xs)]">
            <legend className="text-text-muted">Prerequisites</legend>
            {skill.requires.length === 0 && <p className="m-0 text-text-muted">None. Only a named prerequisite blocks a skill.</p>}
            <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
              {skill.requires.map((r) => <li key={r} className="flex items-center gap-[var(--space-sm)]">{name(r)} <Button variant="link" aria-label={`Remove prerequisite ${name(r)}`} onClick={() => update((s) => { s.requires = s.requires.filter((x) => x !== r); })}>Remove</Button></li>)}
            </ul>
            {others.length > 0 && (
              <Field label="Add prerequisite">
                <select className={inputClass} value="" onChange={(e) => e.target.value && update((s) => { s.requires.push(e.target.value); })}>
                  <option value="">Choose a skill…</option>
                  {draft.stages.map((st) => <optgroup key={st.key} label={st.name}>{st.skills.filter((s) => others.includes(s)).map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</optgroup>)}
                </select>
              </Field>
            )}
          </fieldset>
          <div className="flex flex-col gap-[var(--space-sm)]">
            <p className="m-0 text-text-muted">Competency criteria (all required)</p>
            {skill.criteria.map((c, ci) => <CriterionEditor key={c.key} c={c} draft={draft} update={(f) => update((s) => f(s.criteria[ci]!))} remove={() => update((s) => { s.criteria.splice(ci, 1); })} />)}
            <Button className="self-start" onClick={() => update((s) => { s.criteria.push({ key: key(`${s.key}-c`), text: '', evidence: 'Dated observation', takes: 1 }); })}>Add criterion</Button>
          </div>
          {confirmRemove ? (
            <div role="alertdialog" aria-label={`Remove ${skill.name}?`} className="flex flex-col gap-[var(--space-xs)]">
              {dependents.length ? <p className="m-0">{dependents.map((d) => d.name).join(', ')} require{dependents.length === 1 ? 's' : ''} {skill.name}. Remove those prerequisites first.</p> : <p className="m-0">Remove {skill.name}? Its evidence stays readable under earlier versions.</p>}
              <div className="flex gap-[var(--space-sm)]">
                <Button onClick={() => setConfirmRemove(false)}>Keep skill</Button>
                {dependents.length === 0 && <Button onClick={remove}>Remove skill</Button>}
              </div>
            </div>
          ) : <Button className="self-start" onClick={() => setConfirmRemove(true)}>Remove skill</Button>}
        </div>
      )}
    </li>
  );
  void set;
}

function CriterionEditor({ c, draft, update, remove }: { c: Criterion; draft: StudioDef; update: (f: (c: Criterion) => void) => void; remove: () => void }) {
  const t = threshold(c);
  const active = draft.measures.filter((m) => !m.retired || m.key === c.measure?.key);
  const [raw, setRaw] = useState(t ? String(t.value) : '');
  const [takesRaw, setTakesRaw] = useState(String(takesOf(c)));
  return (
    <fieldset className="border border-border rounded-control p-[var(--space-md)] m-0 flex flex-col gap-[var(--space-sm)]">
      <legend className="px-[var(--space-xs)]">Criterion</legend>
      <Field label="Observable result"><textarea rows={2} className={textArea} value={c.text} onChange={(e) => update((x) => { x.text = e.target.value; })} /></Field>
      <div className="grid gap-[var(--space-sm)] sm:grid-cols-2">
        <Field label="Expected evidence"><input className={inputClass} value={c.evidence} onChange={(e) => update((x) => { x.evidence = e.target.value; })} /></Field>
        <Field label="How to judge it"><input className={inputClass} value={c.judge ?? ''} onChange={(e) => update((x) => { x.judge = e.target.value; })} /></Field>
        <Field label="Measurement">
          <select className={inputClass} value={c.measure?.key ?? ''} onChange={(e) => update((x) => { if (!e.target.value) delete x.measure; else x.measure = { key: e.target.value, op: t?.op ?? 'atLeast', value: t?.value ?? 0 }; })}>
            <option value="">None: a dated observation</option>
            {active.map((m) => <option key={m.key} value={m.key}>{m.name} ({m.unit}){m.retired ? ' · retired' : ''}</option>)}
          </select>
        </Field>
        {c.measure && (
          <div className="flex items-end gap-[var(--space-sm)]">
            <Field label="Comparator">
              <select className={inputClass} value={t?.op ?? 'atLeast'} onChange={(e) => update((x) => { x.measure = { key: x.measure!.key, op: e.target.value as 'atLeast' | 'atMost', value: threshold(x)?.value ?? 0 }; })}>
                <option value="atLeast">At least</option><option value="atMost">At most</option>
              </select>
            </Field>
            <Field label="Threshold" error={raw.trim() && !Number.isFinite(Number(raw)) ? 'Enter a number.' : null}>
              <input inputMode="decimal" className={`${inputClass} w-28`} value={raw} onChange={(e) => { setRaw(e.target.value); const v = Number(e.target.value); if (e.target.value.trim() && Number.isFinite(v)) update((x) => { x.measure = { key: x.measure!.key, op: threshold(x)?.op ?? 'atLeast', value: v }; }); }} />
            </Field>
          </div>
        )}
        <Field label="Distinct takes required" error={/^[1-9]\d*$/.test(takesRaw) ? null : 'A whole number, 1 or more.'}>
          <input inputMode="numeric" className={`${inputClass} w-28`} value={takesRaw} onChange={(e) => { setTakesRaw(e.target.value); if (/^[1-9]\d*$/.test(e.target.value)) update((x) => { x.takes = Number(e.target.value); }); }} />
        </Field>
        <Field label="Take context"><input className={inputClass} value={c.takeContext ?? ''} placeholder="e.g. two octaves, both hands" onChange={(e) => update((x) => { x.takeContext = e.target.value; })} /></Field>
        <Field label="Quality to confirm per take (optional)"><input className={inputClass} value={c.quality ?? ''} placeholder="e.g. no slips" onChange={(e) => update((x) => { if (e.target.value) x.quality = e.target.value; else delete x.quality; })} /></Field>
      </div>
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">{criterionSummary(c, draft)}</p>
      <Button className="self-start" onClick={remove}>Remove criterion</Button>
    </fieldset>
  );
}

function MeasuresEditor({ draft, base, set }: { draft: StudioDef; base: StudioDef; set: (f: (d: StudioDef) => void) => void }) {
  const users = (k: string) => allSkills(draft).flatMap((s) => s.criteria.filter((c) => c.measure?.key === k).map((c) => `${s.name}: ${c.text || 'criterion'}`));
  return (
    <Panel title="Measurements" description="A unit or meaning change makes a replacement measure, so earlier values keep their unit.">
      {draft.measures.length === 0 && <p className="m-0 text-text-muted">No measurements yet.</p>}
      <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-md)]">
        {draft.measures.map((m, i) => {
          const published = base.measures.some((x) => x.key === m.key);
          const used = users(m.key);
          const upd = (f: (x: Measure) => void) => set((d) => f(d.measures[i]!));
          return (
            <li key={m.key} className={`flex flex-col gap-[var(--space-sm)] ${m.retired ? 'text-text-muted' : ''}`}>
              <div className="grid gap-[var(--space-sm)] sm:grid-cols-2">
                <Field label="Name"><input className={inputClass} value={m.name} disabled={m.retired} onChange={(e) => upd((x) => { x.name = e.target.value; })} /></Field>
                <Field label={published ? 'Unit (fixed once published)' : 'Unit'}><input className={inputClass} value={m.unit} disabled={published || m.retired} onChange={(e) => upd((x) => { x.unit = e.target.value; })} /></Field>
                <Field label="Decimal places" error={Number.isInteger(m.precision) && m.precision >= 0 && m.precision <= 6 ? null : '0 to 6.'}>
                  <input inputMode="numeric" className={`${inputClass} w-28`} value={String(m.precision)} disabled={m.retired} onChange={(e) => upd((x) => { x.precision = e.target.value === '' ? NaN : Number(e.target.value); })} />
                </Field>
                <Field label="Context prompt"><input className={inputClass} value={m.context} disabled={m.retired} onChange={(e) => upd((x) => { x.context = e.target.value; })} /></Field>
              </div>
              <fieldset className="border-0 p-0 m-0 flex flex-wrap gap-[var(--space-md)]" disabled={m.retired}>
                <legend className="text-text-muted text-[length:var(--size-caption)]">Direction</legend>
                {(Object.keys(DIRECTION_LABEL) as Direction[]).map((d) => (
                  <label key={d} className="flex items-center gap-[var(--space-xs)] min-h-[var(--layout-target)]"><input type="radio" name={`dir-${m.key}`} checked={(m.direction ?? 'higher') === d} onChange={() => upd((x) => { x.direction = d; })} />{DIRECTION_LABEL[d]}</label>
                ))}
              </fieldset>
              <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Sample: {Number.isInteger(m.precision) && m.precision >= 0 && m.precision <= 6 ? (82.456).toFixed(m.precision) : '—'} {m.unit}{m.retired ? ' · Retired: kept for earlier versions, not offered for new entries' : ''}</p>
              {used.length > 0 && m.retired && <Alert tone="warning">Still used by: {used.join('; ')}. Replace the measurement or revise those criteria before publishing.</Alert>}
              <div className="flex flex-wrap gap-[var(--space-sm)]">
                {published && !m.retired && (
                  <Button onClick={() => set((d) => { const n = { ...structuredClone(d.measures[i]!), key: key('measure'), name: `${m.name} (new)` }; d.measures[i]!.retired = true; d.measures.splice(i + 1, 0, n); })}>Replace with new unit…</Button>
                )}
                {m.retired ? <Button onClick={() => upd((x) => { delete x.retired; })}>Restore measurement</Button> : published ? (
                  <Button onClick={() => upd((x) => { x.retired = true; })}>Retire measurement</Button>
                ) : <Button onClick={() => set((d) => { d.measures.splice(i, 1); })} disabled={used.length > 0}>Remove</Button>}
              </div>
            </li>
          );
        })}
      </ul>
      <Button className="self-start" onClick={() => set((d) => { d.measures.push({ key: key('measure'), name: '', unit: '', precision: 0, context: '', direction: 'higher' }); })}>Add measurement</Button>
    </Panel>
  );
}

/** Read-only roadmap with the reason for each status. Shared by the editor preview and previous versions. */
export function Roadmap({ def, ev, loops }: { def: StudioDef; ev: EvidenceRow[] | Array<Parameters<typeof criterionProgress>[2][number]>; loops: Set<string> }) {
  const st = skillStatuses(def, ev);
  const name = (k: string) => allSkills(def).find((s) => s.key === k)?.name ?? k;
  return (
    <ol className="m-0 pl-[var(--space-lg)] flex flex-col gap-[var(--space-md)]">
      {def.stages.map((stage) => (
        <li key={stage.key}>
          <p className="m-0 font-[number:var(--weight-medium)]">{stage.name}</p>
          {stage.skills.length === 0 ? <p className="m-0 text-text-muted">No skills yet.</p> : (
            <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
              {stage.skills.map((s) => {
                let reason: string;
                if (loops.has(s.key)) reason = 'Cannot calculate · prerequisite loop';
                else if (!s.criteria.length) reason = `${SKILL_LABEL[st.get(s.key)!] === 'Demonstrated' ? 'Demonstrated' : 'No criteria yet'}`;
                else {
                  const status = st.get(s.key)!;
                  const unmet = s.requires.filter((r) => st.get(r) !== 'demonstrated');
                  if (status === 'blocked') reason = `Blocked · requires ${unmet.map(name).join(', ')}`;
                  else if (status === 'demonstrated') reason = 'Demonstrated';
                  else {
                    const c = s.criteria.find((x) => { const p = criterionProgress(x, s.key, ev); return p.have < p.need; })!;
                    const p = criterionProgress(c, s.key, ev);
                    reason = `Ready to demonstrate · ${p.have} of ${p.need} qualifying take${p.need === 1 ? '' : 's'}`;
                  }
                }
                return (
                  <li key={s.key}>
                    {s.name} <span className="text-text-muted">· {reason}</span>
                    {s.criteria.map((c) => <span key={c.key} className="block text-text-muted text-[length:var(--size-caption)] pl-[var(--space-md)]">{c.text || 'Untitled criterion'} · {criterionSummary(c, def)}</span>)}
                  </li>
                );
              })}
            </ul>
          )}
        </li>
      ))}
    </ol>
  );
}

export function EvidenceLine({ e, versions }: { e: EvidenceRow; versions: DefVersion[] }) {
  const def = versions.find((v) => v.version === e.defVersion)?.def;
  const c = def ? allSkills(def).find((s) => s.key === e.skill)?.criteria.find((x) => x.key === e.criterion) : undefined;
  const m = c?.measure ? def!.measures.find((x) => x.key === c.measure!.key) : undefined;
  return <span>{longDate(e.observedOn)}{e.value !== null && ` · ${fmt(e.value, m)}`}{e.qualityOk === true && c?.quality ? ` · ${c.quality} confirmed` : ''} · v{e.defVersion}{e.note ? ` · ${e.note}` : ''}</span>;
}
