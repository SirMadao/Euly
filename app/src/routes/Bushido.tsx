import { nightSky } from '../ui/NightSky';
// Bushido (design/screens/bushido.md): principles, commitments and reflections in Dan's words.
// Dan decides what an experience meant. Nothing here earns XP, completes a quest, builds a streak
// or grows an attribute, and the screen works the same with gamification off.
import { BookOpen, Compass, NotebookPen, Target } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { COMMITMENT_LABEL, REFLECTION_PROMPTS, learningDayKey, newId, openOrder, reviewText, type Commitment, type CommitmentEvent, type Principle, type RecordRef, type Reflection } from '@euly/shared';
import {
  createCommitment, deleteReflection, linkablePages, listCommitments, listPrinciples, listReflections, savePrinciple, saveReflection, updateCommitment
} from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { studioHref } from './Studio';

type Sel =
  | { kind: 'commitment'; id: string } | { kind: 'principle'; id: string } | { kind: 'reflection'; id: string }
  | { kind: 'new-commitment'; principleId: string | null } | { kind: 'new-principle' } | { kind: 'new-reflection'; commitmentId: string | null; principleId: string | null }
  | null;

const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' });
const short = (s: string, n = 60) => (s.length > n ? `${s.slice(0, n)}…` : s);

export function Bushido() {
  const now = useNow(60_000);
  const today = learningDayKey(now);
  const commitments = useLive(listCommitments);
  const principles = useLive(listPrinciples);
  const reflections = useLive(listReflections);
  const [sel, setSel] = useState<Sel>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const opener = useRef<string | null>(null);
  const open = (s: Sel, from: string) => { opener.current = from; setSel(s); setMsg(null); };
  const close = (m?: string | null) => {
    setSel(null);
    if (m) setMsg(m);
    const id = opener.current;
    requestAnimationFrame(() => (id ? document.getElementById(id) : null)?.focus());
  };

  if (!commitments.data || !principles.data || !reflections.data) return <p className="text-text-muted">Loading…</p>;
  const current = openOrder(commitments.data);
  const closed = commitments.data.filter((c) => c.status !== 'open');
  const principleName = (id: string | null) => principles.data!.find((p) => p.id === id)?.name ?? null;
  const empty = !commitments.data.length && !principles.data.length;

  const detail = sel && (
    sel.kind === 'commitment' ? <CommitmentDetail key={sel.id} c={commitments.data.find((c) => c.id === sel.id)} principles={principles.data} today={today} onBack={close} onReflect={(c) => open({ kind: 'new-reflection', commitmentId: c.id, principleId: c.principleId }, `bc-${c.id}`)} />
      : sel.kind === 'principle' ? <PrincipleDetail key={sel.id} p={principles.data.find((p) => p.id === sel.id)} commitments={commitments.data} reflections={reflections.data} onBack={close} onCommit={(p) => setSel({ kind: 'new-commitment', principleId: p.id })} onOpenReflection={(id) => setSel({ kind: 'reflection', id })} />
      : sel.kind === 'new-commitment' ? <CommitmentForm principles={principles.data.filter((p) => !p.archived)} principleId={sel.principleId} onDone={close} />
      : sel.kind === 'new-principle' ? <PrincipleForm onDone={close} />
      : sel.kind === 'reflection' ? <ReflectionEditor key={sel.id} reflection={reflections.data.find((r) => r.id === sel.id) ?? null} commitmentId={null} principleId={null} today={today} onDone={close} />
      : <ReflectionEditor reflection={null} commitmentId={sel.commitmentId} principleId={sel.principleId} today={today} onDone={close} />
  );

  return (
    <div className="euly-view euly-night hud bushido-view flex flex-col gap-[var(--space-xl)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-md)]">
        <a href="#/mission">Back to Mission Control</a>
        <div className="flex flex-wrap gap-[var(--space-xs)]">
          <Button id="bushido-new-commitment" variant="primary" onClick={() => open({ kind: 'new-commitment', principleId: null }, 'bushido-new-commitment')}>New commitment</Button>
          <Button id="bushido-write" onClick={() => open({ kind: 'new-reflection', commitmentId: null, principleId: null }, 'bushido-write')}>Write reflection</Button>
        </div>
      </div>
      {msg && <p role="status" className="m-0 text-text-muted">{msg}</p>}
      {empty && !sel && (
        <Panel icon={<Compass aria-hidden className="icon text-accent" />} className="scene onboarding journal-intro justify-center min-h-[17rem]" title="What’s one thing you’d like to follow through on?">
          {nightSky}
      <svg aria-hidden="true" className="illustration gate" viewBox="0 0 400 300" fill="none">
        <path fill="#100d26" d="M30 260 102 233 160 240 199 227 262 236 331 243 400 275V300H0Z"/>
        <path fill="#251333" stroke="#f3b9fb" strokeWidth="1.5" d="M103 55H124L114 245H87ZM276 55H297L313 245H286Z"/>
        <path fill="#150f29" d="M74 75H136V85H74ZM264 75H326V85H264ZM183 67H217V121H183ZM52 105H348V120H52Z"/>
        <path fill="#180e29" stroke="#ffbef4" strokeWidth="2" d="M17 23Q200 65 383 23L357 53Q200 87 43 53Z"/>
        <path d="M40 55Q200 89 360 55M58 106H343" stroke="#ec7f99" strokeWidth="4"/>
        <path d="M115 122Q200 172 285 122" stroke="#251432" strokeWidth="5"/>
        <path d="M143 136l-3 10 4 1-4 8 6 1-3 6M255 136l3 10-4 1 4 8-6 1 3 6M184 145v9h4l-4 8h4v8M217 145v9h-4l4 8h-4v8" stroke="#fff3db" strokeWidth="3"/>
        <path d="M168 240H232M160 247H240M152 256H248M139 268H261M121 284H279" stroke="#ac83ce" strokeWidth="4"/>
      </svg>
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button id="bushido-empty-commit" variant="primary" onClick={() => open({ kind: 'new-commitment', principleId: null }, 'bushido-empty-commit')}>Write a commitment</Button>
            <Button id="bushido-empty-principle" onClick={() => open({ kind: 'new-principle' }, 'bushido-empty-principle')}>Add a principle</Button>
          </div>
        </Panel>
      )}
      <div className="grid gap-[var(--space-xl)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] [&>div:empty]:hidden [&>div:empty+div]:col-span-full">
        <div className={`flex flex-col gap-[var(--space-xl)] ${sel ? 'max-lg:hidden' : ''}`}>
          {!empty && (
            <Panel icon={<Target aria-hidden className="icon text-accent" />} className="[&_li]:rounded-control [&_li]:p-[var(--space-sm)] [&_li]:bg-surface-raised" title="Current commitments">
              {current.length === 0 ? <p className="m-0 text-text-muted">No open commitments.</p> : (
                <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
                  {current.map((c) => (
                    <li key={c.id} className="flex flex-col">
                      <button id={`bc-${c.id}`} type="button" className="text-left bg-transparent border-0 p-0 min-h-[var(--layout-target)] text-text cursor-pointer" onClick={() => open({ kind: 'commitment', id: c.id }, `bc-${c.id}`)}>
                        <span className="font-[number:var(--weight-medium)]">{c.action}</span>
                      </button>
                      <span className="text-text-muted text-[length:var(--size-caption)]">{[principleName(c.principleId) && `Principle · ${principleName(c.principleId)}`, reviewText(c.reviewOn, today)].filter(Boolean).join(' · ') || 'Open'}</span>
                    </li>
                  ))}
                </ul>
              )}
              {closed.length > 0 && (
                <details>
                  <summary className="min-h-[var(--layout-target)] cursor-pointer">Kept and released ({closed.length})</summary>
                  <ul className="m-0 pl-[var(--space-lg)]">{closed.map((c) => <li key={c.id}><button id={`bc-${c.id}`} type="button" className="text-left bg-transparent border-0 p-0 min-h-[var(--layout-target)] text-accent underline cursor-pointer" onClick={() => open({ kind: 'commitment', id: c.id }, `bc-${c.id}`)}>{short(c.action)}</button> · {COMMITMENT_LABEL[c.status]}</li>)}</ul>
                </details>
              )}
            </Panel>
          )}
          {!empty && (
            <Panel icon={<BookOpen aria-hidden className="icon text-accent" />} title="Principles" actions={<Button id="bushido-add-principle" onClick={() => open({ kind: 'new-principle' }, 'bushido-add-principle')}>Add a principle</Button>}>
              {principles.data.length === 0 ? <p className="m-0 text-text-muted">No principles yet.</p> : (
                <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
                  {principles.data.map((p) => (
                    <li key={p.id}>
                      <button id={`bp-${p.id}`} type="button" className="text-left bg-transparent border-0 p-0 min-h-[var(--layout-target)] text-text cursor-pointer" onClick={() => open({ kind: 'principle', id: p.id }, `bp-${p.id}`)}>
                        <span className="font-[number:var(--weight-medium)]">{p.name}</span>{p.archived ? ' · Archived' : ''}
                      </button>
                      {p.sentence && <p className="m-0 text-text-muted">{p.sentence}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          )}
        </div>
        <div className="flex flex-col gap-[var(--space-xl)]">
          {detail}
          <Panel icon={<NotebookPen aria-hidden className="icon text-accent" />} title="Reflections">
            {reflections.data.length === 0 ? (
              <div className="flex flex-col gap-[var(--space-sm)]">
                <p className="m-0 text-text-muted">A blank page whenever you want one.</p>
                <div><Button id="bushido-first-reflection" onClick={() => open({ kind: 'new-reflection', commitmentId: null, principleId: null }, 'bushido-first-reflection')}>Write reflection</Button></div>
              </div>
            ) : (
              <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
                {reflections.data.map((r) => (
                  <li key={r.id}><button id={`br-${r.id}`} type="button" className="text-left bg-transparent border-0 p-0 min-h-[var(--layout-target)] text-accent underline cursor-pointer" onClick={() => open({ kind: 'reflection', id: r.id }, `br-${r.id}`)}>{longDate(r.writtenOn)} · {r.title || 'Untitled'}</button></li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}

// ---------- commitments ----------

function RefPicker({ value, onChange }: { value: RecordRef | null; onChange: (r: RecordRef | null) => void }) {
  const pages = useLive(linkablePages);
  return (
    <Field label="Supporting record (optional)">
      <select className={inputClass} value={value?.id ?? ''} onChange={(e) => {
        const p = pages.data?.find((x) => x.id === e.target.value);
        onChange(p ? { kind: 'forge-page', id: p.id, label: `${p.studioName} · ${p.title}`, href: studioHref(p.studioId, `page:${p.id}`) } : null);
      }}>
        <option value="">None</option>
        {value && !pages.data?.some((p) => p.id === value.id) && <option value={value.id}>{value.label} (source unavailable)</option>}
        {(pages.data ?? []).map((p) => <option key={p.id} value={p.id}>{p.studioName} · {p.title}</option>)}
      </select>
    </Field>
  );
}

function CommitmentForm({ principles, principleId, onDone }: { principles: Principle[]; principleId: string | null; onDone: (m?: string | null) => void }) {
  const [id] = useState(newId);
  const [action, setAction] = useState('');
  const [pid, setPid] = useState(principleId ?? '');
  const [reviewOn, setReviewOn] = useState('');
  const [ref, setRef] = useState<RecordRef | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel title="New commitment">
      <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (e) => {
        e.preventDefault();
        if (!action.trim()) { setErr('Write the action in your own words.'); return; }
        try { await createCommitment({ id, action, principleId: pid || null, reviewOn: reviewOn || null, ref }); onDone('Commitment saved.'); }
        catch (x) { setErr(`Not saved: ${(x as Error).message}. Your words are still here.`); }
      }}>
        <Field label="What will you do?" error={err}><textarea rows={2} className={`${inputClass} py-[var(--space-sm)]`} value={action} onChange={(e) => setAction(e.target.value)} autoFocus placeholder="After my next rapid game, write down the first position where I felt unsure." /></Field>
        <Field label="Principle (optional)"><select className={inputClass} value={pid} onChange={(e) => setPid(e.target.value)}><option value="">None</option>{principles.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Field label="Review date (optional): an invitation to reconsider"><input type="date" className={inputClass} value={reviewOn} onChange={(e) => setReviewOn(e.target.value)} /></Field>
        <RefPicker value={ref} onChange={setRef} />
        <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save commitment</Button><Button onClick={() => onDone(null)}>Cancel</Button></div>
      </form>
    </Panel>
  );
}

const EVENT_TEXT: Record<CommitmentEvent['what'], string> = { created: 'Made', edited: 'Edited', kept: 'Marked kept', released: 'Released', reopened: 'Reopened', 'review-date': 'New review date' };

function CommitmentDetail({ c, principles, today, onBack, onReflect }: { c: Commitment | undefined; principles: Principle[]; today: string; onBack: (m?: string | null) => void; onReflect: (c: Commitment) => void }) {
  const [mode, setMode] = useState<'view' | 'kept' | 'released' | 'revisit' | 'edit' | 'date'>('view');
  const [note, setNote] = useState('');
  const [action, setAction] = useState(c?.action ?? '');
  const [reviewOn, setReviewOn] = useState(c?.reviewOn ?? '');
  const [ref, setRef] = useState<RecordRef | null>(c?.ref ?? null);
  const [err, setErr] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [mode]);
  const pages = useLive(linkablePages);
  if (!c) return <Panel title="Commitment unavailable"><p className="m-0">It was removed in another window.</p><Button onClick={() => onBack(null)}>Back to commitments</Button></Panel>;
  const principle = principles.find((p) => p.id === c.principleId);
  const refGone = c.ref && pages.data && !pages.data.some((p) => p.id === c.ref!.id);
  const apply = async (change: Parameters<typeof updateCommitment>[1], event: CommitmentEvent, done: string) => {
    setErr(null);
    if (!(await updateCommitment(c, change, event))) { setErr('This commitment changed in another window. Its latest version is shown; nothing was changed.'); setMode('view'); return; }
    setNote(''); setMode('view'); setStatus(done);
  };
  const noteField = <Field label="Note (optional)"><textarea rows={2} className={`${inputClass} py-[var(--space-sm)]`} value={note} onChange={(e) => setNote(e.target.value)} /></Field>;
  const label = short(c.action, 40);
  return (
    <Panel>
      <div className="flex flex-col gap-[var(--space-sm)]">
        <Button className="self-start" onClick={() => onBack(null)}>Back to commitments</Button>
        <h2 ref={heading} tabIndex={-1} className="m-0">{c.action}</h2>
        <p className="m-0 text-text-muted">{COMMITMENT_LABEL[c.status]}{principle ? ` · Principle · ${principle.name}${principle.archived ? ' (archived)' : ''}` : ''}{c.reviewOn ? ` · ${reviewText(c.reviewOn, today)}` : ''}</p>
        {c.ref && <p className="m-0">{refGone ? <>Supporting record: {c.ref.label} · <span className="text-text-muted">Source unavailable</span></> : <>Supporting record: <a href={c.ref.href}>{c.ref.label}</a></>}</p>}
        {status && <p role="status" className="m-0 text-text-muted">{status}</p>}
        {err && <Alert tone="warning">{err}</Alert>}
        {mode === 'view' && (
          <div className="flex flex-wrap gap-[var(--space-xs)]">
            {c.status === 'open' ? (
              <>
                <Button aria-label={`Mark ${label} kept`} onClick={() => setMode('kept')}>Mark kept</Button>
                <Button aria-label={`Revisit ${label}`} onClick={() => setMode('revisit')}>Revisit</Button>
                <Button aria-label={`Release ${label}`} onClick={() => setMode('released')}>Release</Button>
              </>
            ) : <Button aria-label={`Undo: reopen ${label}`} onClick={() => apply({ status: 'open' }, { at: Date.now(), what: 'reopened' }, 'Reopened.')}>Undo · reopen</Button>}
            <Button onClick={() => onReflect(c)}>Write reflection</Button>
          </div>
        )}
        {(mode === 'kept' || mode === 'released') && (
          <div className="flex flex-col gap-[var(--space-sm)]">
            {noteField}
            <div className="flex gap-[var(--space-sm)]">
              <Button variant="primary" onClick={() => apply({ status: mode }, { at: Date.now(), what: mode, ...(note.trim() ? { note: note.trim() } : {}) }, mode === 'kept' ? 'Marked kept.' : 'Released.')}>{mode === 'kept' ? 'Mark kept' : 'Release'}</Button>
              <Button onClick={() => setMode('view')}>Cancel</Button>
            </div>
          </div>
        )}
        {mode === 'revisit' && (
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button onClick={() => setMode('edit')}>Edit this commitment</Button>
            <Button onClick={() => setMode('date')}>Choose another review date</Button>
            <Button onClick={() => setMode('view')}>Cancel</Button>
          </div>
        )}
        {mode === 'edit' && (
          <div className="flex flex-col gap-[var(--space-sm)]">
            <p className="m-0 text-text-muted">Before: {c.action}</p>
            <Field label="What will you do?"><textarea rows={2} className={`${inputClass} py-[var(--space-sm)]`} value={action} onChange={(e) => setAction(e.target.value)} /></Field>
            <RefPicker value={ref} onChange={setRef} />
            {noteField}
            <div className="flex gap-[var(--space-sm)]">
              <Button variant="primary" disabled={!action.trim()} onClick={() => apply({ action, ref }, { at: Date.now(), what: 'edited', action: action.trim(), ...(note.trim() ? { note: note.trim() } : {}) }, 'Commitment updated.')}>Save change</Button>
              <Button onClick={() => setMode('view')}>Cancel</Button>
            </div>
          </div>
        )}
        {mode === 'date' && (
          <div className="flex flex-col gap-[var(--space-sm)]">
            <p className="m-0 text-text-muted">Before: {c.reviewOn ? longDate(c.reviewOn) : 'no review date'}</p>
            <Field label="Review date (leave empty for none)"><input type="date" className={inputClass} value={reviewOn} onChange={(e) => setReviewOn(e.target.value)} /></Field>
            {noteField}
            <div className="flex gap-[var(--space-sm)]">
              <Button variant="primary" onClick={() => apply({ reviewOn: reviewOn || null }, { at: Date.now(), what: 'review-date', reviewOn: reviewOn || null, ...(note.trim() ? { note: note.trim() } : {}) }, 'Review date changed.')}>Save date</Button>
              <Button onClick={() => setMode('view')}>Cancel</Button>
            </div>
          </div>
        )}
        <h3 className="m-0">History</h3>
        <ul className="m-0 pl-[var(--space-lg)]">
          {c.history.map((h, i) => (
            <li key={i}>{new Date(h.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Europe/London' })} · {EVENT_TEXT[h.what]}{h.action && h.what !== 'created' ? ` · “${h.action}”` : ''}{h.what === 'review-date' ? ` · ${h.reviewOn ? longDate(h.reviewOn) : 'none'}` : ''}{h.note ? ` · ${h.note}` : ''}</li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

// ---------- principles ----------

function PrincipleForm({ onDone, existing }: { onDone: (m?: string | null) => void; existing?: Principle }) {
  const [id] = useState(() => existing?.id ?? newId());
  const [name, setName] = useState(existing?.name ?? '');
  const [sentence, setSentence] = useState(existing?.sentence ?? '');
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel title={existing ? `Edit ${existing.name}` : 'Add a principle'}>
      <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) { setErr('Give it a short name.'); return; }
        try { await savePrinciple({ id, name, sentence, archived: existing?.archived ?? false }); onDone(existing ? 'Principle updated.' : 'Principle saved.'); }
        catch (x) { setErr(`Not saved: ${(x as Error).message}.`); }
      }}>
        <Field label="Name" error={err}><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Curiosity" /></Field>
        <Field label="In your words (optional)"><textarea rows={2} className={`${inputClass} py-[var(--space-sm)]`} value={sentence} onChange={(e) => setSentence(e.target.value)} placeholder="Look at my own idea before checking the engine." /></Field>
        <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save principle</Button><Button onClick={() => onDone(null)}>Cancel</Button></div>
      </form>
    </Panel>
  );
}

function PrincipleDetail({ p, commitments, reflections, onBack, onCommit, onOpenReflection }: { p: Principle | undefined; commitments: Commitment[]; reflections: Reflection[]; onBack: (m?: string | null) => void; onCommit: (p: Principle) => void; onOpenReflection: (id: string) => void }) {
  const [editing, setEditing] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => heading.current?.focus(), [editing]);
  if (!p) return <Panel title="Principle unavailable"><Button onClick={() => onBack(null)}>Back to principles</Button></Panel>;
  if (editing) return <PrincipleForm existing={p} onDone={() => setEditing(false)} />;
  const linked = commitments.filter((c) => c.principleId === p.id);
  const refl = reflections.filter((r) => r.principleId === p.id || linked.some((c) => c.id === r.commitmentId));
  return (
    <Panel>
      <div className="flex flex-col gap-[var(--space-sm)]">
        <Button className="self-start" onClick={() => onBack(null)}>Back to principles</Button>
        <h2 ref={heading} tabIndex={-1} className="m-0">{p.name}{p.archived ? ' · Archived' : ''}</h2>
        {p.sentence && <p className="m-0">{p.sentence}</p>}
        <div className="flex flex-wrap gap-[var(--space-xs)]">
          {!p.archived && <Button onClick={() => onCommit(p)}>Make a commitment from it</Button>}
          <Button onClick={() => setEditing(true)}>Rename or reword</Button>
          <Button onClick={() => savePrinciple({ ...p, archived: !p.archived })}>{p.archived ? 'Restore' : 'Archive'}</Button>
        </div>
        {linked.length > 0 && <><h3 className="m-0">Commitments</h3><ul className="m-0 pl-[var(--space-lg)]">{linked.map((c) => <li key={c.id}>{c.action} · {COMMITMENT_LABEL[c.status]}</li>)}</ul></>}
        {refl.length > 0 && <><h3 className="m-0">Reflections</h3><ul className="m-0 pl-[var(--space-lg)]">{refl.map((r) => <li key={r.id}><button type="button" className="bg-transparent border-0 p-0 min-h-[var(--layout-target)] text-accent underline cursor-pointer" onClick={() => onOpenReflection(r.id)}>{longDate(r.writtenOn)} · {r.title || 'Untitled'}</button></li>)}</ul></>}
      </div>
    </Panel>
  );
}

// ---------- reflections ----------

function ReflectionEditor({ reflection, commitmentId, principleId, today, onDone }: { reflection: Reflection | null; commitmentId: string | null; principleId: string | null; today: string; onDone: (m?: string | null) => void }) {
  const [id] = useState(() => reflection?.id ?? newId());
  const [base, setBase] = useState<number | null>(reflection?.version ?? null);
  const [title, setTitle] = useState(reflection?.title ?? '');
  const [body, setBody] = useState(reflection?.body ?? '');
  const [writtenOn] = useState(reflection?.writtenOn ?? today);
  const [newer, setNewer] = useState<Reflection | null>(null);
  const [leave, setLeave] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const dirty = title !== (reflection?.title ?? '') || body !== (reflection?.body ?? '');
  const area = useRef<HTMLTextAreaElement>(null);
  const insert = (p: string) => { setBody((b) => (b.trim() ? `${b.replace(/\s+$/, '')}\n\n${p}\n` : `${p}\n`)); area.current?.focus(); };
  return (
    <Panel title={reflection ? `${longDate(writtenOn)} · ${reflection.title || 'Untitled'}` : 'Write reflection'}>
      <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (e) => {
        e.preventDefault();
        if (!body.trim()) { setErr('Write at least a sentence, or cancel.'); return; }
        setErr(null);
        try {
          const r = await saveReflection({ id, title, body, writtenOn, commitmentId: reflection?.commitmentId ?? commitmentId, principleId: reflection?.principleId ?? principleId }, base);
          if (r.ok) onDone('Reflection saved.');
          else setNewer(r.newer);
        } catch (x) { setErr(`Not saved: ${(x as Error).message}. Your text is still here.`); }
      }}>
        <Field label="Title (optional)"><input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Reviewing a loss" /></Field>
        <div className="flex flex-wrap gap-[var(--space-xs)]" aria-label="Optional prompts" role="group">
          {REFLECTION_PROMPTS.map((p) => <Button key={p} onClick={() => insert(p)}>{p}</Button>)}
        </div>
        <Field label="Reflection" error={err}><textarea ref={area} rows={8} className={`${inputClass} py-[var(--space-sm)]`} value={body} onChange={(e) => setBody(e.target.value)} autoFocus={!reflection} /></Field>
        {newer && (
          <div role="alert" className="flex flex-col gap-[var(--space-sm)] rounded-control border border-warning p-[var(--space-md)]">
            <p className="m-0">Another window saved this reflection while you were writing. Both texts are here; nothing was replaced.</p>
            <p className="m-0 text-text-muted">Saved in the other window:</p>
            <p className="m-0 whitespace-pre-wrap">{newer.body}</p>
            <div className="flex flex-wrap gap-[var(--space-sm)]">
              <Button onClick={() => { setBase(newer.version); setNewer(null); }}>Keep mine (replace the other)</Button>
              <Button onClick={() => { setTitle(newer.title); setBody(newer.body); setBase(newer.version); setNewer(null); }}>Use the other window’s text</Button>
            </div>
          </div>
        )}
        {leave ? (
          <div role="alertdialog" aria-label="Discard draft?" className="flex flex-wrap items-center gap-[var(--space-sm)]">
            <span>Discard your changes?</span>
            <Button onClick={() => setLeave(false)}>Keep editing</Button>
            <Button onClick={() => onDone(null)}>Discard draft</Button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button variant="primary" type="submit" disabled={!!newer}>Save</Button>
            <Button onClick={() => (dirty ? setLeave(true) : onDone(null))}>Cancel</Button>
            {reflection && <Button onClick={async () => { await deleteReflection(reflection.id); onDone('Reflection deleted.'); }}>Delete</Button>}
          </div>
        )}
      </form>
    </Panel>
  );
}
