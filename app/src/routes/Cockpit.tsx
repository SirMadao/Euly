import { useEffect, useMemo, useState } from 'react';
import { focusSpans, learningDayStart, nextLearningDayStart, newId } from '@euly/shared';
import { listActivities, recomputeXp, saveCapture, sessionsBetween, xpStatus } from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Button, Panel } from '../ui/kit';
import { clock, duration } from '../ui/format';
import { readout, useSession } from './Sanctuary';
import { totalMs } from '@euly/shared';

export function Cockpit() {
  const now = useNow(1000);
  const dayStart = learningDayStart(now);
  const dayEnd = nextLearningDayStart(dayStart);
  const activities = useLive(() => listActivities(true));
  const today = useLive(() => sessionsBetween(dayStart, dayEnd), [dayStart]);
  const { session, intervals, state } = useSession(now);
  const minute = Math.floor(now / 60000);
  useEffect(() => {
    void recomputeXp();
  }, [minute]);
  const xp = useLive(xpStatus);

  const totals = useMemo(() => {
    if (!today.data || !activities.data) return null;
    const kind = new Map(activities.data.map((a) => [a.id, a.kind]));
    const spans = focusSpans(today.data.sessions, today.data.intervals, dayStart, dayEnd, now);
    return {
      study: totalMs(spans.filter((s) => kind.get(s.activityId) === 'study')),
      practice: totalMs(spans.filter((s) => kind.get(s.activityId) === 'practice'))
    };
  }, [today.data, activities.data, dayStart, dayEnd, now]);

  const running = state.kind !== 'idle' && state.kind !== 'complete';
  const r = readout(state, session, intervals, now);
  const current = activities.data?.find((a) => a.id === session?.activityId);
  const dateLabel = new Date(dayStart).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

  return (
    <div className="flex flex-col gap-[var(--space-xl)]">
      <p className="m-0 text-text-muted">{dateLabel}</p>
      <div className="grid gap-[var(--space-xl)] xl:grid-cols-2">
        <Panel title={running ? current?.name ?? 'Session' : 'No active session'} actions={<a href="#/sanctuary" className="text-accent">{running ? 'Open Sanctuary' : 'Choose an activity'}</a>}>
          {running && (
            <>
              <p className="m-0 text-text-muted">{session!.mode[0]!.toUpperCase() + session!.mode.slice(1)} · {r.phase}</p>
              <div className="clock text-[length:var(--size-clock-compact)] leading-none" role="timer" aria-label={`${r.phase} clock`}>{clock(r.clock)}</div>
              {r.sub && <p className="m-0 text-text-muted clock">{r.sub}</p>}
            </>
          )}
        </Panel>
        <Panel title="Today's totals">
          <div className="flex gap-[var(--space-xl)]">
            <div><p className="m-0 text-text-muted">Study</p><p className="m-0 clock text-[length:var(--size-section)]">{totals ? duration(totals.study) : '…'}</p></div>
            <div><p className="m-0 text-text-muted">Practice</p><p className="m-0 clock text-[length:var(--size-section)]">{totals ? duration(totals.practice) : '…'}</p></div>
          </div>
          {xp.data ? (
            <div>
              <p className="m-0">Level {xp.data.level} · {xp.data.intoLevel} / {xp.data.needed} XP</p>
              <progress className="w-full" value={xp.data.intoLevel} max={xp.data.needed} aria-label={`Level ${xp.data.level}: ${xp.data.intoLevel} of ${xp.data.needed} XP`} />
            </div>
          ) : (
            <p className="m-0 text-text-muted">Level unavailable</p>
          )}
        </Panel>
        <Panel title="Calendar" description="Connects to Google Calendar in week 2.">
          <p className="m-0 text-text-muted">Not connected yet.</p>
        </Panel>
        <div className="flex flex-col gap-[var(--space-xl)]">
          <Panel title="Academy revision priorities" description="Arrives with the topic-tracker sync in week 2.">
            <p className="m-0 text-text-muted">Not connected yet.</p>
          </Panel>
          <Panel title="Forge practice suggestions" description="Arrives with Forge in week 3.">
            <p className="m-0 text-text-muted">Not built yet.</p>
          </Panel>
        </div>
      </div>
      <QuickCapture />
    </div>
  );
}

function QuickCapture() {
  const [text, setText] = useState('');
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [status, setStatus] = useState<{ tone: 'success' | 'danger'; msg: string } | null>(null);
  const [saving, setSaving] = useState(false);
  return (
    <Panel title="Quick capture" actions={<a href="#/inbox" className="text-accent">Open Inbox</a>}>
      <label className="sr-only" htmlFor="capture">Quick capture</label>
      <textarea id="capture" rows={3} className="rounded-control border border-border bg-canvas text-text p-[var(--space-md)]" value={text} onChange={(e) => setText(e.target.value)} placeholder="Write a note…" />
      <div className="flex items-center gap-[var(--space-md)]">
        <Button
          variant="primary"
          disabled={!text.trim() || saving}
          onClick={async () => {
            const id = pendingId ?? newId();
            setPendingId(id);
            setSaving(true);
            try {
              await saveCapture(id, text.trim());
              setText('');
              setPendingId(null);
              setStatus({ tone: 'success', msg: 'Saved on this device.' });
            } catch (e) {
              setStatus({ tone: 'danger', msg: `Not saved: ${(e as Error).message}. Your text is still here.` });
            } finally {
              setSaving(false);
              document.getElementById('capture')?.focus();
            }
          }}
        >
          Save
        </Button>
        {status && <span role="status" style={{ color: `var(--${status.tone})` }}>{status.msg}</span>}
      </div>
    </Panel>
  );
}

