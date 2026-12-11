// Academy "Mark reviewed" write-back planning (design/screens/academy.md). Pure: given the topic
// as Euly last read it and the row exactly as the Sheet holds it now (formulas, not displayed
// values), decide what may change. Only two input cells are ever written: Last Reviewed (C) and
// # of Reviews (F). A formula in either is never overwritten.
import { parseUkDate, statusOf, type Topic } from './academy';

export const REVIEW_COLS = { ref: 0, topic: 1, date: 2, daysSince: 3, reviews: 5 } as const;
export const colLetter = (i: number) => String.fromCharCode(65 + i);

export type ReviewChange = { col: number; label: string; before: string; after: string; write: string };
export type ReviewPlan =
  | { ok: true; row: number; changes: ReviewChange[]; recalculated: string[]; again: boolean; snapshot: string[] }
  | { ok: false; reason: string };

const isFormula = (v: string | undefined) => (v ?? '').trimStart().startsWith('=');
const ukDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

/**
 * `row` is the Sheet row's raw contents (valueRenderOption FORMULA), from column A.
 * The returned snapshot is compared again just before writing; any difference needs a new preview.
 */
export function planReview(topic: Topic, row: string[], today: string): ReviewPlan {
  if (topic.duplicateOf || topic.problems.length || statusOf(topic, today) === 'check') return { ok: false, reason: 'This row needs checking in the Sheet first, so Euly won’t write to it.' };
  const cell = (i: number) => row[i] ?? '';
  if (cell(REVIEW_COLS.ref).trim() !== topic.ref || cell(REVIEW_COLS.topic).trim().toLowerCase() !== topic.name.toLowerCase()) {
    return { ok: false, reason: `Row ${topic.row} no longer holds “${topic.ref} ${topic.name}”. Refresh to find where it moved.` };
  }
  if (isFormula(cell(REVIEW_COLS.date))) return { ok: false, reason: 'Last Reviewed is calculated by a formula in this row, so Euly won’t overwrite it. Update it in the Sheet.' };
  const rawDate = cell(REVIEW_COLS.date).trim();
  const current = rawDate ? parseUkDate(rawDate) ?? (/^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : null) : null;
  if (rawDate && !current) return { ok: false, reason: `Last Reviewed “${rawDate}” isn’t a date Euly can read. Fix it in the Sheet first.` };
  if (current && current > today) return { ok: false, reason: 'Last Reviewed is in the future. Fix it in the Sheet first.' };
  const again = current === today;
  const changes: ReviewChange[] = [];
  const recalculated: string[] = [];
  if (!again) changes.push({ col: REVIEW_COLS.date, label: 'Last Reviewed', before: rawDate || 'empty', after: ukDate(today), write: today });
  if (isFormula(cell(REVIEW_COLS.reviews))) recalculated.push('# of Reviews');
  else {
    const raw = cell(REVIEW_COLS.reviews).trim();
    const n = raw === '' ? 0 : /^\d+$/.test(raw) ? Number(raw) : null;
    if (n === null) return { ok: false, reason: `# of Reviews “${raw}” isn’t a whole number. Fix it in the Sheet first.` };
    changes.push({ col: REVIEW_COLS.reviews, label: '# of Reviews', before: raw || 'empty', after: String(n + 1), write: String(n + 1) });
  }
  if (isFormula(cell(REVIEW_COLS.daysSince))) recalculated.push('Days Since');
  if (!changes.length) return { ok: false, reason: 'Nothing in this row can be updated by Euly. Update it in the Sheet.' };
  return { ok: true, row: topic.row, changes, recalculated, again, snapshot: pad8(row) };
}

const pad8 = (r: string[]) => Array.from({ length: 8 }, (_, i) => r[i] ?? '');
/** True if the row (columns A to H) still holds exactly what the preview was built from. */
export const sameSnapshot = (a: string[], b: string[]) => { const x = pad8(a), y = pad8(b); return x.every((v, i) => v === y[i]); };
