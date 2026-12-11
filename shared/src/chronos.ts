// Chronos (design/screens/chronos.md): local study plans placed around calendar commitments, and
// planned against actual focus. Pure helpers; times are Europe/London wall times.
import { londonInstant, learningDayKey, learningDayStart, nextLearningDayStart } from './day';
import type { FocusSpan } from './session';

const MIN = 60_000;

/** London wall-clock parts of an instant. */
function parts(ms: number) {
  const f = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short' }).formatToParts(new Date(ms));
  const g = (t: string) => f.find((p) => p.type === t)?.value ?? '';
  return { date: `${g('year')}-${g('month')}-${g('day')}`, time: `${g('hour')}:${g('minute')}`, zone: g('timeZoneName') === 'GMT' ? 'GMT' : 'BST' };
}
export const londonDateOf = (ms: number) => parts(ms).date;
export const londonTimeOf = (ms: number) => parts(ms).time;
export const zoneOf = (ms: number) => parts(ms).zone;

export type WallTime = { kind: 'ok'; at: number; zone: string } | { kind: 'missing' } | { kind: 'ambiguous'; options: Array<{ at: number; zone: string }> } | { kind: 'invalid' };
/**
 * A London date and time as an instant. A spring-forward time that never happens is 'missing'; an
 * autumn time that happens twice is 'ambiguous' with both (BST first, then GMT).
 */
export function wallTime(date: string, time: string): WallTime {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date), t = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!d || !t || Number(t[1]) > 23 || Number(t[2]) > 59) return { kind: 'invalid' };
  const wall = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), Number(t[1]), Number(t[2]));
  const hits = [wall - 60 * MIN, wall].filter((c) => { const p = parts(c); return p.date === date && p.time === time.padStart(5, '0'); });
  if (!hits.length) return { kind: 'missing' };
  if (hits.length === 2) return { kind: 'ambiguous', options: hits.map((at) => ({ at, zone: zoneOf(at) })) };
  return { kind: 'ok', at: hits[0]!, zone: zoneOf(hits[0]!) };
}

export type Timing = { mode: 'block' | 'pomodoro'; focusMin: number; rounds: number; shortBreak: number; longBreak: number; longAfter: number | null };
export type Segment = { kind: 'focus' | 'break'; start: number; end: number; round: number };

/** Focus rounds with breaks between rounds only; the optional long break follows the named round. */
export function segments(start: number, t: Timing): Segment[] {
  const out: Segment[] = [];
  const rounds = t.mode === 'pomodoro' ? Math.max(1, t.rounds) : 1;
  let at = start;
  for (let r = 1; r <= rounds; r++) {
    out.push({ kind: 'focus', start: at, end: at + t.focusMin * MIN, round: r });
    at += t.focusMin * MIN;
    if (r < rounds) {
      const br = t.longAfter === r && t.longBreak > 0 ? t.longBreak : t.shortBreak;
      if (br > 0) out.push({ kind: 'break', start: at, end: at + br * MIN, round: r });
      at += br * MIN;
    }
  }
  return out;
}
export function timingProblem(t: Timing): string | null {
  if (!Number.isInteger(t.focusMin) || t.focusMin <= 0) return 'Focus length must be a whole number of minutes above 0.';
  if (t.mode === 'pomodoro') {
    if (!Number.isInteger(t.rounds) || t.rounds <= 0) return 'Rounds must be a whole number above 0.';
    if (!Number.isInteger(t.shortBreak) || t.shortBreak < 0) return 'Breaks must be whole minutes (0 for a continuous block).';
    if (t.longAfter !== null && (!Number.isInteger(t.longAfter) || t.longAfter <= 0 || t.longAfter >= t.rounds)) return 'The long break must follow a round before the last.';
    if (t.longAfter !== null && (!Number.isInteger(t.longBreak) || t.longBreak <= 0)) return 'The long break must be whole minutes above 0.';
  }
  return null;
}
export const plannedFocusMs = (segs: Segment[]) => segs.filter((s) => s.kind === 'focus').reduce((a, s) => a + s.end - s.start, 0);
export const occupiedEnd = (segs: Segment[]) => segs[segs.length - 1]?.end ?? 0;

/** Planned focus per learning day: a block crossing 04:00 contributes to both days. */
export function plannedByDay(segs: Segment[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const s of segs) if (s.kind === 'focus') for (let a = s.start; a < s.end; ) { const b = Math.min(s.end, nextLearningDayStart(learningDayStart(a))); m.set(learningDayKey(a), (m.get(learningDayKey(a)) ?? 0) + b - a); a = b; }
  return m;
}

export type Busy = { start: number; end: number; title: string; kind: 'calendar' | 'plan'; allDay?: boolean };

/**
 * Free starts on a London date, inside Dan's availability window, where the whole elapsed block
 * fits without touching anything busy. Steps of 15 minutes; at most `limit` results.
 */
export function findSlots(date: string, window: { from: string; to: string }, busy: Busy[], lengthMs: number, now: number, limit = 4): number[] {
  const a = wallTime(date, window.from), b = wallTime(date, window.to);
  const at = (w: WallTime) => (w.kind === 'ok' ? w.at : w.kind === 'ambiguous' ? w.options[0]!.at : null);
  const from = at(a), to = at(b);
  if (from === null || to === null || to <= from) return [];
  const timed = busy.filter((x) => !x.allDay);
  const out: number[] = [];
  const step = 15 * MIN;
  let s = Math.max(from, Math.ceil(now / step) * step);
  while (s + lengthMs <= to && out.length < limit) {
    const e = s + lengthMs;
    const hit = timed.find((x) => x.start < e && x.end > s);
    if (hit) { s = Math.max(s + step, Math.ceil(hit.end / step) * step); continue; }
    out.push(s);
    s += lengthMs + step; // spread the suggestions out
  }
  return out;
}

/** What a block overlaps, for the conflict explanation. All-day busy entries count for their dates. */
export function overlaps(start: number, end: number, busy: Busy[]): Busy[] {
  return busy.filter((x) => x.start < end && x.end > start);
}

/**
 * Planned against actual for one block: settled focus of the linked sessions (breaks already
 * removed) inside the block's interval, and linked focus outside it. Each session links to one
 * block only, so no credited instant counts twice.
 */
export function comparison(blockStart: number, blockEnd: number, spans: FocusSpan[], linked: ReadonlySet<string>): { inside: number; outside: number } {
  let inside = 0, outside = 0;
  for (const p of spans) {
    if (!linked.has(p.sessionId)) continue;
    const i = Math.max(0, Math.min(p.end, blockEnd) - Math.max(p.start, blockStart));
    inside += i;
    outside += p.end - p.start - i;
  }
  return { inside, outside };
}

/** Sessions Dan may link: same activity, overlapping the block or within an hour of it, not already linked elsewhere. */
export function candidateSessions<S extends { id: string; activityId: string; startedAt: number; endedAt: number | null }>(sessions: S[], activityId: string, start: number, end: number, taken: ReadonlySet<string>): S[] {
  return sessions.filter((s) => s.activityId === activityId && !taken.has(s.id) && s.startedAt < end + 60 * MIN && (s.endedAt ?? s.startedAt) > start - 60 * MIN);
}

/** "41 of 50 planned minutes · 6 additional minutes" */
export function comparisonText(plannedMs: number, c: { inside: number; outside: number }, linkedCount: number, awaiting: boolean): string {
  if (awaiting) return 'Awaiting settlement';
  if (!linkedCount) return 'No linked session';
  const m = (ms: number) => Math.floor(ms / MIN);
  return `${m(c.inside)} of ${m(plannedMs)} planned minutes${c.outside >= MIN ? ` · ${m(c.outside)} additional minutes` : ''}`;
}

/** The exam window Dan gave: 12 May to 21 June 2027 inclusive. It supplies no paper dates by itself. */
export const EXAM_WINDOW = { first: '2027-05-12', last: '2027-06-21' };

/** Monday 04:00 London of the week containing `ms`, and the dates of its seven days. */
export function weekDays(ms: number): string[] {
  let s = learningDayStart(ms);
  while (new Date(s + 12 * 3600_000).getUTCDay() !== 1) s = learningDayStart(s - 1);
  const out: string[] = [];
  for (let i = 0; i < 7; i++) { out.push(learningDayKey(s)); s = nextLearningDayStart(s); }
  return out;
}
export const dayBounds = (date: string) => { const [y, m, d] = date.split('-').map(Number); const a = londonInstant(y!, m!, d!, 4); return { start: a, end: nextLearningDayStart(a) }; };
