// Athlete (design/screens/athlete.md): repeatable football tests, dated results, records and a
// tactics board. A result keeps its own meaning: a score out of N, a time, a load. Records only
// compare results of the same test (same unit and protocol by construction). No XP by design.

export type TestKind = 'score' | 'time' | 'distance' | 'load' | 'count';
export type AthleteTest = { id: string; name: string; kind: TestKind; unit: string; outOf: number | null; better: 'higher' | 'lower'; protocol: string; archived: boolean; createdAt: number };
export type AthleteResult = { id: string; testId: string; on: string; value: number; context: string; createdAt: number };
export type RecoveryKind = 'recovery' | 'mobility' | 'injury' | 'hydration' | 'nutrition';
export type RecoveryEntry = { id: string; on: string; kind: RecoveryKind; text: string; createdAt: number };

export const KIND_UNIT: Record<TestKind, string> = { score: '', time: 's', distance: 'm', load: 'kg', count: 'reps' };
export const KIND_LABEL: Record<TestKind, string> = { score: 'Score out of N', time: 'Time', distance: 'Distance', load: 'Load', count: 'Count' };
export const KIND_BETTER: Record<TestKind, 'higher' | 'lower'> = { score: 'higher', time: 'lower', distance: 'higher', load: 'higher', count: 'higher' };
export const RECOVERY_LABEL: Record<RecoveryKind, string> = { recovery: 'Recovery', mobility: 'Mobility', injury: 'Injury note', hydration: 'Hydration', nutrition: 'Nutrition' };

/** Suggested tests (spec: a named ten-attempt drill and a timed 10 m sprint). Definitions only, never results. */
export const STARTER_TESTS: Array<Pick<AthleteTest, 'name' | 'kind' | 'unit' | 'outOf' | 'better' | 'protocol'>> = [
  { name: 'Passing', kind: 'score', unit: '', outOf: 10, better: 'higher', protocol: '10 passes at a target from 15 m; count clean hits.' },
  { name: 'First touch', kind: 'score', unit: '', outOf: 10, better: 'higher', protocol: '10 balls played in; count touches that settle within one step.' },
  { name: 'Finishing', kind: 'score', unit: '', outOf: 10, better: 'higher', protocol: '10 shots from the edge of the box; count goals.' },
  { name: 'Sprint 10 m', kind: 'time', unit: 's', outOf: null, better: 'lower', protocol: 'Standing start, best of 3, same surface and shoes.' }
];

export function formatResult(t: Pick<AthleteTest, 'kind' | 'unit' | 'outOf'>, v: number): string {
  if (t.kind === 'score') return `${trim(v)}/${t.outOf ?? 10}`;
  if (t.kind === 'time') return `${v.toFixed(2)} ${t.unit || 's'}`;
  return `${trim(v)}${t.unit ? ` ${t.unit}` : ''}`;
}
const trim = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(/0+$/, '').replace(/\.$/, ''));

/** A value that fits the test, or why not. */
export function resultProblem(t: Pick<AthleteTest, 'kind' | 'outOf'>, v: number): string | null {
  if (!Number.isFinite(v)) return 'Enter a number.';
  if (v < 0) return 'A result can’t be negative.';
  if (t.kind === 'score' && t.outOf !== null && v > t.outOf) return `This test is scored out of ${t.outOf}.`;
  if (t.kind === 'time' && v === 0) return 'A time must be more than 0.';
  return null;
}

const beats = (t: Pick<AthleteTest, 'better'>, a: number, b: number) => (t.better === 'lower' ? a < b : a > b);

/** Best result of a test; ties go to the earliest (the first time it was reached). */
export function bestOf(t: AthleteTest, results: AthleteResult[]): AthleteResult | null {
  let best: AthleteResult | null = null;
  for (const r of [...results].filter((r) => r.testId === t.id).sort((a, b) => a.on.localeCompare(b.on) || a.createdAt - b.createdAt)) {
    if (!best || beats(t, r.value, best.value)) best = r;
  }
  return best;
}

/** Latest result of a test (by date, then entry time). */
export function latestOf(testId: string, results: AthleteResult[]): AthleteResult | null {
  return results.filter((r) => r.testId === testId).sort((a, b) => b.on.localeCompare(a.on) || b.createdAt - a.createdAt)[0] ?? null;
}

/**
 * The last drill battery: score tests measured on the most recent date any score test was measured.
 * Score tests with no result that day are listed as missing so the radar can explain the gap.
 */
export function lastBattery(tests: AthleteTest[], results: AthleteResult[]): { on: string | null; axes: Array<{ test: AthleteTest; result: AthleteResult; share: number }>; missing: AthleteTest[] } {
  const scored = tests.filter((t) => t.kind === 'score' && !t.archived && t.outOf);
  const ids = new Set(scored.map((t) => t.id));
  const on = results.filter((r) => ids.has(r.testId)).reduce<string | null>((m, r) => (!m || r.on > m ? r.on : m), null);
  if (!on) return { on: null, axes: [], missing: scored };
  const axes: Array<{ test: AthleteTest; result: AthleteResult; share: number }> = [];
  const missing: AthleteTest[] = [];
  for (const t of scored) {
    const r = results.filter((x) => x.testId === t.id && x.on === on).sort((a, b) => b.createdAt - a.createdAt)[0];
    if (r) axes.push({ test: t, result: r, share: Math.min(1, r.value / t.outOf!) }); else missing.push(t);
  }
  return { on, axes, missing };
}

// ---------------- tactics board ----------------

export type BoardPlayer = { id: string; side: 'us' | 'them'; label: string; x: number; y: number };
export type BoardArrow = { id: string; from: string; to: string };
export type Board = { players: BoardPlayer[]; arrows: BoardArrow[] };
export const EMPTY_BOARD: Board = { players: [], arrows: [] };

/** Coordinates are 0..100 across and down the half-pitch (goal at the top). */
export const clampPos = (v: number) => Math.max(0, Math.min(100, Math.round(v * 10) / 10));

export function parseBoard(raw: string | null): Board {
  try {
    const b = raw ? (JSON.parse(raw) as Board) : EMPTY_BOARD;
    const players = (b.players ?? []).filter((p) => p && typeof p.id === 'string').map((p) => ({ ...p, x: clampPos(p.x), y: clampPos(p.y), side: p.side === 'them' ? 'them' as const : 'us' as const }));
    const ids = new Set(players.map((p) => p.id));
    return { players, arrows: (b.arrows ?? []).filter((a) => ids.has(a.from) && ids.has(a.to) && a.from !== a.to) };
  } catch { return EMPTY_BOARD; }
}

/** Removing a player also removes the arrows that touch it. */
export const removePlayer = (b: Board, id: string): Board => ({ players: b.players.filter((p) => p.id !== id), arrows: b.arrows.filter((a) => a.from !== id && a.to !== id) });
