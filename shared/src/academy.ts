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
  /** Set on a second copy of the same topic identity; it is not counted as a separate topic. */
  duplicateOf: string | null;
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
  const seen = new Map<string, { topic: Topic; values: string }>();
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
    // Spec refs are not unique, so identity = subject + ref + topic name. A second row with the
    // same identity is never counted as another topic: identical copies are ignored, and
    // conflicting copies are both flagged rather than picking the last one as the winner.
    const base = `${subject}|${cell(0)}|${cell(1).toLowerCase()}`;
    const values = [cell(2), cell(4), cell(5)].join('|');
    const first = seen.get(base);
    const topic: Topic = {
      id: derivedId('topic', subject, cell(0), cell(1).toLowerCase(), first ? `row${i + 1}` : 1),
      subject, section, strand: strandOf(subject, section), ref: cell(0), name: cell(1), row: i + 1,
      lastReviewed, sheetDaysSince: int(cell(3)),
      difficulty: difficulty !== null && difficulty >= 1 && difficulty <= 5 ? difficulty : null,
      reviews, progress: cell(6), notes: r[7] ?? '', problems, duplicateOf: null
    };
    if (first) {
      if (first.values === values) {
        warnings.push(`Row ${i + 1}: same topic as row ${first.topic.row}, ignored.`);
        continue;
      }
      topic.duplicateOf = first.topic.id;
      topic.problems.push(`Same topic as row ${first.topic.row} with different values.`);
      first.topic.problems.push(`Same topic as row ${i + 1} with different values.`);
    } else seen.set(base, { topic, values });
    topics.push(topic);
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

const shortDate = (iso: string) => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Why a row needs checking, stating the conflicting values as received. */
export function checkReasons(t: Topic, today: string): string[] {
  const out = [...t.problems];
  if (t.lastReviewed && daysBetween(t.lastReviewed, today) < 0) out.push(`Last reviewed ${shortDate(t.lastReviewed)}; today's date is ${shortDate(today)}.`);
  if (!t.lastReviewed && t.reviews === 0 && t.sheetDaysSince !== null) out.push(`0 reviews, but Days Since shows ${t.sheetDaysSince}.`);
  if (!t.lastReviewed && t.reviews === null && !t.problems.length) out.push('Review history missing: no date and no review count.');
  return out;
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

/** Age wording for a dated review: "Stale", "Due for review · 28 days since review", "Overdue by 1 day · 29 days since review". */
export function ageLine(t: Topic, today: string, rules: Rules = DEFAULT_RULES): string {
  const st = statusOf(t, today, rules);
  const d = daysSince(t, today);
  if (d === null || !SCORED.includes(st)) return STATUS_LABEL[st];
  if (st !== 'overdue') return `${STATUS_LABEL[st]} · ${d} day${d === 1 ? '' : 's'} since review`;
  const over = d - rules.overdueDays;
  return over === 0 ? `Due for review · ${d} days since review` : `Overdue by ${over} day${over === 1 ? '' : 's'} · ${d} days since review`;
}

/** "27 days since review + 3 × (difficulty 5 − 1) = 39", or "20 days + difficulty unrated (+0) = 20". */
export function scoreSentence(t: Topic, today: string, rules: Rules = DEFAULT_RULES): string | null {
  const sc = score(t, today, rules);
  if (sc === null) return null;
  const d = daysSince(t, today)!;
  const days = `${d} day${d === 1 ? '' : 's'}`;
  return t.difficulty === null ? `${days} + difficulty unrated (+0) = ${sc}` : `${days} since review + ${rules.difficultyWeight} × (difficulty ${t.difficulty} − 1) = ${sc}`;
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
 * "Revise next": up to n entries. With at least one taught, never-reviewed topic, the last
 * place is a reserved, unscored discovery slot. The candidate rotates in identity order by
 * learning day (`rotationKey`), so it is steady across reloads and Sheet row moves.
 */
export function reviseNext(topics: Topic[], today: string, n = 3, rules: Rules = DEFAULT_RULES, taught: ReadonlySet<string> = new Set(), rotationKey: string = today): Ranked[] {
  if (n <= 0) return [];
  const pool = topics.filter((t) => taught.has(t.id) && statusOf(t, today, rules) === 'never').sort((a, b) => a.id.localeCompare(b.id));
  const never = pool.length ? pool[hash(rotationKey) % pool.length]! : null;
  const out = rank(topics, today, rules).slice(0, never ? n - 1 : n);
  if (never) out.push({ topic: never, status: 'never', score: null, reason: `Reserved slot · unscored · Days: no prior review · Difficulty: ${never.difficulty ?? 'unrated'}` });
  return out;
}

export type Coverage = { reviewed: number; total: number; unresolved: number; expected: number; provisional: boolean };
export function coverage(topics: Topic[], expected: number, today: string): Coverage {
  let reviewed = 0, unresolved = 0;
  topics = topics.filter((t) => !t.duplicateOf);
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

/**
 * Topic-to-paper mappings from the spec structure (confirmed by Dan, 2026-12-11). Never inferred
 * from a topic name: a topic whose section heading or spec ref doesn't clearly match is unmapped.
 * - Edexcel Further Maths: Core Pure 1 and 2 examine all Core Pure; 3C = FM1, 4C = FM2.
 * - AQA Maths: Pure on all three papers; Mechanics on Paper 2; Statistics on Paper 3.
 * - OCR Computer Science: spec refs 1.x on H446/01, 2.x on H446/02.
 */
export function papersFor(t: Pick<Topic, 'subject' | 'strand' | 'section' | 'ref'>): string[] {
  if (t.subject === 'further-maths') {
    return t.strand === 'Core Pure' ? ['fm-cp1', 'fm-cp2'] : t.strand === 'Further Mechanics 1' ? ['fm-fm1'] : t.strand === 'Further Mechanics 2' ? ['fm-fm2'] : [];
  }
  if (t.subject === 'maths') {
    const hits = [/\bpure\b/i, /\bmechanics\b/i, /\bstatistics\b/i].map((r) => r.test(t.section));
    if (hits.filter(Boolean).length !== 1) return [];
    return hits[0] ? ['ma-p1', 'ma-p2', 'ma-p3'] : hits[1] ? ['ma-p2'] : ['ma-p3'];
  }
  if (t.subject === 'computer-science') {
    const m = /^([12])\./.exec(t.ref.trim());
    return m ? [m[1] === '1' ? 'cs-01' : 'cs-02'] : [];
  }
  return [];
}
const MAPPED_PAPERS = new Set(['fm-cp1', 'fm-cp2', 'fm-fm1', 'fm-fm2', 'ma-p1', 'ma-p2', 'ma-p3', 'cs-01', 'cs-02']);
export const hasMapping = (examId: string) => MAPPED_PAPERS.has(examId);
/** Topics mapped to a paper; unmapped topics are left out (and counted separately). */
export function scopeToPaper(topics: Topic[], examId: string): { topics: Topic[]; unmapped: number } | null {
  if (!hasMapping(examId)) return null;
  return { topics: topics.filter((t) => papersFor(t).includes(examId)), unmapped: topics.filter((t) => papersFor(t).length === 0).length };
}
/** Papers within the next `days` London calendar days (today included) get a "Focus on" shortcut. */
export const FOCUS_WINDOW_DAYS = 28;

export function countdown(examDate: string, today: string): string {
  const d = daysBetween(today, examDate);
  return d < 0 ? 'Finished' : d === 0 ? 'Today' : d === 1 ? 'Tomorrow' : `${d} days`;
}

/** Today's calendar date in Europe/London as YYYY-MM-DD. */
export const londonDate = (now: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(now);

// ---------- review events (review 2026-12: topic quests from durable review events) ----------

export type ReviewEvent = { id: string; topicId: string; subject: string; reviewedOn: string; at: number };

/**
 * Reviews seen between two reads of the same tab: a topic already present before whose review
 * count went up, or whose last-reviewed date moved later (not into the future). The first read of
 * a tab is a baseline and yields nothing, and a date moved back or a row moved never does.
 * `at` is when Euly saw it, which is what quests count, so editing dates later cannot re-earn.
 */
export function reviewEvents(subject: string, before: Topic[] | null, after: Topic[], at: number, today: string): ReviewEvent[] {
  if (!before) return [];
  const prev = new Map(before.filter((t) => !t.duplicateOf).map((t) => [t.id, t]));
  const out: ReviewEvent[] = [];
  for (const t of after) {
    const p = prev.get(t.id);
    if (t.duplicateOf || !p || !t.lastReviewed || t.lastReviewed > today) continue;
    const counted = t.reviews !== null && p.reviews !== null && t.reviews > p.reviews;
    const dated = p.lastReviewed === null || t.lastReviewed > p.lastReviewed;
    if (!counted && !dated) continue;
    out.push({ id: derivedId('academy-review', t.id, String(t.reviews ?? ''), t.lastReviewed), topicId: t.id, subject, reviewedOn: t.lastReviewed, at });
  }
  return out;
}
