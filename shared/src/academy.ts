// Academy: read-only model of Dan's topic-tracker workbook, plus revision ranking.
// Rules confirmed by Dan (2026-12-10): Recent 0-13 days, Stale 14-27, Overdue 28+,
// Never reviewed kept separate. Score = days since review + 3 x (difficulty - 1),
// difficulty 1 = strongest, 5 = weakest.
import { derivedId } from './ids';

export const HEADER = ['Ref', 'Topic', 'Last Reviewed', 'Days Since', 'Difficulty', '# of Reviews', 'Progress', 'Notes'] as const;
export const HEADER_ROW = 5; // 1-based row of the column headers

export type SubjectTab = { key: string; title: string; board: string; sheetId: number; tab: string; expected: number };
export const SUBJECT_TABS: SubjectTab[] = [
  { key: 'maths', title: 'Maths', board: 'AQA', sheetId: 1001, tab: 'Maths (AQA)', expected: 86 },
  { key: 'further-maths', title: 'Further Maths', board: 'Edexcel', sheetId: 1002, tab: 'Further Maths (Edexcel)', expected: 49 },
  { key: 'computer-science', title: 'Computer Science', board: 'OCR', sheetId: 1003, tab: 'Computer Science (OCR)', expected: 54 }
];

export type Rules = { staleDays: number; overdueDays: number; difficultyWeight: number };
export const DEFAULT_RULES: Rules = { staleDays: 14, overdueDays: 28, difficultyWeight: 3 };

export type Topic = {
  id: string;
  subject: string;
  section: string;
  strand: string | null;
  ref: string;
  name: string;
  row: number; // 1-based sheet row
  lastReviewed: string | null; // YYYY-MM-DD
  sheetDaysSince: number | null;
  difficulty: number | null;
  reviews: number | null;
  progress: string;
  notes: string;
  problems: string[];
};

export type ParsedTab = { topics: Topic[]; warnings: string[]; headerOk: boolean };

/** Parses d/m/yy or d/m/yyyy (UK locale) into YYYY-MM-DD, or null if not a valid date. */
export function parseUkDate(s: string): string | null {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})$/.exec(s.trim());
  if (!m) return null;
  const d = Number(m[1]), mo = Number(m[2]);
  const y = m[3]!.length === 2 ? 2000 + Number(m[3]) : Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}

const int = (s: string | undefined): number | null => (s !== undefined && /^\d+$/.test(s.trim()) ? Number(s.trim()) : null);
const strandOf = (subject: string, section: string): string | null => {
  if (subject !== 'further-maths') return null;
  if (section.startsWith('Core Pure')) return 'Core Pure';
  if (section.startsWith('Further Mechanics 1')) return 'Further Mechanics 1';
  if (section.startsWith('Further Mechanics 2')) return 'Further Mechanics 2';
  return null;
};

/** rows = the tab's values from A1, as the Sheets API returns them (trailing blanks dropped). */
export function parseTab(subject: string, rows: string[][]): ParsedTab {
  const warnings: string[] = [];
  const header = rows[HEADER_ROW - 1] ?? [];
  const headerOk = HEADER.every((h, i) => (header[i] ?? '').trim() === h);
  if (!headerOk) return { topics: [], warnings: [`Row ${HEADER_ROW} headers changed: expected "${HEADER.join(', ')}".`], headerOk };
  const topics: Topic[] = [];
  const seen = new Map<string, number>();
  let section = '';
  for (let i = HEADER_ROW; i < rows.length; i++) {
    const r = rows[i] ?? [];
    const cell = (c: number) => (r[c] ?? '').trim();
    if (r.every((c) => !c?.trim())) continue;
    if (cell(0) && !cell(1) && r.slice(1).every((c) => !c?.trim())) {
      section = cell(0);
      continue;
    }
    if (!cell(1)) {
      warnings.push(`Row ${i + 1}: no topic name, skipped.`);
      continue;
    }
    const problems: string[] = [];
    const rawDate = cell(2);
    const lastReviewed = rawDate ? parseUkDate(rawDate) : null;
    if (rawDate && !lastReviewed) problems.push(`Last reviewed "${rawDate}" is not a date.`);
    const difficulty = int(cell(4));
    if (cell(4) && (difficulty === null || difficulty < 1 || difficulty > 5)) problems.push(`Difficulty "${cell(4)}" is not 1 to 5.`);
    const reviews = int(cell(5));
    if (cell(5) && reviews === null) problems.push(`Review count "${cell(5)}" is not a whole number.`);
    if (reviews === 0 && lastReviewed) problems.push('Has a review date but 0 reviews.');
    // Spec refs are not unique, so identity = subject + ref + topic name (+ occurrence for exact duplicates).
    const base = `${subject}|${cell(0)}|${cell(1).toLowerCase()}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    if (n > 1) warnings.push(`Row ${i + 1}: duplicate topic "${cell(1)}"; told apart by position only.`);
    topics.push({
      id: derivedId('topic', subject, cell(0), cell(1).toLowerCase(), n),
      subject, section, strand: strandOf(subject, section), ref: cell(0), name: cell(1), row: i + 1,
      lastReviewed, sheetDaysSince: int(cell(3)),
      difficulty: difficulty !== null && difficulty >= 1 && difficulty <= 5 ? difficulty : null,
      reviews, progress: cell(6), notes: r[7] ?? '', problems
    });
  }
  return { topics, warnings, headerOk };
}

export type Status = 'never' | 'recent' | 'stale' | 'overdue' | 'date-unknown' | 'check';

/** Whole days between two YYYY-MM-DD dates. */
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86400000);

/** Calendar days since the review (London dates, not learning days). Negative for a future date. */
export function daysSince(t: Topic, today: string): number | null {
  return t.lastReviewed ? daysBetween(t.lastReviewed, today) : null;
}

/** Classifies a tracker row once; every list, score and coverage figure uses this. */
export function statusOf(t: Topic, today: string, rules: Rules = DEFAULT_RULES): Status {
  if (t.problems.length) return 'check';
  if (t.lastReviewed) {
    const d = daysBetween(t.lastReviewed, today);
    if (d < 0) return 'check'; // a review dated in the future
    return d >= rules.overdueDays ? 'overdue' : d >= rules.staleDays ? 'stale' : 'recent';
  }
  if (t.reviews === 0) return t.sheetDaysSince === null ? 'never' : 'check'; // Days Since claims a review the date doesn't show
  if (t.reviews !== null && t.reviews > 0) return 'date-unknown';
  return 'check';
}

export const STATUS_LABEL: Record<Status, string> = {
  never: 'Never reviewed', recent: 'Recent', stale: 'Stale', overdue: 'Overdue', 'date-unknown': 'Reviewed, date unknown', check: 'Check Sheet record'
};

export type Ranked = { topic: Topic; status: Status; score: number | null; reason: string };
const SCORED: Status[] = ['recent', 'stale', 'overdue'];

/** Days since review + weight x (difficulty - 1). A blank difficulty scores on age alone. */
export function score(t: Topic, today: string, rules: Rules = DEFAULT_RULES): number | null {
  if (!SCORED.includes(statusOf(t, today, rules))) return null;
  return daysSince(t, today)! + rules.difficultyWeight * ((t.difficulty ?? 1) - 1);
}

function reasonFor(t: Topic, status: Status, today: string, rules: Rules): string {
  if (status === 'never') return 'Never reviewed';
  const d = daysSince(t, today)!;
  const parts: string[] = [];
  if (status === 'overdue') parts.push(d === rules.overdueDays ? `Due for review · ${d} days since review` : `Overdue by ${d - rules.overdueDays} day${d - rules.overdueDays === 1 ? '' : 's'}`);
  else parts.push(`${d} day${d === 1 ? '' : 's'} since review`);
  if (t.difficulty === null) parts.push('difficulty unrated');
  else if (t.difficulty > 1) parts.push(`difficulty ${t.difficulty}/5`);
  return parts.join(' · ');
}

const subjectOrder = (k: string) => { const i = SUBJECT_TABS.findIndex((s) => s.key === k); return i < 0 ? 99 : i; };

/** Reviewed topics, highest score first; ties go to the older review, then subject and Sheet order. */
export function rank(topics: Topic[], today: string, rules: Rules = DEFAULT_RULES): Ranked[] {
  return topics
    .map((topic) => ({ topic, status: statusOf(topic, today, rules), score: score(topic, today, rules) }))
    .filter((r) => r.score !== null)
    .sort((a, b) => b.score! - a.score! || daysSince(b.topic, today)! - daysSince(a.topic, today)! || subjectOrder(a.topic.subject) - subjectOrder(b.topic.subject) || a.topic.row - b.topic.row || a.topic.id.localeCompare(b.topic.id))
    .map((r) => ({ ...r, reason: reasonFor(r.topic, r.status, today, rules) }));
}

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/**
 * "Revise next": up to n entries. One place is kept for a never-reviewed topic that Dan has
 * marked as taught; which one rotates by day but stays steady within the day.
 */
export function reviseNext(topics: Topic[], today: string, n = 3, rules: Rules = DEFAULT_RULES, taught: ReadonlySet<string> = new Set()): Ranked[] {
  if (n <= 0) return [];
  const pool = topics
    .filter((t) => taught.has(t.id) && statusOf(t, today, rules) === 'never')
    .sort((a, b) => subjectOrder(a.subject) - subjectOrder(b.subject) || a.row - b.row || a.id.localeCompare(b.id));
  const never = pool.length ? pool[hash(today) % pool.length]! : null;
  const out = rank(topics, today, rules).slice(0, never ? n - 1 : n);
  if (never) out.push({ topic: never, status: 'never', score: null, reason: 'Never reviewed · taught' });
  return out;
}

export type Coverage = { reviewed: number; total: number; unresolved: number; expected: number; provisional: boolean };
export function coverage(topics: Topic[], expected: number, today: string): Coverage {
  let reviewed = 0, unresolved = 0;
  for (const t of topics) {
    const st = statusOf(t, today);
    if (st === 'check') unresolved++;
    else if (st !== 'never') reviewed++;
  }
  return { reviewed, total: topics.length, unresolved, expected, provisional: topics.length !== expected || unresolved > 0 };
}

// Exams --------------------------------------------------------------------

export type Exam = { id: string; subject: string; board: string; paper: string; code: string; date: string; session: 'AM' | 'PM'; minutes: number };

/** Summer 2027 papers as given by Dan (2026-12-10). Editable in the app; verify against the statement of entry. */
export const EXAMS_2027: Exam[] = [
  { id: 'fm-cp1', subject: 'further-maths', board: 'Edexcel', paper: 'Core Pure 1', code: '9FM0/01', date: '2027-05-12', session: 'PM', minutes: 90 },
  { id: 'fm-cp2', subject: 'further-maths', board: 'Edexcel', paper: 'Core Pure 2', code: '9FM0/02', date: '2027-05-20', session: 'PM', minutes: 90 },
  { id: 'fm-fm1', subject: 'further-maths', board: 'Edexcel', paper: 'Further Mechanics 1', code: '9FM0/3C', date: '2027-05-25', session: 'PM', minutes: 90 },
  { id: 'ma-p1', subject: 'maths', board: 'AQA', paper: 'Paper 1', code: '7357/1', date: '2027-05-26', session: 'PM', minutes: 120 },
  { id: 'cs-01', subject: 'computer-science', board: 'OCR', paper: 'Computer systems', code: 'H446/01', date: '2027-06-07', session: 'PM', minutes: 150 },
  { id: 'ma-p2', subject: 'maths', board: 'AQA', paper: 'Paper 2', code: '7357/2', date: '2027-06-09', session: 'PM', minutes: 120 },
  { id: 'cs-02', subject: 'computer-science', board: 'OCR', paper: 'Algorithms and programming', code: 'H446/02', date: '2027-06-15', session: 'AM', minutes: 150 },
  { id: 'ma-p3', subject: 'maths', board: 'AQA', paper: 'Paper 3', code: '7357/3', date: '2027-06-16', session: 'PM', minutes: 120 },
  { id: 'fm-fm2', subject: 'further-maths', board: 'Edexcel', paper: 'Further Mechanics 2', code: '9FM0/4C', date: '2027-06-21', session: 'PM', minutes: 90 }
];

export function countdown(examDate: string, today: string): string {
  const d = daysBetween(today, examDate);
  return d < 0 ? 'Finished' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${d} days`;
}

/** Today's calendar date in Europe/London as YYYY-MM-DD. */
export const londonDate = (now: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(now);
