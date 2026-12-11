/** Euly's learning day runs from 04:00 local time to the next 04:00. */
export const DAY_START_HOUR = 4;

// All learning-day maths uses Europe/London explicitly, so rebuilding the same facts on a
// PC set to another time zone (or while travelling) gives the same days and the same XP.
export const LEARNING_TZ = 'Europe/London';
const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: LEARNING_TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

/** London wall-clock parts for an instant. */
export function londonParts(ms: number): { y: number; mo: number; d: number; h: number; mi: number; s: number } {
  const p = Object.fromEntries(fmt.formatToParts(ms).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return { y: p.year!, mo: p.month!, d: p.day!, h: p.hour!, mi: p.minute!, s: p.second! };
}

/** The instant at which London's wall clock reads y-mo-d h:mi. Unambiguous for 04:00 (UK clocks change at 01:00/02:00). */
export function londonInstant(y: number, mo: number, d: number, h: number, mi = 0): number {
  const wall = Date.UTC(y, mo - 1, d, h, mi);
  let guess = wall;
  for (let k = 0; k < 3; k++) {
    const p = londonParts(guess);
    guess += wall - Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  }
  return guess;
}

/** Start (ms) of the learning day containing `ms`: 04:00 London time. */
export function learningDayStart(ms: number): number {
  const p = londonParts(ms);
  const start = londonInstant(p.y, p.mo, p.d, DAY_START_HOUR);
  if (ms >= start) return start;
  const prev = new Date(Date.UTC(p.y, p.mo - 1, p.d - 1));
  return londonInstant(prev.getUTCFullYear(), prev.getUTCMonth() + 1, prev.getUTCDate(), DAY_START_HOUR);
}

/** Start (ms) of the learning day after the one starting at `dayStart` (23 or 25 real hours across clock changes). */
export function nextLearningDayStart(dayStart: number): number {
  const p = londonParts(dayStart);
  const next = new Date(Date.UTC(p.y, p.mo - 1, p.d + 1));
  return londonInstant(next.getUTCFullYear(), next.getUTCMonth() + 1, next.getUTCDate(), DAY_START_HOUR);
}

/** 'YYYY-MM-DD' naming the learning day that contains `ms`. */
export function learningDayKey(ms: number): string {
  const p = londonParts(learningDayStart(ms));
  return `${p.y}-${String(p.mo).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

/** Learning-day windows overlapping [from, to). */
export function learningDaysBetween(from: number, to: number): Array<{ key: string; start: number; end: number }> {
  const out: Array<{ key: string; start: number; end: number }> = [];
  let start = learningDayStart(from);
  while (start < to) {
    const end = nextLearningDayStart(start);
    out.push({ key: learningDayKey(start), start, end });
    start = end;
  }
  return out;
}
