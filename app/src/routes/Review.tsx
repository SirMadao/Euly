// Sanctuary · Session review (design/screens/session-review.md).
import { useEffect, useMemo, useRef, useState } from 'react';
import { REASON_TEXT, addedXp, clockIssues, correctionError, londonInstant, londonParts, trimError, trimIntervals, type DayImpact, type Interval } from '@euly/shared';
import { correctSession, getReview, keepSession, listActivities, pendingReviews, previewSession, trimSession, type DecideResult, type Review } from '../db/repo';
import { useLive } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { duration } from '../ui/format';

const zoned = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZoneName: 'short', hourCycle: 'h23' });
/** "11 Dec, 03:40 GMT": London time with its offset, so repeated local times stay distinct. */
export const at = (ms: number) => zoned.format(ms);
const dayLabel = (key: string) => new Date(key + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const pad = (n: number) => String(n).padStart(2, '0');
/** London wall time for a datetime-local input, and back. */
const toInput = (ms: number) => { const p = londonParts(ms); return `${p.y}-${pad(p.mo)}-${pad(p.d)}T${pad(p.h)}:${pad(p.mi)}`; };
const fromInput = (v: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v); return m ? londonInstant(+m[1]!, +m[2]!, +m[3]!, +m[4]!, +m[5]!) : NaN; };
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '+0');

function useSessionParam() {
  const read = () => new URLSearchParams(location.hash.split('?')[1] ?? '').get('session');
  const [id, setId] = useState(read);
  useEffect(() => {
    const on = () => setId(read());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  return id;
}

export function ReviewSession() {
  const id = useSessionParam();
  if (!id) return <PendingList />;
  return <ReviewOne key={id} id={id} />;
}

function PendingList() {
  const pending = useLive(pendingReviews);
  const acts = useLive(() => listActivities(true));
  if (!pending.data) return <p className="text-text-muted">Loading…</p>;
  if (!pending.data.length) return <Panel title="All sessions reviewed" className="self-start w-full max-w-[36rem]"><a className="btn-link self-start" href="#/xp">Open XP history</a></Panel>;
  return (
    <Panel title="Sessions awaiting review">
      <ul className="m-0 pl-[var(--space-lg)]">
        {pending.data.map((p) => <li key={p.sessionId}><a href={`#/review?session=${p.sessionId}`}>{acts.data?.find((a) => a.id === p.activityId)?.name ?? 'Session'} · {at(p.startedAt)}</a></li>)}
      </ul>
    </Panel>
  );
}

type Mode = { kind: 'view' } | { kind: 'trim'; from: string; to: string } | { kind: 'correct'; intervalId: string; from: string; to: string };

function ReviewOne({ id }: { id: string }) {
  const review = useLive(() => getReview(id), [id]);
  const acts = useLive(() => listActivities(true));
  const [mode, setMode] = useState<Mode>({ kind: 'view' });
  const [msg, setMsg] = useState<{ tone: 'danger' | 'warning' | 'success'; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkedAt, setCheckedAt] = useState(Date.now());
  const receipt = useRef<HTMLDivElement>(null);
  const r = review.data;

  // The candidate for the current mode: original intervals, a trim, or a correction.
  const candidate = useMemo((): { ivs: Interval[]; from: number; to: number; error: string | null } | null => {
    if (!r) return null;
    const from0 = r.session.startedAt, to0 = r.session.endedAt ?? r.observed.finishAt;
    if (mode.kind === 'trim') {
      // An unchanged minute keeps the recorded instant (inputs show whole minutes).
      const f = mode.from === toInput(from0) ? from0 : fromInput(mode.from), t = mode.to === toInput(to0) ? to0 : fromInput(mode.to);
      const error = trimError(r.session, f, t);
      return error ? { ivs: r.intervals, from: from0, to: to0, error } : { ivs: trimIntervals(r.intervals, f, t).kept, from: f, to: t, error: null };
    }
    if (mode.kind === 'correct') {
      const f = fromInput(mode.from), t = fromInput(mode.to);
      const error = correctionError(r.intervals, mode.intervalId, f, t, Date.now());
      if (error) return { ivs: r.intervals, from: from0, to: to0, error };
      const ivs = r.intervals.map((i) => (i.id === mode.intervalId ? { ...i, startAt: f, endAt: t } : i));
      return { ivs, from: Math.min(...ivs.map((i) => i.startAt)), to: Math.max(...ivs.map((i) => i.endAt ?? i.startAt)), error: null };
    }
    return { ivs: r.intervals, from: from0, to: to0, error: null };
  }, [r, mode]);

  const kept = useLive(async () => (r ? previewSession(r.session.id, r.intervals, r.session.startedAt, r.session.endedAt ?? r.observed.finishAt) : null), [r, checkedAt]);
  const draft = useLive(async () => (r && candidate && mode.kind !== 'view' && !candidate.error ? previewSession(r.session.id, candidate.ivs, candidate.from, candidate.to) : null), [r, candidate, checkedAt]);

  useEffect(() => {
    if (r?.decision && msg?.tone === 'success') receipt.current?.focus();
  }, [r?.decision, msg]);

  if (review.error) return <Alert>{review.error}</Alert>;
  if (review.data === undefined) return <p className="text-text-muted">Loading…</p>;
  if (!r) return <Panel title="Session not found"><a href="#/review">Sessions awaiting review</a></Panel>;

  const act = acts.data?.find((a) => a.id === r.session.activityId);
  const kind = r.intervals[0]?.kind ?? act?.kind ?? 'study';
  const issues = (r.reasons.includes('clock') || r.reasons.includes('restored')) && !r.decision ? clockIssues(r.observed, checkedAt, at, r.reasons) : [];
  const disputed = new Set(issues.map((i) => i.intervalId).filter(Boolean) as string[]);
  const unresolved = issues.length > 0;
  const focusMs = r.intervals.filter((i) => i.phase === 'focus' && !disputed.has(i.id)).reduce((n, i) => n + ((i.endAt ?? i.startAt) - i.startAt), 0);
  const end = r.session.endedAt ?? r.observed.finishAt;
  const game = kept.data?.game ?? true;

  async function run(fn: () => Promise<DecideResult>) {
    setBusy(true);
    setMsg(null);
    try {
      const out = await fn();
      if (out === 'changed') {
        setCheckedAt(Date.now());
        setMsg({ tone: 'warning', text: 'Something changed since this preview. Check the updated figures and confirm again.' });
      } else {
        setMode({ kind: 'view' });
        setMsg({ tone: 'success', text: out === 'already' ? 'This session was already settled in another window.' : 'Session settled.' });
      }
    } catch (e) {
      setMsg({ tone: 'danger', text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const header = (
    <>
      <p className="m-0">{act?.name ?? 'Session'} / {kind === 'study' ? 'Study' : 'Practice'}</p>
      <p className="m-0 text-text-muted">{at(r.session.startedAt)} to {unresolved ? 'time needs checking' : at(end)} · {duration(focusMs)} focus{unresolved ? ' (known-good time only)' : ''}</p>
    </>
  );

  if (r.decision) {
    return (
      <Panel title="Session reviewed">
        <div ref={receipt} tabIndex={-1} className="flex flex-col gap-[var(--space-sm)]">
          {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
          {header}
          <p className="m-0">{r.decision === 'kept' ? 'Recorded time kept.' : r.decision === 'trimmed' ? 'Trimmed and saved.' : 'Corrected times saved.'} {r.decidedAt && <span className="text-text-muted">· {at(r.decidedAt)}</span>}</p>
          {game && kept.data && <p className="m-0">Credited: {kept.data.days.map((d) => `${dayLabel(d.key)} ${d.sessionMs ? duration(d.sessionMs) : '0 min'}`).join(' · ')}</p>}
          <div className="flex gap-[var(--space-md)]"><a href="#/xp">View XP history</a><a href="#/review">Other reviews</a></div>
        </div>
      </Panel>
    );
  }

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      {msg && <Alert tone={msg.tone}>{msg.text}</Alert>}
      <Panel title="Review session" actions={<a className="btn-link" href="#/sanctuary">Back to timer</a>}>
        {header}
        <p className="m-0">Review requested: {r.reasons.map((x) => REASON_TEXT[x]).join(', and ')}.</p>
        {unresolved && (
          <div role="alert" className="flex flex-col gap-[var(--space-xs)] rounded-control border border-[color:var(--warning)] p-[var(--space-md)]">
            <p className="m-0 font-semibold" style={{ color: 'var(--warning)' }}>Time needs checking · XP pending</p>
            {issues.map((i, k) => <p key={k} className="m-0">{i.message}.</p>)}
            <p className="m-0 text-text-muted">The disputed span shows as Duration unknown and XP unavailable until you enter corrected times.</p>
          </div>
        )}
        <h3 className="m-0 text-[length:var(--size-section)]">Recorded intervals</h3>
        <ol className="m-0 pl-[var(--space-lg)]">
          {r.intervals.map((i) => (
            <li key={i.id}>
              {i.phase === 'focus' ? 'Focus' : 'Break'} · {at(i.startAt)} to {disputed.has(i.id) ? 'unknown' : at(i.endAt ?? i.startAt)} · {disputed.has(i.id) ? 'Duration unknown · XP unavailable' : duration((i.endAt ?? i.startAt) - i.startAt)}
            </li>
          ))}
        </ol>
        {!unresolved && kept.data && <Impact days={kept.data.days} game={game} label="If kept" />}
        {mode.kind === 'view' && (
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            {!unresolved && <Button variant="primary" disabled={busy || !kept.data} onClick={() => run(() => keepSession(r.session.id, kept.data!.rev))}>Keep recorded time</Button>}
            {!unresolved && <Button onClick={() => setMode({ kind: 'trim', from: toInput(r.session.startedAt), to: toInput(end) })}>Review and trim</Button>}
            {unresolved && <Button onClick={() => { setCheckedAt(Date.now()); review.reload(); }}>Check device clock and recheck</Button>}
            {unresolved && <Button variant="primary" onClick={() => { const iv = r.intervals.find((i) => disputed.has(i.id)) ?? r.intervals.at(-1)!; setMode({ kind: 'correct', intervalId: iv.id, from: toInput(iv.startAt), to: '' }); }}>Enter corrected times</Button>}
            <a href="#/sanctuary" className="self-center">Review later</a>
          </div>
        )}
      </Panel>

      {mode.kind !== 'view' && candidate && (
        <Panel title={mode.kind === 'trim' ? 'Trim session' : 'Enter corrected times'} description={mode.kind === 'trim' ? 'Move either end inward. Removed time becomes an untracked gap.' : 'Use dated times in UK time. The original readings are kept with the correction.'}>
          <div className="flex flex-wrap gap-[var(--space-lg)]">
            <Field label={mode.kind === 'trim' ? 'Start' : 'Corrected start'}>
              <input type="datetime-local" className={inputClass} value={mode.from} onChange={(e) => setMode({ ...mode, from: e.target.value })} />
            </Field>
            <Field label={mode.kind === 'trim' ? 'Finish' : 'Corrected finish'} error={candidate.error && (mode.kind === 'trim' || mode.to) ? candidate.error : null}>
              <input type="datetime-local" className={inputClass} value={mode.to} onChange={(e) => setMode({ ...mode, to: e.target.value })} />
            </Field>
          </div>
          {draft.data && kept.data && <Impact days={draft.data.days} before={unresolved ? undefined : kept.data.days} game={game} label={mode.kind === 'trim' ? 'If trimmed' : 'If corrected'} />}
          <div className="flex flex-wrap gap-[var(--space-sm)]">
            <Button
              variant="primary"
              disabled={busy || !!candidate.error || !draft.data}
              onClick={() => run(() => (mode.kind === 'trim' ? trimSession(r, candidate.from, candidate.to, draft.data!.rev) : correctSession(r, mode.intervalId, fromInput(mode.from), fromInput(mode.to), draft.data!.rev)))}
            >
              Apply correction
            </Button>
            <Button onClick={() => setMode({ kind: 'view' })}>Cancel</Button>
          </div>
        </Panel>
      )}
    </div>
  );
}

/** Day-by-day comparison. XP columns are omitted while gamification is off. */
function Impact({ days, before, game, label }: { days: DayImpact[]; before?: DayImpact[]; game: boolean; label: string }) {
  const add = addedXp(days);
  const prev = before ? addedXp(before) : null;
  return (
    <div className="flex flex-col gap-[var(--space-xs)]">
      <table className="w-full text-left border-collapse">
        <caption className="sr-only">Effect of this session by learning day</caption>
        <thead className="text-text-muted text-[length:var(--size-caption)]">
          <tr>
            <th scope="col">Learning day</th>
            <th scope="col">{before ? 'Recorded → ' + label.replace('If ', '') : 'Recorded focus'}</th>
            {game && <th scope="col">Already settled*</th>}
            {game && before && <th scope="col">If kept*</th>}
            {game && <th scope="col">{label}*</th>}
          </tr>
        </thead>
        <tbody>
          {days.map((d) => {
            const b = before?.find((x) => x.key === d.key);
            return (
              <tr key={d.key} className="border-t border-border">
                <th scope="row" className="font-normal">{dayLabel(d.key)}</th>
                <td className="clock">{b ? `${duration(b.sessionMs)} → ` : ''}{duration(d.sessionMs)}</td>
                {game && <td className="clock">{d.settledXp} XP</td>}
                {game && b && <td className="clock">{b.afterXp} XP</td>}
                {game && <td className="clock">{d.afterXp === d.settledXp && d.sessionMs >= 60000 ? '0 XP · daily limit reached' : `${d.afterXp} XP`}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {game && (
        <p className="m-0 text-text-muted text-[length:var(--size-caption)]">
          * Day totals. This session would add {signed(add)} XP{days.length > 1 ? ` across the ${days.length} days` : ''}{prev !== null ? ` (${signed(prev)} if kept)` : ''}.
        </p>
      )}
    </div>
  );
}
