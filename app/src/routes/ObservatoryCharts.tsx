import './chart-panels.css';
// Observatory charts (ChatGPT request 2026-12-12, references 18-observatory 1-5): data, calculations
// and interactions only. Styling is deliberately plain and uses existing tokens; ChatGPT owns the final
// visual pass. Every chart has a "View table" twin built from the same rows, and every figure comes from
// recorded facts (credited focus, Rhythm sleep, Chronos blocks, the saved calendar day).
import { useMemo, useState, type ReactNode } from 'react';
import {
  allocation, clipTo, dayRows, focusSpans, learningDayKey, learningDayStart, londonInstant, londonParts, monthlySeries, nextLearningDayStart,
  nights, shareBy, weekStart, yearHeatmap, type CalEvent, type FocusSpan
} from '@euly/shared';
import { focusFacts, listActivities, listBlocks, listSleep, type Activity } from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Panel, Swatch } from '../ui/kit';
import { duration, time } from '../ui/format';
import { cachedToday } from './CalendarPanel';
import { Table, Tabs, ViewToggle } from './Observatory';

const DAY = 86400000;
type Group = 'activity' | 'kind';
const KIND_COLOUR: Record<string, string> = { study: 'var(--accent)', practice: 'var(--success)' };
const SLEEP_COLOUR = 'var(--text-muted)';
const UNTRACKED_COLOUR = 'var(--surface-raised)';
const hours = (ms: number) => `${(ms / 3600000).toFixed(1)} h`;
const pct = (x: number) => `${Math.round(x * 100)}%`;
const dayLabel = (key: string) => new Date(`${key}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

type Names = { label: (k: string) => string; colour: (k: string) => string; group: (s: FocusSpan) => string };
function namer(acts: Activity[], g: Group): Names {
  const by = new Map(acts.map((a) => [a.id, a]));
  if (g === 'kind') return { group: (s) => s.kind, label: (k) => (k === 'study' ? 'Study' : k === 'practice' ? 'Practice' : k), colour: (k) => KIND_COLOUR[k] ?? special(k) };
  return {
    group: (s) => s.activityId,
    label: (k) => by.get(k)?.name ?? (k === 'Sleep' || k === 'Untracked' ? k : 'Deleted activity'),
    colour: (k) => (by.get(k) ? `var(--subject-${by.get(k)!.colour})` : special(k))
  };
}
const special = (k: string) => (k === 'Sleep' ? SLEEP_COLOUR : k === 'Untracked' ? UNTRACKED_COLOUR : 'var(--border)');

function Seg<T extends string>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: Array<[T, string]> }) {
  return (
    <div role="group" aria-label={label} className="seg flex flex-wrap gap-[var(--space-xs)]">
      {options.map(([v, l]) => <Button key={v} aria-pressed={value === v} variant={value === v ? 'primary' : 'secondary'} onClick={() => set(v)}>{l}</Button>)}
    </div>
  );
}

function Stepper({ label, onPrev, onNext, nextDisabled, children }: { label: string; onPrev: () => void; onNext: () => void; nextDisabled?: boolean; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-[var(--space-sm)]">
      <Button onClick={onPrev} aria-label={`Previous ${label}`}>‹</Button>
      <strong aria-live="polite">{children}</strong>
      <Button onClick={onNext} disabled={nextDisabled} aria-label={`Next ${label}`}>›</Button>
    </div>
  );
}

/** Shared readout for hover and keyboard focus, so nothing is only available on hover. */
function useReadout() {
  const [text, setText] = useState('');
  const bind = (t: string) => ({ onMouseEnter: () => setText(t), onFocus: () => setText(t), onMouseLeave: () => setText(''), onBlur: () => setText(''), tabIndex: 0, 'aria-label': t });
  const out = <p className="obs-readout m-0 min-h-[1.5em] text-text-muted text-[length:var(--size-caption)]" aria-live="polite">{text}</p>;
  return { bind, out };
}

const HOUR_TICKS = [4, 8, 12, 16, 20, 0, 4];
function Axis() {
  return (
    <div className="obs-axis flex justify-between text-text-muted text-[length:var(--size-caption)]" aria-hidden>
      {HOUR_TICKS.map((h, i) => <span key={i}>{String(h).padStart(2, '0')}:00</span>)}
    </div>
  );
}

type Bar = { from: number; to: number; colour: string; text: string };
function Track({ bars, bind, height = 18, label }: { bars: Bar[]; bind: ReturnType<typeof useReadout>['bind']; height?: number; label: string }) {
  return (
    <div role="list" aria-label={label} className="obs-track relative w-full rounded-control" style={{ height, background: 'var(--surface-raised)' }}>
      {bars.map((b, i) => (
        <span key={i} role="listitem" {...bind(b.text)} className="obs-bar absolute top-0 bottom-0 rounded-control"
          style={{ left: `${b.from * 100}%`, width: `max(2px, ${(b.to - b.from) * 100}%)`, background: b.colour }} />
      ))}
    </div>
  );
}

// ---------------- 1. Day lanes ----------------

function DayLanes({ spans, acts, sleep, now }: { spans: FocusSpan[]; acts: Activity[]; sleep: ReturnType<typeof nights>; now: number }) {
  const today = learningDayStart(now);
  const [start, setStart] = useState(today);
  const end = nextLearningDayStart(start);
  const [table, setTable] = useState(false);
  const r = useReadout();
  const n = namer(acts, 'activity');
  const blocks = useLive(() => listBlocks(start, end), [start]);
  const cal = useLive(() => (start === today ? cachedToday(now) : Promise.resolve(null)), [start, today]);
  const focus = clipTo(dayRows(spans, start, end)[0]?.segments ?? [], start, end);
  const sleepSegs = clipTo(sleep.filter((x) => x.bed && x.wake).map((x) => ({ start: x.bed!.at, end: x.wake!.at })), start, end);
  const planned = clipTo((blocks.data ?? []).map((b) => ({ start: b.startAt, end: b.endAt, title: b.title, activityId: b.activityId })), start, end);
  const events = clipTo(((cal.data ?? []) as CalEvent[]).filter((e) => !e.allDay).map((e) => ({ start: e.start, end: e.end, title: e.title })), start, end);
  const sum = (xs: Array<{ start: number; end: number }>) => xs.reduce((t, x) => t + Math.min(x.end, end) - Math.max(x.start, start), 0);
  const lanes: Array<{ name: string; total: number; count: number; bars: Bar[]; note?: string }> = [
    { name: 'Focus', total: sum(focus), count: new Set(focus.map((f) => f.sessionId)).size, bars: focus.map((f) => ({ from: f.from, to: f.to, colour: n.colour(f.activityId), text: `${n.label(f.activityId)} ${time(f.start)}–${time(f.end)}, ${duration(f.end - f.start)}` })) },
    { name: 'Sleep', total: sum(sleepSegs), count: sleepSegs.length, bars: sleepSegs.map((s) => ({ from: s.from, to: s.to, colour: SLEEP_COLOUR, text: `Asleep ${time(s.start)}–${time(s.end)}` })), note: 'From Rhythm bed and wake entries' },
    { name: 'Planned', total: sum(planned), count: planned.length, bars: planned.map((b) => ({ from: b.from, to: b.to, colour: b.activityId ? n.colour(b.activityId) : 'var(--accent)', text: `Planned: ${b.title} ${time(b.start)}–${time(b.end)}` })), note: 'Chronos blocks' },
    { name: 'Calendar', total: sum(events), count: events.length, bars: events.map((e) => ({ from: e.from, to: e.to, colour: 'var(--accent)', text: `${e.title} ${time(e.start)}–${time(e.end)}` })), note: start === today ? (cal.data ? 'Saved calendar day' : 'No calendar connected') : 'Calendar is only kept for today' }
  ];
  const key = learningDayKey(start);
  return (
    <Panel title="Day timeline" description="One learning day, 04:00 to 04:00, as stacked lanes" aside={<ViewToggle table={table} onChange={setTable} label="Day timeline" />}>
      <div className="flex flex-wrap items-center gap-[var(--space-md)]">
        <Stepper label="day" onPrev={() => setStart(learningDayStart(start - 1))} onNext={() => setStart(end)} nextDisabled={start >= today}>{dayLabel(key)}</Stepper>
        {start !== today && <Button variant="secondary" onClick={() => setStart(today)}>Today</Button>}
      </div>
      {table ? (
        <Table caption={`Lanes for ${dayLabel(key)}`} head={['Lane', 'Total', 'Entries', 'Source']} rows={lanes.map((l) => [l.name, duration(l.total), String(l.count), l.note ?? 'Credited sessions'])} />
      ) : (
        <div className="flex flex-col gap-[var(--space-sm)]">
          <div className="day-axis"><Axis /></div>
          {lanes.map((l) => (
            <div key={l.name} className="obs-lane grid gap-[var(--space-sm)] items-center" style={{ gridTemplateColumns: '6rem 1fr 6rem' }}>
              <span>{l.name}</span>
              <Track bars={l.bars} bind={r.bind} label={`${l.name} lane`} />
              <span className="clock text-right">{duration(l.total)}</span>
            </div>
          ))}
          {r.out}
        </div>
      )}
    </Panel>
  );
}

// ---------------- 2. Month timelines ----------------

function monthBounds(y: number, m: number) {
  const ny = m === 12 ? y + 1 : y, nm = m === 12 ? 1 : m + 1;
  return { from: londonInstant(y, m, 1, 4), to: londonInstant(ny, nm, 1, 4) };
}

function MonthTimelines({ spans, acts, now }: { spans: FocusSpan[]; acts: Activity[]; now: number }) {
  const p = londonParts(now);
  const [ym, setYm] = useState({ y: p.y, m: p.mo });
  const [table, setTable] = useState(false);
  const r = useReadout();
  const n = namer(acts, 'activity');
  const { from, to } = monthBounds(ym.y, ym.m);
  const rows = dayRows(spans, from, Math.min(to, nextLearningDayStart(learningDayStart(now))));
  const shift = (d: number) => { const m0 = ym.m - 1 + d; setYm({ y: ym.y + Math.floor(m0 / 12), m: ((m0 % 12) + 12) % 12 + 1 }); };
  const total = rows.reduce((t, x) => t + x.total, 0);
  const active = rows.filter((x) => x.total > 0).length;
  const label = new Date(Date.UTC(ym.y, ym.m - 1, 15)).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
  return (
    <Panel title="Timelines" description="Each day of the month on a 04:00 to 04:00 axis" aside={<ViewToggle table={table} onChange={setTable} label="Timelines" />}>
      <Stepper label="month" onPrev={() => shift(-1)} onNext={() => shift(1)} nextDisabled={ym.y === p.y && ym.m === p.mo}>{label}</Stepper>
      <p className="m-0 text-text-muted">{duration(total)} across {active} active day{active === 1 ? '' : 's'}{active ? ` · ${duration(total / Math.max(1, rows.length))} a day on average` : ''}</p>
      {table ? (
        <Table caption={`Focus per day, ${label}`} head={['Day', 'Focus', 'Sessions']} rows={[...rows].reverse().map((d) => [dayLabel(d.key), duration(d.total), String(new Set(d.segments.map((s) => s.sessionId)).size)])} />
      ) : (
        <div className="flex flex-col gap-[2px]">
          <div className="grid gap-[var(--space-sm)]" style={{ gridTemplateColumns: '6.5rem 1fr 5.5rem' }}><span /><Axis /><span /></div>
          {[...rows].reverse().map((d) => (
            <div key={d.key} className="grid gap-[var(--space-sm)] items-center" style={{ gridTemplateColumns: '6.5rem 1fr 5.5rem' }}>
              <span className="text-[length:var(--size-caption)]">{dayLabel(d.key)}</span>
              <Track height={12} label={`Focus on ${dayLabel(d.key)}`} bind={r.bind}
                bars={d.segments.map((s) => ({ from: s.from, to: s.to, colour: n.colour(s.activityId), text: `${dayLabel(d.key)}: ${n.label(s.activityId)} ${time(s.start)}–${time(s.end)}` }))} />
              <span className="clock text-right text-[length:var(--size-caption)]">{d.total ? duration(d.total) : '–'}</span>
            </div>
          ))}
          {r.out}
        </div>
      )}
    </Panel>
  );
}

// ---------------- donut ----------------

function Donut({ parts, colour, label, centre, bind }: { parts: Array<{ key: string; ms: number; text: string }>; colour: (k: string) => string; label: string; centre: ReactNode; bind: ReturnType<typeof useReadout>['bind'] }) {
  const total = parts.reduce((t, p) => t + p.ms, 0);
  const R = 42, C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="obs-donut relative" style={{ width: 180, height: 180 }}>
      <svg viewBox="0 0 100 100" width="180" height="180" role="list" aria-label={label}>
        <circle cx="50" cy="50" r={R} fill="none" stroke="var(--surface-raised)" strokeWidth="12" />
        {total > 0 && parts.filter((p) => p.ms > 0).map((p) => {
          const len = (p.ms / total) * C;
          const el = <circle key={p.key} role="listitem" {...bind(p.text)} cx="50" cy="50" r={R} fill="none" stroke={colour(p.key)} strokeWidth="12"
            strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 50 50)" />;
          acc += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">{centre}</div>
    </div>
  );
}

// ---------------- 3. Study insights ----------------

type Range = '7' | '14' | '30' | 'year' | 'all';
function StudyInsights({ spans, acts, now }: { spans: FocusSpan[]; acts: Activity[]; now: number }) {
  const [range, setRange] = useState<Range>('7');
  const [group, setGroup] = useState<Group>('activity');
  const [table, setTable] = useState(false);
  const r = useReadout();
  const n = namer(acts, group);
  const end = nextLearningDayStart(learningDayStart(now));
  const first = spans.reduce((m, s) => Math.min(m, s.start), end);
  const from = range === 'all' ? learningDayStart(first) : range === 'year' ? londonInstant(londonParts(now).y, 1, 1, 4) : end - Number(range) * DAY;
  const shares = shareBy(spans, from, end, n.group);
  const total = shares.reduce((t, s) => t + s.ms, 0);
  return (
    <Panel title="Study insights" description="Where credited focus went in the chosen range" aside={<ViewToggle table={table} onChange={setTable} label="Study insights" />}>
      <div className="flex flex-wrap gap-[var(--space-md)]">
        <Seg label="Range" value={range} set={setRange} options={[['7', '7D'], ['14', '14D'], ['30', '30D'], ['year', 'Year'], ['all', 'All time']]} />
        <Seg label="Group by" value={group} set={setGroup} options={[['activity', 'By activity'], ['kind', 'By kind']]} />
      </div>
      {table ? (
        <Table caption="Focus share" head={['Group', 'Time', 'Share']} rows={shares.map((s) => [n.label(s.key), duration(s.ms), pct(s.share)])} foot={['Total', duration(total), total ? '100%' : '0%']} />
      ) : total === 0 ? <p className="m-0 text-text-muted">No credited focus in this range.</p> : (
        <div className="flex flex-wrap gap-[var(--space-lg)] items-center">
          <Donut parts={shares.map((s) => ({ ...s, text: `${n.label(s.key)}: ${duration(s.ms)}, ${pct(s.share)}` }))} colour={n.colour} label="Focus share" bind={r.bind}
            centre={<><span className="clock">{hours(total)}</span><span className="text-text-muted text-[length:var(--size-caption)]">total</span></>} />
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)] flex-1 min-w-[14rem]">
            {shares.map((s) => (
              <li key={s.key} className="flex flex-col gap-[2px]">
                <span className="flex justify-between gap-[var(--space-sm)]"><span>{n.label(s.key)}</span><span className="clock">{pct(s.share)} · {duration(s.ms)}</span></span>
                <span className="block h-[6px] rounded-control" style={{ background: 'var(--surface-raised)' }}><span className="block h-full rounded-control" style={{ width: pct(s.share), background: n.colour(s.key) }} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {!table && r.out}
      <Heatmap spans={spans} now={now} />
      <SessionLog spans={spans} acts={acts} from={from} to={end} />
    </Panel>
  );
}

function Heatmap({ spans, now }: { spans: FocusSpan[]; now: number }) {
  const thisYear = londonParts(now).y;
  const firstYear = spans.length ? londonParts(Math.min(...spans.map((s) => s.start))).y : thisYear;
  const [year, setYear] = useState(thisYear);
  const r = useReadout();
  const h = useMemo(() => yearHeatmap(spans, year), [spans, year]);
  const weeks = Math.max(...h.cells.map((c) => c.week)) + 1;
  const todayKey = learningDayKey(now);
  return (
    <section aria-label="Yearly focus heatmap" className="flex flex-col gap-[var(--space-sm)]">
      <div className="flex flex-wrap items-center justify-between gap-[var(--space-sm)]">
        <h3 className="m-0 text-[length:var(--size-body)]">Yearly focus heatmap</h3>
        <label className="flex items-center gap-[var(--space-xs)]">Year
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="obs-select">
            {Array.from({ length: thisYear - Math.min(firstYear, thisYear) + 1 }, (_, i) => thisYear - i).map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </label>
      </div>
      <p className="m-0 text-text-muted">{h.activeDays} active day{h.activeDays === 1 ? '' : 's'} · {duration(h.total)}</p>
      <div className="overflow-x-auto">
        <div role="grid" aria-label={`Focus per day in ${year}`} className="obs-heat grid gap-[2px]" style={{ gridTemplateRows: 'repeat(7, 11px)', gridTemplateColumns: `repeat(${weeks}, 11px)`, gridAutoFlow: 'column' }}>
          {h.cells.map((c) => (
            <span key={c.key} role="gridcell" {...(c.key <= todayKey ? r.bind(`${dayLabel(c.key)} ${c.key.slice(0, 4)}: ${c.ms ? duration(c.ms) : 'no focus'}`) : { 'aria-label': `${dayLabel(c.key)}: future` })}
              data-level={c.level} className="obs-heat-cell rounded-[2px]"
              style={{ gridRow: c.weekday + 1, gridColumn: c.week + 1, background: c.level ? `color-mix(in oklab, var(--accent) ${[0, 25, 50, 75, 100][c.level]}%, var(--surface-raised))` : 'var(--surface-raised)', opacity: c.key > todayKey ? 0.4 : 1 }} />
          ))}
        </div>
      </div>
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Less → more<span className="sr-only">. Shades rank each active day against the others in the year.</span></p>
      {r.out}
    </section>
  );
}

function SessionLog({ spans, acts, from, to }: { spans: FocusSpan[]; acts: Activity[]; from: number; to: number }) {
  const n = namer(acts, 'activity');
  const [limit, setLimit] = useState(20);
  const sessions = useMemo(() => {
    const by = new Map<string, { id: string; activityId: string; kind: string; start: number; end: number; ms: number }>();
    for (const s of spans) {
      if (s.end <= from || s.start >= to) continue;
      const x = by.get(s.sessionId) ?? { id: s.sessionId, activityId: s.activityId, kind: s.kind, start: s.start, end: s.end, ms: 0 };
      x.start = Math.min(x.start, s.start); x.end = Math.max(x.end, s.end); x.ms += s.end - s.start;
      by.set(s.sessionId, x);
    }
    return [...by.values()].sort((a, b) => b.start - a.start);
  }, [spans, from, to]);
  return (
    <section aria-label="Session logs" className="flex flex-col gap-[var(--space-sm)]">
      <h3 className="m-0 text-[length:var(--size-body)]">Session logs</h3>
      {sessions.length === 0 ? <p className="m-0 text-text-muted">No sessions in this range.</p> : (
        <>
          <Table caption={`${sessions.length} session${sessions.length === 1 ? '' : 's'}, newest first`} head={['Session', 'Kind', 'Start', 'End', 'Focus']}
            rows={sessions.slice(0, limit).map((s) => [<span key="n" className="inline-flex items-center gap-[var(--space-xs)]">{acts.find((a) => a.id === s.activityId) && <Swatch colour={acts.find((a) => a.id === s.activityId)!.colour} />}{n.label(s.activityId)}</span>,
              s.kind === 'study' ? 'Study' : 'Practice', `${dayLabel(learningDayKey(s.start))} ${time(s.start)}`, time(s.end), duration(s.ms)])} />
          {sessions.length > limit && <Button variant="secondary" onClick={() => setLimit(limit + 20)}>Show more</Button>}
        </>
      )}
    </section>
  );
}

// ---------------- 4. 168-hour week ----------------

function WeekAllocation({ spans, acts, sleep, now }: { spans: FocusSpan[]; acts: Activity[]; sleep: ReturnType<typeof nights>; now: number }) {
  const current = weekStart(now);
  const [start, setStart] = useState(current);
  const end = weekStart(start + 8 * DAY);
  const [group, setGroup] = useState<Group>('kind');
  const [table, setTable] = useState(false);
  const r = useReadout();
  const n = namer(acts, group);
  const a = allocation(spans, sleep, start, Math.min(end, now), n.group);
  const parts = [...a.parts.filter((p) => p.key !== 'Untracked'), { key: 'Untracked', ms: a.parts.find((p) => p.key === 'Untracked')!.ms + Math.max(0, end - Math.max(start, now)) }];
  const total = end - start;
  const label = `${dayLabel(learningDayKey(start))} – ${dayLabel(learningDayKey(end - 1))}`;
  return (
    <Panel title={`Your ${Math.round(total / 3600000)}-hour week`} description="Every hour of the week: focus, Rhythm sleep, and the rest untracked (hours still to come count as untracked)" aside={<ViewToggle table={table} onChange={setTable} label="Week allocation" />}>
      <div className="flex flex-wrap gap-[var(--space-md)] items-center">
        <Stepper label="week" onPrev={() => setStart(weekStart(start - 1))} onNext={() => setStart(end)} nextDisabled={start >= current}>{label}</Stepper>
        <Seg label="Group focus by" value={group} set={setGroup} options={[['kind', 'By kind'], ['activity', 'By activity']]} />
      </div>
      {a.sleepNights === 0 && <p className="m-0 text-text-muted">No complete Rhythm sleep entries this week, so sleep is inside Untracked.</p>}
      {table ? (
        <Table caption={`Hours, ${label}`} head={['Part', 'Hours', 'Share']} rows={parts.map((p) => [n.label(p.key), hours(p.ms), pct(p.ms / total)])} foot={['Total', hours(total), '100%']} />
      ) : (
        <div className="flex flex-wrap gap-[var(--space-lg)] items-center">
          <Donut parts={parts.map((p) => ({ ...p, text: `${n.label(p.key)}: ${hours(p.ms)}, ${pct(p.ms / total)}` }))} colour={n.colour} label="Week allocation" bind={r.bind}
            centre={<><span className="clock">{Math.round(total / 3600000)} h</span><span className="text-text-muted text-[length:var(--size-caption)]">this week</span></>} />
          <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
            {parts.map((p) => <li key={p.key} className="flex items-center gap-[var(--space-sm)]"><span aria-hidden className="inline-block w-3 h-3 rounded-full" style={{ background: n.colour(p.key) }} />{n.label(p.key)} <span className="clock text-text-muted">{hours(p.ms)} · {pct(p.ms / total)}</span></li>)}
          </ul>
        </div>
      )}
      {!table && r.out}
    </Panel>
  );
}

// ---------------- 5. Monthly development ----------------

function MonthlyDevelopment({ spans, acts, now }: { spans: FocusSpan[]; acts: Activity[]; now: number }) {
  const [count, setCount] = useState(12);
  const [group, setGroup] = useState<Group>('activity');
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [table, setTable] = useState(false);
  const r = useReadout();
  const n = namer(acts, group);
  const { months, keys } = monthlySeries(spans, now, count, n.group);
  const shown = keys.filter((k) => !hidden.has(k));
  const max = Math.max(1, ...months.flatMap((m) => shown.map((k) => m.values[k] ?? 0))) / 3600000;
  const top = Math.max(1, Math.ceil(max));
  const W = 600, H = 220, L = 36, B = 24, T = 8, Rp = 8;
  const x = (i: number) => L + (months.length === 1 ? (W - L - Rp) / 2 : (i * (W - L - Rp)) / (months.length - 1));
  const y = (ms: number) => T + (H - T - B) * (1 - ms / 3600000 / top);
  const toggle = (k: string) => { const s = new Set(hidden); s.has(k) ? s.delete(k) : s.add(k); setHidden(s); };
  return (
    <Panel title="Monthly development" description="Hours of credited focus per month" aside={<ViewToggle table={table} onChange={setTable} label="Monthly development" />}>
      <div className="flex flex-wrap gap-[var(--space-md)]">
        <Seg label="Months" value={String(count) as '6' | '12' | '24'} set={(v) => setCount(Number(v))} options={[['6', '6 months'], ['12', '12 months'], ['24', '24 months']]} />
        <Seg label="Lines" value={group} set={(g) => { setGroup(g); setHidden(new Set()); }} options={[['activity', 'By activity'], ['kind', 'By kind']]} />
      </div>
      {table ? (
        <Table caption="Hours per month" head={['Month', ...keys.map(n.label)]} rows={[...months].reverse().map((m) => [m.label, ...keys.map((k) => hours(m.values[k] ?? 0))])} />
      ) : keys.length === 0 ? <p className="m-0 text-text-muted">No credited focus in these months.</p> : (
        <>
          <div role="group" aria-label="Show or hide lines" className="flex flex-wrap gap-[var(--space-sm)]">
            {keys.map((k) => (
              <button key={k} type="button" aria-pressed={!hidden.has(k)} onClick={() => toggle(k)} className="obs-legend inline-flex items-center gap-[var(--space-xs)]">
                <span aria-hidden className="inline-block w-3 h-3 rounded-full" style={{ background: n.colour(k) }} />{n.label(k)}
              </button>
            ))}
          </div>
          <div className="trend-frame">
          <svg viewBox={`0 0 ${W} ${H}`} className="obs-lines w-full h-auto" role="img" aria-label="Hours per month line chart; use the points or View table for values">
            {[0, 0.5, 1].map((f) => (
              <g key={f}><line x1={L} x2={W - Rp} y1={T + (H - T - B) * (1 - f)} y2={T + (H - T - B) * (1 - f)} stroke="var(--surface-raised)" />
                <text x={L - 4} y={T + (H - T - B) * (1 - f) + 4} textAnchor="end" fontSize="10" fill="var(--text-muted)">{(top * f).toFixed(top < 4 ? 1 : 0)} h</text></g>
            ))}
            {months.map((m, i) => <text key={m.key} x={x(i)} y={H - 6} textAnchor="middle" fontSize="10" fill="var(--text-muted)">{m.label}</text>)}
            {shown.map((k) => (
              <g key={k}>
                <polyline fill="none" stroke={n.colour(k)} strokeWidth="2" points={months.map((m, i) => `${x(i)},${y(m.values[k] ?? 0)}`).join(' ')} />
                {months.map((m, i) => <circle key={m.key} {...r.bind(`${n.label(k)}, ${m.label}: ${hours(m.values[k] ?? 0)}`)} cx={x(i)} cy={y(m.values[k] ?? 0)} r="4" fill={n.colour(k)} className="obs-point" />)}
              </g>
            ))}
          </svg>
          </div>
          {r.out}
        </>
      )}
    </Panel>
  );
}

// ---------------- page ----------------

export function ObservatoryCharts() {
  const tabs = <Tabs current="charts" />;
  const now = useNow(60000);
  const minute = Math.floor(now / 60000);
  const facts = useLive(() => focusFacts(Date.now()), [minute]);
  const acts = useLive(() => listActivities(true));
  const sleep = useLive(listSleep);
  // Credited focus only: settled intervals, never a running or awaiting-review stopwatch.
  const spans = useMemo(() => (facts.data ? focusSpans(facts.data.settled, 0, now + 1, now) : []), [facts.data, minute]);
  const night = useMemo(() => nights(sleep.data ?? []), [sleep.data]);
  const error = facts.error ?? acts.error ?? sleep.error;
  if (error) return <Alert>Observatory couldn't read your records: {error}</Alert>;
  const ready = facts.data && acts.data && sleep.data;
  return (
    <div className="euly-view euly-night hud observatory-view observatory-charts flex flex-col gap-[var(--space-lg)]">
      {tabs}
      {!ready ? <p className="text-text-muted">Loading…</p> : (
        <>
          <DayLanes spans={spans} acts={acts.data!} sleep={night} now={now} />
          <MonthTimelines spans={spans} acts={acts.data!} now={now} />
          <StudyInsights spans={spans} acts={acts.data!} now={now} />
          <WeekAllocation spans={spans} acts={acts.data!} sleep={night} now={now} />
          <MonthlyDevelopment spans={spans} acts={acts.data!} now={now} />
        </>
      )}
    </div>
  );
}
