// Athena: personal library. Pure helpers shared by the app and tests.

export const ITEM_TYPES = ['book', 'article', 'paper', 'video', 'podcast', 'course', 'website', 'quotation'] as const;
export type ItemType = (typeof ITEM_TYPES)[number];
export const TYPE_LABEL: Record<ItemType, string> = {
  book: 'Book', article: 'Article', paper: 'Research paper', video: 'Video', podcast: 'Podcast', course: 'Course', website: 'Website', quotation: 'Quotation'
};
export const STATUSES = ['want', 'in-progress', 'finished'] as const;
export type ItemStatus = (typeof STATUSES)[number];
export const STATUS_TEXT: Record<ItemStatus, string> = { want: 'Want', 'in-progress': 'In progress', finished: 'Finished' };

export type ProgressUnit = 'pages' | 'chapters' | 'time' | 'lessons' | 'percent';
export const UNITS_FOR: Record<ItemType, ProgressUnit[]> = {
  book: ['pages', 'chapters', 'percent'], paper: ['pages', 'percent'], video: ['time'], podcast: ['time'], course: ['lessons', 'percent'],
  article: ['percent'], website: [], quotation: []
};

/** "18:42" or "1:02:15" -> seconds; null if malformed. */
export function parseTimestamp(s: string): number | null {
  const m = /^(?:(\d+):)?([0-5]?\d):([0-5]\d)$/.exec(s.trim());
  if (!m) return null;
  return Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
}
export function formatTimestamp(sec: number): string {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
}
export const spokenTimestamp = (sec: number) => {
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  return [h && `${h} hour${h === 1 ? '' : 's'}`, m && `${m} minute${m === 1 ? '' : 's'}`, `${s} second${s === 1 ? '' : 's'}`].filter(Boolean).join(' ');
};

export type Progress = { unit: ProgressUnit | null; value: number | null; total: number | null };
export function progressText(p: Progress): string | null {
  if (!p.unit || p.value === null) return null;
  if (p.unit === 'percent') return `${p.value}%`;
  if (p.unit === 'time') return p.total ? `${formatTimestamp(p.value)} of ${formatTimestamp(p.total)}` : formatTimestamp(p.value);
  if (p.unit === 'pages') return p.total ? `${p.value} of ${p.total} pages` : `p. ${p.value}`;
  const word = p.unit === 'chapters' ? 'chapter' : 'lesson';
  return p.total ? `${p.value} of ${p.total} ${word}s` : `${word[0]!.toUpperCase()}${word.slice(1)} ${p.value}`;
}
export function progressError(p: Progress): string | null {
  if (p.value === null) return null;
  if (p.value < 0) return 'Progress can’t be negative.';
  if (p.unit === 'percent' && p.value > 100) return 'A percentage can’t be over 100.';
  if (p.total !== null && p.total <= 0) return 'The total must be more than zero.';
  if (p.total !== null && p.value > p.total) return 'Progress can’t be beyond the total.';
  return null;
}

/** Adds a timestamp to YouTube links; other hosts get null (show the readable time instead). */
export function videoAt(url: string, sec: number): string | null {
  try {
    const u = new URL(url);
    if (!/(^|\.)youtube\.com$|(^|\.)youtu\.be$/.test(u.hostname)) return null;
    u.searchParams.set('t', `${sec}s`);
    return u.toString();
  } catch { return null; }
}

/** Normalises a URL for duplicate detection, keeping meaningful parameters. */
export function urlKey(url: string): string | null {
  try {
    const u = new URL(url.trim());
    if (!/^https?:$/.test(u.protocol)) return null;
    for (const k of [...u.searchParams.keys()]) if (/^utm_|^fbclid$|^gclid$/.test(k)) u.searchParams.delete(k);
    u.hash = '';
    return `${u.hostname.replace(/^www\./, '')}${u.pathname.replace(/\/$/, '')}${u.search}`.toLowerCase();
  } catch { return null; }
}

/** Picks one quote per learning day from a stable list; advances through all before repeating. */
export function quoteOfDay<T extends { id: string }>(eligible: T[], dayIndex: number): T | null {
  if (!eligible.length) return null;
  const sorted = [...eligible].sort((a, b) => a.id.localeCompare(b.id));
  return sorted[((dayIndex % sorted.length) + sorted.length) % sorted.length]!;
}

export type Filters = { type: ItemType | null; status: ItemStatus | null; tag: string | null; studio: string | null };
export function matches(item: { type: ItemType; status: ItemStatus; tags: string[]; studios: string[] }, f: Filters): boolean {
  return (!f.type || item.type === f.type) && (!f.status || item.status === f.status) && (!f.tag || item.tags.includes(f.tag)) && (!f.studio || item.studios.includes(f.studio));
}
