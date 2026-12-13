// Athlete (design/screens/athlete.md, design/mockups-v3/athlete.png): repeatable football tests with
// dated results, the last drill battery as a radar with its table, personal records, a tactics board,
// the current programme and dated recovery notes. Functional styling only; ChatGPT owns the visual pass.
// No XP by design: results are evidence, not rewards.
import './drill-radar.css';
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import {
  KIND_BETTER, KIND_LABEL, KIND_UNIT, RECOVERY_LABEL, STARTER_TESTS, bestOf, clampPos, formatResult, lastBattery, latestOf, londonDate, newId, parseBoard,
  removePlayer, resultProblem, type AthleteResult, type AthleteTest, type Board, type RecoveryKind, type TestKind
} from '@euly/shared';
import {
  archiveTest, deleteRecovery, deleteResult, deleteTest, getMeta, listRecovery, listResults, listTests, saveRecovery, saveResult, saveTest, setMeta
} from '../db/repo';
import { useLive, useNow } from '../ui/hooks';
import { Alert, Button, Field, Panel, inputClass } from '../ui/kit';
import { attachImage, useMediaUrl } from '../files/media';
import { Table, ViewToggle } from './Observatory';

const PROFILE = 'athlete.profile';
const PROGRAMME = 'athlete.programme';
const BOARD = 'athlete.board';
type Profile = { sport: string; photo: string | null };
type Programme = { title: string; detail: string; updatedAt: number } | null;
const dateLabel = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
const readJson = async <T,>(key: string, fallback: T): Promise<T> => { const raw = await getMeta(key); try { return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; } };

export function Athlete() {
  const now = useNow(60000);
  const today = londonDate(now);
  const tests = useLive(listTests);
  const results = useLive(listResults);
  const recovery = useLive(listRecovery);
  const profile = useLive(() => readJson<Profile>(PROFILE, { sport: 'Football', photo: null }));
  const programme = useLive(() => readJson<Programme>(PROGRAMME, null));
  const board = useLive(async () => parseBoard(await getMeta(BOARD)));
  const [selected, setSelected] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const error = tests.error ?? results.error ?? recovery.error ?? profile.error ?? programme.error ?? board.error;
  if (error) return <Alert>Athlete couldn't read your records: {error}</Alert>;
  if (!tests.data || !results.data || !recovery.data || !profile.data || !board.data || programme.data === undefined) return <p className="text-text-muted">Loading…</p>;
  const active = tests.data.filter((t) => !t.archived);
  const sel = tests.data.find((t) => t.id === selected) ?? null;
  return (
    <div className="euly-view euly-night hud athlete-view flex flex-col gap-[var(--space-lg)]">
      <ProfileHeader profile={profile.data} />
      {logging || active.length === 0 ? (
        <LogResult tests={tests.data} today={today} onDone={() => setLogging(false)} onStart={() => setLogging(true)} empty={active.length === 0} />
      ) : (
        <div className="flex flex-wrap gap-[var(--space-sm)]"><Button variant="primary" onClick={() => setLogging(true)}>Log a drill</Button></div>
      )}
      <div className="athlete-top grid gap-[var(--space-lg)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1.2fr)]">
        <PhotoPanel profile={profile.data} />
        <BatteryPanel tests={tests.data} results={results.data} onAxis={setSelected} />
        <BoardPanel board={board.data} />
      </div>
      <div className="athlete-bottom grid gap-[var(--space-lg)] md:grid-cols-2 xl:grid-cols-4">
        <ProgrammePanel programme={programme.data} />
        <LogPanel tests={tests.data} results={results.data} onOpen={setSelected} />
        <RecordsPanel tests={active} results={results.data} onOpen={setSelected} />
        <RecoveryPanel entries={recovery.data} today={today} />
      </div>
      {sel && <TestHistory test={sel} results={results.data} onClose={() => setSelected(null)} />}
      <TestsPanel tests={tests.data} results={results.data} onOpen={setSelected} />
    </div>
  );
}

// ---------------- profile ----------------

function ProfileHeader({ profile }: { profile: Profile }) {
  const [editing, setEditing] = useState(false);
  const [sport, setSport] = useState(profile.sport);
  if (!editing) return (
    <div className="flex flex-wrap items-center gap-[var(--space-md)]">
      <p className="m-0 text-text-muted">{profile.sport || 'No sport set'}</p>
      <Button onClick={() => { setSport(profile.sport); setEditing(true); }}>Edit profile</Button>
    </div>
  );
  return (
    <form className="flex flex-wrap items-end gap-[var(--space-sm)]" onSubmit={async (e) => { e.preventDefault(); await setMeta(PROFILE, JSON.stringify({ ...profile, sport: sport.trim() })); setEditing(false); }}>
      <Field label="Sport"><input className={inputClass} value={sport} onChange={(e) => setSport(e.target.value)} autoFocus /></Field>
      <Button variant="primary" type="submit">Save</Button>
      <Button onClick={() => setEditing(false)}>Cancel</Button>
    </form>
  );
}

function PhotoPanel({ profile }: { profile: Profile }) {
  const url = useMediaUrl(profile.photo ?? '');
  const picker = useRef<HTMLInputElement>(null);
  const [err, setErr] = useState<string | null>(null);
  async function choose(f: File | undefined) {
    if (!f) return;
    const r = await attachImage(f);
    if (!r.ok) { setErr(r.reason); return; }
    setErr(null);
    await setMeta(PROFILE, JSON.stringify({ ...profile, photo: r.name }));
  }
  return (
    <Panel title="Profile photo">
      {profile.photo && url ? <img src={url} alt="Your profile photo" className="w-full h-auto max-h-[22rem] object-cover rounded-control" /> : <p className="m-0 text-text-muted">No photo. Choose one of your own; it stays on this PC.</p>}
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button onClick={() => picker.current?.click()}>{profile.photo ? 'Change photo' : 'Choose photo'}</Button>
        {profile.photo && <Button onClick={() => setMeta(PROFILE, JSON.stringify({ ...profile, photo: null }))}>Remove photo</Button>}
      </div>
      <input ref={picker} type="file" accept="image/*" className="sr-only" aria-label="Choose profile photo" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; void choose(f); }} />
      {err && <Alert tone="warning">{err}</Alert>}
    </Panel>
  );
}

// ---------------- last drill battery ----------------

function BatteryPanel({ tests, results, onAxis }: { tests: AthleteTest[]; results: AthleteResult[]; onAxis: (id: string) => void }) {
  const [table, setTable] = useState(false);
  const b = lastBattery(tests, results);
  return (
    <Panel className="drill-panel" title="Last drill battery" description={b.on ? `Target attainment · ${dateLabel(b.on)}` : 'Score tests measured on the same day'} aside={b.axes.length > 0 ? <ViewToggle table={table} onChange={setTable} label="Drill battery" /> : undefined}>
      {b.axes.length === 0 ? (
        <>
          <div className="drill-frame" aria-hidden="true">
            <div className="drill-radar relative">
              <svg viewBox="-50 -50 100 100" className="block w-full text-accent" fill="none" stroke="currentColor" strokeWidth=".5">
                <circle r="47" strokeDasharray=".5 1.6" />
                <g opacity=".55">
                  <path d="M0 0V-42M0 0L33 -26M0 0L41 9M0 0L18 38M0 0L-18 38M0 0L-41 9M0 0L-33 -26" strokeDasharray="1 1" />
                  <path d="M0 -42L33 -26 41 9 18 38 -18 38 -41 9 -33 -26Z" />
                  <path d="M0 -31.5L24.75 -19.5 30.75 6.75 13.5 28.5 -13.5 28.5 -30.75 6.75 -24.75 -19.5Z" />
                  <path d="M0 -21L16.5 -13 20.5 4.5 9 19 -9 19 -20.5 4.5 -16.5 -13Z" />
                  <path d="M0 -10.5L8.25 -6.5 10.25 2.25 4.5 9.5 -4.5 9.5 -10.25 2.25 -8.25 -6.5Z" />
                </g>
              </svg>
            </div>
          </div>
          <p className="m-0 text-text-muted text-center"><strong className="block text-text">No drill scores yet.</strong>Log three different score tests on the same day to see your radar. Timed sprints don’t count.</p>
        </>
      )
        : table ? (
          <Table caption={`Drill battery on ${dateLabel(b.on!)}`} head={['Test', 'Result', 'Protocol', 'Context']}
            rows={b.axes.map((a) => [a.test.name, formatResult(a.test, a.result.value), a.test.protocol || '—', a.result.context || '—'])} />
        ) : (
          <>
            {b.axes.length >= 3 ? <Radar axes={b.axes} onAxis={onAxis} /> : (
              <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-sm)]">
                {b.axes.map((a) => (
                  <li key={a.test.id} className="flex flex-col gap-[2px]">
                    <button type="button" className="btn-inline self-start" onClick={() => onAxis(a.test.id)}>{a.test.name} · {formatResult(a.test, a.result.value)}</button>
                    <span className="hud-meter block h-[6px] rounded-control" style={{ background: 'var(--surface-raised)' }}><span className="block h-full rounded-control" style={{ width: `${a.share * 100}%`, background: 'var(--accent)' }} /></span>
                  </li>
                ))}
              </ul>
            )}
            {b.axes.length < 3 && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">A radar needs three or more score tests on the same day; bars are shown until then.</p>}
          </>
        )}
      {b.missing.length > 0 && b.on && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Not measured that day, so left out: {b.missing.map((t) => t.name).join(', ')}.</p>}
    </Panel>
  );
}

function Radar({ axes, onAxis }: { axes: ReturnType<typeof lastBattery>['axes']; onAxis: (id: string) => void }) {
  const n = axes.length, C = 50, R = 34;
  const at = (i: number, r: number) => { const a = -Math.PI / 2 + (2 * Math.PI * i) / n; return [C + r * Math.cos(a), C + r * Math.sin(a)] as const; };
  const ring = (f: number) => axes.map((_, i) => at(i, R * f).join(',')).join(' ');
  return (
    <div className="drill-frame"><div className="drill-radar relative">
      <svg viewBox="0 0 100 100" className="hud-radar w-full max-w-[22rem] mx-auto block" role="img" aria-label={`Radar: ${axes.map((a) => `${a.test.name} ${formatResult(a.test, a.result.value)}`).join(', ')}`}>
        {[1 / 3, 2 / 3, 1].map((f) => <polygon key={f} points={ring(f)} fill="none" stroke="var(--border)" strokeWidth="0.4" />)}
        {axes.map((_, i) => { const [x, y] = at(i, R); return <line key={i} x1={C} y1={C} x2={x} y2={y} stroke="var(--border)" strokeWidth="0.4" />; })}
        <polygon points={axes.map((a, i) => at(i, R * a.share).join(',')).join(' ')} fill="color-mix(in oklab, var(--accent) 35%, transparent)" stroke="var(--accent)" strokeWidth="0.8" />
        {axes.map((a, i) => { const [x, y] = at(i, R * a.share); return <circle key={a.test.id} cx={x} cy={y} r="1.4" fill="var(--accent)" />; })}
      </svg>
      {axes.map((a, i) => {
        const [x, y] = at(i, R + 11);
        return (
          <button key={a.test.id} type="button" onClick={() => onAxis(a.test.id)} aria-label={`${a.test.name}: ${formatResult(a.test, a.result.value)}. Open its results.`}
            className="radar-axis absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center whitespace-nowrap bg-transparent border-0 cursor-pointer text-text" style={{ left: `${x}%`, top: `${y}%` }}>
            <span className="text-[length:var(--size-caption)]">{a.test.name}</span>
            <strong className="clock">{formatResult(a.test, a.result.value)}</strong>
          </button>
        );
      })}
    </div></div>
  );
}

// ---------------- tactics board ----------------

function BoardPanel({ board }: { board: Board }) {
  // Local copy is the source of truth while editing, so quick successive changes build on each other.
  // A change saved in another window (a different value from the last one written here) replaces it.
  const [b, setB] = useState(board);
  const ref = useRef(board);
  ref.current = b;
  // Every value written here; a stored board equal to one of them is this window's own save
  // coming back (possibly an older one, after a quicker newer change), so it never replaces the local copy.
  const written = useRef(new Set([JSON.stringify(board)]));
  useEffect(() => { const j = JSON.stringify(board); if (!written.current.has(j)) { written.current = new Set([j]); setB(board); } }, [board]);
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const persist = (next: Board) => { ref.current = next; setB(next); const j = JSON.stringify(next); written.current.add(j); void setMeta(BOARD, j); };
  const update = (f: (cur: Board) => Board) => persist(f(ref.current));
  const moved = (cur: Board, id: string, x: number, y: number): Board => ({ ...cur, players: cur.players.map((p) => (p.id === id ? { ...p, x: clampPos(x), y: clampPos(y) } : p)) });
  const add = (side: 'us' | 'them') => update((cur) => {
    const same = cur.players.filter((p) => p.side === side).length;
    return { ...cur, players: [...cur.players, { id: newId(), side, label: side === 'us' ? String(same + 1) : `O${same + 1}`, x: 20 + ((same * 15) % 60), y: side === 'us' ? 70 : 35 }] };
  });
  const point = (e: PointerEvent) => { const r = svg.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 }; };
  const endDrag = () => { if (drag.current) persist(ref.current); drag.current = null; };
  const keys = (id: string) => (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 2;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (d) { e.preventDefault(); update((cur) => { const p = cur.players.find((x) => x.id === id)!; return moved(cur, id, p.x + d[0]!, p.y + d[1]!); }); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); update((cur) => removePlayer(cur, id)); }
  };
  const byId = new Map(b.players.map((p) => [p.id, p]));
  return (
    <Panel title="Tactics board" description="Half-pitch, goal at the top. Drag players, or focus one and use the arrow keys (Shift for bigger steps).">
      <svg ref={svg} viewBox="0 0 100 100" className="athlete-pitch w-full h-auto rounded-control touch-none select-none" style={{ background: 'color-mix(in oklab, var(--success) 22%, var(--surface))' }}
        role="group" aria-label="Tactics board"
        onPointerMove={(e) => { if (drag.current) { const q = point(e); const next = moved(ref.current, drag.current, q.x, q.y); ref.current = next; setB(next); } }}
        onPointerUp={endDrag} onPointerLeave={endDrag}>
        <defs><marker id="ath-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="var(--text)" /></marker></defs>
        <g fill="none" stroke="var(--text-muted)" strokeWidth="0.5" aria-hidden>
          <rect x="2" y="2" width="96" height="96" />
          <rect x="22" y="2" width="56" height="18" /><rect x="36" y="2" width="28" height="6" />
          <path d="M40 20 A 12 12 0 0 0 60 20" /><circle cx="50" cy="14" r="0.6" fill="var(--text-muted)" />
          <path d="M35 98 A 15 15 0 0 1 65 98" />
        </g>
        {b.arrows.map((a) => { const f = byId.get(a.from)!, t = byId.get(a.to)!; return <line key={a.id} x1={f.x} y1={f.y} x2={t.x} y2={t.y} stroke="var(--text)" strokeWidth="0.7" markerEnd="url(#ath-arrow)" />; })}
        {b.players.map((p) => (
          <g key={p.id} tabIndex={0} role="button" aria-label={`${p.side === 'us' ? 'Teammate' : 'Opponent'} ${p.label} at ${Math.round(p.x)} across, ${Math.round(p.y)} down. Arrow keys move, Delete removes.`}
            onKeyDown={keys(p.id)} onPointerDown={(e) => { (e.target as Element).setPointerCapture?.(e.pointerId); drag.current = p.id; }} className="cursor-grab outline-none focus-visible:[&>*]:stroke-[var(--focus,white)]">
            {p.side === 'us'
              ? <circle cx={p.x} cy={p.y} r="3.2" fill="var(--accent)" stroke="var(--canvas)" strokeWidth="0.6" />
              : <rect x={p.x - 2.8} y={p.y - 2.8} width="5.6" height="5.6" fill="var(--warning)" stroke="var(--canvas)" strokeWidth="0.6" />}
            <text x={p.x} y={p.y + 1.1} textAnchor="middle" fontSize="3" fill="var(--canvas)" pointerEvents="none">{p.label}</text>
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button onClick={() => add('us')}>Add teammate (circle)</Button>
        <Button onClick={() => add('them')}>Add opponent (square)</Button>
        {b.players.length > 0 && <Button onClick={() => persist({ players: [], arrows: [] })}>Clear board</Button>}
      </div>
      {b.players.length >= 2 && (
        <div className="flex flex-wrap items-end gap-[var(--space-sm)]">
          <Field label="Pass from"><select className={inputClass} value={from} onChange={(e) => setFrom(e.target.value)}><option value="">Choose</option>{b.players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></Field>
          <Field label="to"><select className={inputClass} value={to} onChange={(e) => setTo(e.target.value)}><option value="">Choose</option>{b.players.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></Field>
          <Button disabled={!from || !to || from === to} onClick={() => { update((cur) => ({ ...cur, arrows: [...cur.arrows, { id: newId(), from, to }] })); setFrom(''); setTo(''); }}>Add arrow</Button>
        </div>
      )}
      {b.players.length > 0 && (
        <details>
          <summary className="cursor-pointer min-h-[var(--layout-target)] flex items-center">Positions and arrows as a list</summary>
          <Table caption="Players (0–100 across and down)" head={['Player', 'Side', 'Across', 'Down', '']} rows={b.players.map((p) => [
            <input key="l" aria-label={`Label for ${p.label}`} className={`${inputClass} w-[5rem]`} defaultValue={p.label} onBlur={(e) => { const v = e.target.value.trim(); if (v && v !== p.label) update((cur) => ({ ...cur, players: cur.players.map((x) => (x.id === p.id ? { ...x, label: v } : x)) })); }} />,
            p.side === 'us' ? 'Teammate' : 'Opponent',
            <input key="x" type="number" min={0} max={100} aria-label={`${p.label} across`} className={`${inputClass} w-[5rem]`} value={p.x} onChange={(e) => update((cur) => moved(cur, p.id, Number(e.target.value), p.y))} />,
            <input key="y" type="number" min={0} max={100} aria-label={`${p.label} down`} className={`${inputClass} w-[5rem]`} value={p.y} onChange={(e) => update((cur) => moved(cur, p.id, p.x, Number(e.target.value)))} />,
            <Button key="r" onClick={() => update((cur) => removePlayer(cur, p.id))}>Remove {p.label}</Button>
          ])} />
          {b.arrows.length > 0 && <ul className="m-0 pl-[var(--space-lg)]">{b.arrows.map((a) => <li key={a.id}>{byId.get(a.from)!.label} → {byId.get(a.to)!.label} <button type="button" className="btn-inline" onClick={() => update((cur) => ({ ...cur, arrows: cur.arrows.filter((x) => x.id !== a.id) }))}>Remove arrow</button></li>)}</ul>}
        </details>
      )}
    </Panel>
  );
}

// ---------------- programme, log, records, recovery ----------------

function ProgrammePanel({ programme }: { programme: Programme }) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(''), [detail, setDetail] = useState('');
  if (editing) return (
    <Panel title="Training programme">
      <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (e) => { e.preventDefault(); await setMeta(PROGRAMME, JSON.stringify(title.trim() ? { title: title.trim(), detail: detail.trim(), updatedAt: Date.now() } : null)); setEditing(false); }}>
        <Field label="Current focus"><input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Acceleration · 4 × 10 m" autoFocus /></Field>
        <Field label="Details (optional)"><textarea rows={3} className={`${inputClass} py-[var(--space-sm)]`} value={detail} onChange={(e) => setDetail(e.target.value)} /></Field>
        <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save</Button><Button onClick={() => setEditing(false)}>Cancel</Button></div>
      </form>
    </Panel>
  );
  return (
    <Panel title="Training programme">
      {programme ? <><p className="m-0 font-[number:var(--weight-medium)] text-accent">{programme.title}</p>{programme.detail && <p className="m-0 whitespace-pre-wrap">{programme.detail}</p>}</> : <p className="m-0 text-text-muted">No programme set.</p>}
      <Button className="self-start" onClick={() => { setTitle(programme?.title ?? ''); setDetail(programme?.detail ?? ''); setEditing(true); }}>{programme ? 'Change programme' : 'Set programme'}</Button>
    </Panel>
  );
}

function LogPanel({ tests, results, onOpen }: { tests: AthleteTest[]; results: AthleteResult[]; onOpen: (id: string) => void }) {
  const recent = [...results].sort((a, b) => b.on.localeCompare(a.on) || b.createdAt - a.createdAt).slice(0, 5);
  const byId = new Map(tests.map((t) => [t.id, t]));
  return (
    <Panel title="Session log">
      {recent.length === 0 ? <p className="m-0 text-text-muted">No results yet.</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
          {recent.map((r) => { const t = byId.get(r.testId)!; return (
            <li key={r.id} className="flex flex-col">
              <button type="button" className="btn-inline self-start" onClick={() => onOpen(t.id)}>{t.name} · <strong className="clock">{formatResult(t, r.value)}</strong></button>
              <span className="text-text-muted text-[length:var(--size-caption)]">{dateLabel(r.on)}{r.context ? ` · ${r.context}` : ''}</span>
            </li>
          ); })}
        </ul>
      )}
    </Panel>
  );
}

function RecordsPanel({ tests, results, onOpen }: { tests: AthleteTest[]; results: AthleteResult[]; onOpen: (id: string) => void }) {
  const rows = tests.map((t) => ({ t, best: bestOf(t, results) })).filter((x) => x.best);
  return (
    <Panel title="Personal records" description="Best result of each test; only results of the same test are compared.">
      {rows.length === 0 ? <p className="m-0 text-text-muted">No records yet.</p> : (
        <ul aria-label="Personal records" className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
          {rows.map(({ t, best }) => (
            <li key={t.id} className="flex flex-wrap justify-between gap-x-[var(--space-sm)]">
              <button type="button" className="btn-inline" onClick={() => onOpen(t.id)}>{t.name}</button>
              <strong className="clock">{formatResult(t, best!.value)}</strong>
              <span className="w-full text-text-muted text-[length:var(--size-caption)]">{dateLabel(best!.on)}</span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

function RecoveryPanel({ entries, today }: { entries: Awaited<ReturnType<typeof listRecovery>>; today: string }) {
  const [adding, setAdding] = useState(false);
  const [kind, setKind] = useState<RecoveryKind>('recovery');
  const [text, setText] = useState(''), [on, setOn] = useState(today);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel title="Recovery" description="Dated notes; nothing is assumed when there's no entry.">
      {entries.length === 0 ? <p className="m-0 text-text-muted">No entry</p> : (
        <ul className="m-0 p-0 list-none flex flex-col gap-[var(--space-xs)]">
          {entries.slice(0, 4).map((e) => (
            <li key={e.id} className="flex flex-col">
              <span>{RECOVERY_LABEL[e.kind]}: {e.text}</span>
              <span className="text-text-muted text-[length:var(--size-caption)]">{dateLabel(e.on)} <button type="button" className="btn-inline" onClick={() => deleteRecovery(e.id)} aria-label={`Delete ${RECOVERY_LABEL[e.kind]} entry from ${dateLabel(e.on)}`}>Delete</button></span>
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (e) => { e.preventDefault(); try { await saveRecovery({ on, kind, text }); setText(''); setAdding(false); setErr(null); } catch (x) { setErr((x as Error).message); } }}>
          <Field label="Kind"><select className={inputClass} value={kind} onChange={(e) => setKind(e.target.value as RecoveryKind)}>{Object.entries(RECOVERY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
          <Field label="Date"><input type="date" className={inputClass} value={on} max={today} onChange={(e) => setOn(e.target.value)} /></Field>
          <Field label="Note" error={err}><textarea rows={2} className={`${inputClass} py-[var(--space-sm)]`} value={text} onChange={(e) => setText(e.target.value)} autoFocus placeholder="Legs heavy after Sunday's match; 10 min mobility." /></Field>
          <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Save entry</Button><Button onClick={() => setAdding(false)}>Cancel</Button></div>
        </form>
      ) : <Button className="self-start" onClick={() => { setOn(today); setAdding(true); }}>Add entry</Button>}
    </Panel>
  );
}

// ---------------- logging and tests ----------------

function LogResult({ tests, today, onDone, onStart, empty }: { tests: AthleteTest[]; today: string; onDone: () => void; onStart: () => void; empty: boolean }) {
  const active = tests.filter((t) => !t.archived);
  const [testId, setTestId] = useState(active[0]?.id ?? '');
  const [on, setOn] = useState(today);
  const [value, setValue] = useState(''), [context, setContext] = useState('');
  const [err, setErr] = useState<string | null>(null), [msg, setMsg] = useState<string | null>(null);
  const t = active.find((x) => x.id === testId) ?? active[0];
  if (empty) return (
    <Panel title="Log a drill" description="Start with tests you repeat. Suggested: a ten-attempt drill and a timed 10 m sprint.">
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Button variant="primary" onClick={async () => { for (const s of STARTER_TESTS) await saveTest(s); onStart(); }}>Add suggested tests</Button>
        <a href="#athlete-tests" className="btn-link self-center">Or define your own test</a>
      </div>
      <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Suggested: {STARTER_TESTS.map((s) => s.name).join(', ')}. They start with no results.</p>
    </Panel>
  );
  return (
    <Panel title="Log a drill">
      <form className="flex flex-wrap items-end gap-[var(--space-sm)]" onSubmit={async (e) => {
        e.preventDefault();
        if (!t) return;
        const v = Number(value.replace(',', '.'));
        const p = value.trim() ? resultProblem(t, v) : 'Enter a result.';
        if (p) { setErr(p); return; }
        try { await saveResult({ testId: t.id, on, value: v, context }); setMsg(`Saved ${t.name}: ${formatResult(t, v)}.`); setValue(''); setContext(''); setErr(null); } catch (x) { setErr(`Not saved: ${(x as Error).message}. Your entry is kept.`); }
      }}>
        <Field label="Test"><select className={inputClass} value={t?.id ?? ''} onChange={(e) => setTestId(e.target.value)}>{active.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field>
        <Field label="Date"><input type="date" className={inputClass} value={on} max={today} onChange={(e) => setOn(e.target.value)} /></Field>
        <Field label={t ? (t.kind === 'score' ? `Result (out of ${t.outOf})` : `Result (${t.unit || KIND_UNIT[t.kind]})`) : 'Result'} error={err}>
          <input inputMode="decimal" className={`${inputClass} w-[8rem]`} value={value} onChange={(e) => setValue(e.target.value)} autoFocus />
        </Field>
        <Field label="Context (optional)"><input className={inputClass} value={context} onChange={(e) => setContext(e.target.value)} placeholder="Grass, wet, after training" /></Field>
        <Button variant="primary" type="submit">Save result</Button>
        <Button onClick={onDone}>Done</Button>
      </form>
      {t?.protocol && <p className="m-0 text-text-muted text-[length:var(--size-caption)]">Protocol: {t.protocol}</p>}
      {msg && <p role="status" className="m-0">{msg}</p>}
    </Panel>
  );
}

function TestHistory({ test, results, onClose }: { test: AthleteTest; results: AthleteResult[]; onClose: () => void }) {
  const list = results.filter((r) => r.testId === test.id).sort((a, b) => b.on.localeCompare(a.on) || b.createdAt - a.createdAt);
  const best = bestOf(test, results);
  const latest = latestOf(test.id, results);
  const [editing, setEditing] = useState<string | null>(null);
  const [value, setValue] = useState(''), [on, setOn] = useState(''), [context, setContext] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <Panel title={`${test.name} results`} description={`${KIND_LABEL[test.kind]}${test.kind === 'score' ? ` (out of ${test.outOf})` : test.unit ? ` in ${test.unit}` : ''} · ${test.better === 'lower' ? 'lower is better' : 'higher is better'}${test.protocol ? ` · ${test.protocol}` : ''}`}
      aside={<Button onClick={onClose}>Close</Button>}>
      {list.length === 0 ? <p className="m-0 text-text-muted">No results for this test yet.</p> : (
        <>
          <p className="m-0">Latest {formatResult(test, latest!.value)} on {dateLabel(latest!.on)} · Best {formatResult(test, best!.value)} on {dateLabel(best!.on)}</p>
          <Table caption={`${test.name}, newest first`} head={['Date', 'Result', 'Context', '']} rows={list.map((r) => editing === r.id ? [
            <input key="d" type="date" aria-label="Date" className={inputClass} value={on} onChange={(e) => setOn(e.target.value)} />,
            <input key="v" aria-label="Result" inputMode="decimal" className={`${inputClass} w-[7rem]`} value={value} onChange={(e) => setValue(e.target.value)} />,
            <input key="c" aria-label="Context" className={inputClass} value={context} onChange={(e) => setContext(e.target.value)} />,
            <span key="a" className="flex gap-[var(--space-xs)]">
              <Button variant="primary" onClick={async () => { const v = Number(value.replace(',', '.')); const p = resultProblem(test, v); if (p) { setErr(p); return; } await saveResult({ id: r.id, testId: test.id, on, value: v, context }); setEditing(null); setErr(null); }}>Save</Button>
              <Button onClick={() => { setEditing(null); setErr(null); }}>Cancel</Button>
            </span>
          ] : [dateLabel(r.on), formatResult(test, r.value) + (best?.id === r.id ? ' (best)' : ''), r.context || '—',
            <span key="a" className="flex gap-[var(--space-xs)]">
              <Button onClick={() => { setEditing(r.id); setValue(String(r.value)); setOn(r.on); setContext(r.context); }} aria-label={`Correct result from ${dateLabel(r.on)}`}>Correct</Button>
              <Button onClick={() => deleteResult(r.id)} aria-label={`Delete result from ${dateLabel(r.on)}`}>Delete</Button>
            </span>])} />
          {err && <Alert tone="warning">{err}</Alert>}
        </>
      )}
    </Panel>
  );
}

function TestsPanel({ tests, results, onOpen }: { tests: AthleteTest[]; results: AthleteResult[]; onOpen: (id: string) => void }) {
  const [adding, setAdding] = useState(false);
  const counts = useMemo(() => { const m = new Map<string, number>(); for (const r of results) m.set(r.testId, (m.get(r.testId) ?? 0) + 1); return m; }, [results]);
  return (
    <div id="athlete-tests">
      <Panel title="Tests" description="The drills and measures you repeat. Results are only compared within the same test.">
        {tests.length > 0 && (
          <Table caption="Your tests" head={['Test', 'Measure', 'Protocol', 'Results', '']} rows={tests.map((t) => [
            <button key="n" type="button" className="btn-inline" onClick={() => onOpen(t.id)}>{t.name}{t.archived ? ' (archived)' : ''}</button>,
            t.kind === 'score' ? `Score out of ${t.outOf}` : `${KIND_LABEL[t.kind]} (${t.unit || KIND_UNIT[t.kind]}), ${t.better} is better`,
            t.protocol || '—', String(counts.get(t.id) ?? 0),
            (counts.get(t.id) ?? 0) === 0
              ? <Button key="d" onClick={() => deleteTest(t.id)} aria-label={`Delete test ${t.name}`}>Delete</Button>
              : <Button key="a" onClick={() => archiveTest(t.id, !t.archived)}>{t.archived ? 'Restore' : 'Archive'}</Button>
          ])} />
        )}
        {adding ? <TestForm onDone={() => setAdding(false)} /> : <Button className="self-start" onClick={() => setAdding(true)}>Add a test</Button>}
      </Panel>
    </div>
  );
}

function TestForm({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState(''), [kind, setKind] = useState<TestKind>('score'), [outOf, setOutOf] = useState('10'), [unit, setUnit] = useState('');
  const [better, setBetter] = useState<'higher' | 'lower'>('higher'), [protocol, setProtocol] = useState('');
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="flex flex-col gap-[var(--space-sm)]" onSubmit={async (e) => {
      e.preventDefault();
      const n = Number(outOf);
      if (kind === 'score' && !(n > 0)) { setErr('A score test needs a maximum, for example 10.'); return; }
      try { await saveTest({ name, kind, unit: kind === 'score' ? '' : unit.trim() || KIND_UNIT[kind], outOf: kind === 'score' ? n : null, better, protocol: protocol.trim() }); onDone(); } catch (x) { setErr((x as Error).message); }
    }}>
      <Field label="Name" error={err}><input className={inputClass} value={name} onChange={(e) => setName(e.target.value)} autoFocus placeholder="Weak-foot passing" /></Field>
      <div className="flex flex-wrap gap-[var(--space-sm)]">
        <Field label="Measure"><select className={inputClass} value={kind} onChange={(e) => { const k = e.target.value as TestKind; setKind(k); setBetter(KIND_BETTER[k]); setUnit(KIND_UNIT[k]); }}>{Object.entries(KIND_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></Field>
        {kind === 'score' ? <Field label="Out of"><input inputMode="numeric" className={`${inputClass} w-[6rem]`} value={outOf} onChange={(e) => setOutOf(e.target.value)} /></Field>
          : <Field label="Unit"><input className={`${inputClass} w-[6rem]`} value={unit} onChange={(e) => setUnit(e.target.value)} /></Field>}
        <Field label="Better"><select className={inputClass} value={better} onChange={(e) => setBetter(e.target.value as 'higher' | 'lower')}><option value="higher">Higher</option><option value="lower">Lower</option></select></Field>
      </div>
      <Field label="Protocol (how you run it, so results stay comparable)"><textarea rows={2} className={`${inputClass} py-[var(--space-sm)]`} value={protocol} onChange={(e) => setProtocol(e.target.value)} /></Field>
      <div className="flex gap-[var(--space-sm)]"><Button variant="primary" type="submit">Add test</Button><Button onClick={onDone}>Cancel</Button></div>
    </form>
  );
}
