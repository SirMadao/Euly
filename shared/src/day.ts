/** Euly's learning day runs from 04:00 local time to the next 04:00. */
export const DAY_START_HOUR = 4;

/** Start (ms) of the learning day containing `ms`, in the local time zone. */
export function learningDayStart(ms: number): number {
  const d = new Date(ms);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate(), DAY_START_HOUR, 0, 0, 0);
  if (ms < start.getTime()) {
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, DAY_START_HOUR, 0, 0, 0).getTime();
  }
  return start.getTime();
}

/** Start (ms) of the learning day after the one starting at `dayStart`. Handles clock changes. */
export function nextLearningDayStart(dayStart: number): number {
  const d = new Date(dayStart);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, DAY_START_HOUR, 0, 0, 0).getTime();
}

/** 'YYYY-MM-DD' naming the learning day that contains `ms`. */
export function learningDayKey(ms: number): string {
  const d = new Date(learningDayStart(ms));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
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
