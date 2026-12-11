// Access to the topic tracker. Tabs are found by their stable sheet id, so renaming a tab
// doesn't break the mapping. Reading is read-only; the only write is "Mark reviewed", which
// changes the Last Reviewed and # of Reviews cells of one row after Dan confirms a preview.
import { REVIEW_COLS, colLetter, parseUkDate, sameSnapshot, SUBJECT_TABS, type ReviewPlan } from '@euly/shared';
import { getToken, hasToken, SHEETS_READONLY, SHEETS_WRITE } from './auth';

export const spreadsheetIdFrom = (input: string): string | null => {
  const m = /\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/.exec(input) ?? /^([a-zA-Z0-9_-]{30,})$/.exec(input.trim());
  return m ? m[1]! : null;
};

/** Turns a Google API error into a message that says what to do. Google's own text is kept. */
export function explainGoogleError(status: number, body: { error?: { message?: string; status?: string; details?: Array<{ reason?: string; metadata?: Record<string, string> }> } } | null, api: 'sheets' | 'calendar' = 'sheets'): string {
  const e = body?.error;
  const reasons = (e?.details ?? []).map((d) => d.reason ?? '');
  const google = e?.message ? ` Google said: "${e.message}"` : '';
  if (reasons.includes('SERVICE_DISABLED') || reasons.includes('accessNotConfigured') || /has not been used|is disabled/i.test(e?.message ?? '')) {
    const project = e?.details?.find((d) => d.metadata?.consumer)?.metadata?.consumer?.replace('projects/', '');
    const [name, host] = api === 'calendar' ? ['Google Calendar API', 'calendar-json.googleapis.com'] : ['Google Sheets API', 'sheets.googleapis.com'];
    return `The ${name} is turned off in your Google Cloud project. Open console.cloud.google.com/apis/library/${host}${project ? `?project=${project}` : ''}, click Enable, wait a minute, then try again.`;
  }
  if (api === 'calendar') {
    if (status === 401) return `Google sign-in expired. Press Refresh again.${google}`;
    if (status === 403) return `Google refused access. Choose the Google account with your calendar and tick the Calendar permission.${google}`;
    return `Google Calendar error ${status}.${google}`;
  }
  if (status === 401) return `Google sign-in expired. Press Read my Sheet again.${google}`;
  if (status === 403) return `Google refused access. Make sure you chose the Google account that owns the Sheet, and ticked the Sheets permission.${google}`;
  if (status === 404) return `Sheet not found. Check the link (Settings → Google → Unlink tracker, then paste it again).${google}`;
  return `Google Sheets error ${status}.${google}`;
}

async function call<T>(url: string, tokenValue: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body === undefined ? { headers: { Authorization: `Bearer ${tokenValue}` } } : { method: 'POST', headers: { Authorization: `Bearer ${tokenValue}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error(explainGoogleError(r.status, await r.json().catch(() => null)));
  return r.json() as Promise<T>;
}

export type TabRead = { subject: string; rows: string[][] } | { subject: string; missing: true };

export async function readTracker(spreadsheetId: string): Promise<TabRead[]> {
  // After Mark reviewed, the write permission (which includes reading) avoids a second sign-in.
  const t = await getToken(hasToken(SHEETS_WRITE) ? SHEETS_WRITE : SHEETS_READONLY);
  const base = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}`;
  const meta = await call<{ sheets: Array<{ properties: { sheetId: number; title: string } }> }>(`${base}?fields=sheets.properties(sheetId,title)`, t);
  const titleOf = new Map(meta.sheets.map((s) => [s.properties.sheetId, s.properties.title]));
  const found = SUBJECT_TABS.filter((s) => titleOf.has(s.sheetId));
  const out: TabRead[] = SUBJECT_TABS.filter((s) => !titleOf.has(s.sheetId)).map((s) => ({ subject: s.key, missing: true as const }));
  if (!found.length) return out;
  const q = found.map((s) => `ranges=${encodeURIComponent(`'${titleOf.get(s.sheetId)!.replace(/'/g, "''")}'!A1:H500`)}`).join('&');
  const vals = await call<{ valueRanges: Array<{ values?: string[][] }> }>(`${base}/values:batchGet?${q}&valueRenderOption=FORMATTED_VALUE&majorDimension=ROWS`, t);
  found.forEach((s, i) => out.push({ subject: s.key, rows: vals.valueRanges[i]?.values ?? [] }));
  return out;
}

// ---------- Mark reviewed ----------

const sheetsBase = (id: string) => `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(id)}`;
const quoteTab = (t: string) => `'${t.replace(/'/g, "''")}'`;

export type RowRead = { title: string; locale: string; row: string[] };

/** One row, A to H, exactly as stored: formulas as formulas, dates as the Sheet formats them. Asks for write permission. */
export async function readRowForWrite(spreadsheetId: string, sheetGid: number, row: number): Promise<RowRead> {
  const t = await getToken(SHEETS_WRITE);
  const meta = await call<{ properties: { locale: string }; sheets: Array<{ properties: { sheetId: number; title: string } }> }>(`${sheetsBase(spreadsheetId)}?fields=properties.locale,sheets.properties(sheetId,title)`, t);
  const title = meta.sheets.find((s) => s.properties.sheetId === sheetGid)?.properties.title;
  if (!title) throw new Error('That subject’s tab is missing from the Sheet. Refresh and try again.');
  const v = await call<{ values?: string[][] }>(`${sheetsBase(spreadsheetId)}/values/${encodeURIComponent(`${quoteTab(title)}!A${row}:H${row}`)}?valueRenderOption=FORMULA&dateTimeRenderOption=FORMATTED_STRING`, t);
  return { title, locale: meta.properties.locale, row: (v.values?.[0] ?? []).map(String) };
}

export type WriteOutcome = { ok: true; row: string[] } | { ok: false; reason: 'changed' | 'unconfirmed'; row: string[] };

// Row identity. A Sheet row number is not stable: a sort or an inserted row moves the topic.
// Euly tags the topic's row with hidden developer metadata (key euly.topic, value the topic id).
// Google moves that tag with the row on sort, insert and delete, so the write and the read-back
// both go to wherever the topic is now. Cells are never touched by the tag.
const TOPIC_KEY = 'euly.topic';
type MetaHit = { developerMetadata: { metadataId: number; location: { dimensionRange?: { sheetId: number; startIndex: number; endIndex: number } } } };

async function findTagged(spreadsheetId: string, sheetGid: number, topicId: string, t: string): Promise<number[]> {
  const r = await call<{ matchedDeveloperMetadata?: MetaHit[] }>(`${sheetsBase(spreadsheetId)}/developerMetadata:search`, t, {
    dataFilters: [{ developerMetadataLookup: { metadataKey: TOPIC_KEY, metadataValue: topicId, locationType: 'ROW' } }]
  });
  const hits = (r.matchedDeveloperMetadata ?? []).map((m) => m.developerMetadata.location.dimensionRange);
  // A tag anywhere else (another tab, several rows) makes the binding ambiguous: report it as two.
  if (hits.some((d) => !d || d.sheetId !== sheetGid || d.endIndex - d.startIndex !== 1)) return [-1, -1];
  return hits.map((d) => d!.startIndex + 1);
}

const sameTopic = (a: string[], b: string[]) => [REVIEW_COLS.ref, REVIEW_COLS.topic].every((c) => (a[c] ?? '').trim().toLowerCase() === (b[c] ?? '').trim().toLowerCase());

/**
 * Where the topic is now. Uses the tag if there is one; otherwise checks that the previewed row
 * still holds the same topic and contents, then tags it. Two tags for one topic is an error.
 */
async function locateRow(spreadsheetId: string, sheetGid: number, topicId: string, plan: Extract<ReviewPlan, { ok: true }>, t: string): Promise<{ row: number; read: RowRead } | { changed: RowRead }> {
  const tagged = await findTagged(spreadsheetId, sheetGid, topicId, t);
  if (tagged.length > 1) throw new Error('This topic is tagged on more than one row of the Sheet (a row was probably copied). Nothing was written. Refresh, then try again.');
  if (tagged.length === 1) return { row: tagged[0]!, read: await readRowForWrite(spreadsheetId, sheetGid, tagged[0]!) };
  const read = await readRowForWrite(spreadsheetId, sheetGid, plan.row);
  if (!sameSnapshot(plan.snapshot, read.row)) return { changed: read };
  const made = await call<{ replies?: Array<{ createDeveloperMetadata?: { developerMetadata?: { metadataId: number } } }> }>(`${sheetsBase(spreadsheetId)}:batchUpdate`, t, {
    requests: [{ createDeveloperMetadata: { developerMetadata: {
      metadataKey: TOPIC_KEY, metadataValue: topicId, visibility: 'DOCUMENT',
      location: { dimensionRange: { sheetId: sheetGid, dimension: 'ROWS', startIndex: plan.row - 1, endIndex: plan.row } }
    } } }]
  });
  // The tag was placed by row number, so a sort in between could have tagged another topic.
  // Read through the tag again; if it is not the previewed topic, take the tag off and stop.
  const now = await findTagged(spreadsheetId, sheetGid, topicId, t);
  const check = now.length === 1 ? await readRowForWrite(spreadsheetId, sheetGid, now[0]!) : null;
  if (!check || !sameSnapshot(plan.snapshot, check.row)) {
    const id = made.replies?.[0]?.createDeveloperMetadata?.developerMetadata?.metadataId;
    if (id !== undefined) await call(`${sheetsBase(spreadsheetId)}:batchUpdate`, t, { requests: [{ deleteDeveloperMetadata: { dataFilter: { developerMetadataLookup: { metadataId: id } } } }] }).catch(() => undefined);
    return { changed: check ?? read };
  }
  return { row: now[0]!, read: check };
}

/**
 * Write a confirmed plan to the topic's row, wherever it is now.
 * 1. Locate the row by its tag, and read it: the topic (A, B) and every cell A to H must match
 *    the preview, or nothing is written and a fresh preview is needed.
 * 2. Write the two cells.
 * 3. Locate and read again: success only if the same topic shows the new values.
 * Google offers no conditional cell write, so a change made in the Sheet in the second or so
 * between steps 1 and 2 can still be missed. If anything after the write is uncertain (an error,
 * a lost response, a read-back that doesn't match), the outcome is 'unconfirmed', never a retry:
 * the next preview re-reads the row, so a write that did land shows up as "already reviewed today".
 */
export async function writeReview(spreadsheetId: string, sheetGid: number, topicId: string, plan: Extract<ReviewPlan, { ok: true }>): Promise<WriteOutcome> {
  const t = await getToken(SHEETS_WRITE);
  const at = await locateRow(spreadsheetId, sheetGid, topicId, plan, t);
  if ('changed' in at) return { ok: false, reason: 'changed', row: at.changed.row };
  const before = at.read;
  if (!sameTopic(plan.snapshot, before.row) || !sameSnapshot(plan.snapshot, before.row)) return { ok: false, reason: 'changed', row: before.row };
  // Dates go in the Sheet's own style so its date format is kept: day/month/year for UK-style
  // locales, otherwise ISO, which every locale reads as a date.
  const dmy = /^(en_GB|en_IE|en_AU|en_NZ|en_IN|fr|de|es|it|pt|nl)/.test(before.locale);
  const value = (c: (typeof plan.changes)[number]) => (c.col === REVIEW_COLS.date && !dmy ? c.write : c.col === REVIEW_COLS.date ? c.after : c.write);
  // The write is addressed to the tag, not to a row number: Google resolves the tagged row at the
  // moment it applies the write, so a sort or inserted row after the check cannot move it onto
  // another topic. Null cells are skipped by the API, so only the planned cells are sent.
  const cells: Array<string | null> = Array.from({ length: Math.max(...plan.changes.map((c) => c.col)) + 1 }, () => null);
  for (const c of plan.changes) cells[c.col] = value(c);
  let writeError: unknown = null;
  try {
    await call(`${sheetsBase(spreadsheetId)}/values:batchUpdateByDataFilter`, t, {
      valueInputOption: 'USER_ENTERED',
      data: [{ dataFilter: { developerMetadataLookup: { metadataKey: TOPIC_KEY, metadataValue: topicId, locationType: 'ROW' } }, majorDimension: 'ROWS', values: [cells] }]
    });
  } catch (e) { writeError = e; }
  let after: RowRead;
  try {
    const now = await findTagged(spreadsheetId, sheetGid, topicId, t);
    if (now.length !== 1) return { ok: false, reason: 'unconfirmed', row: [] };
    after = await readRowForWrite(spreadsheetId, sheetGid, now[0]!);
  } catch {
    return { ok: false, reason: 'unconfirmed', row: [] };
  }
  const shows = sameTopic(plan.snapshot, after.row) && plan.changes.every((c) => {
    const got = (after.row[c.col] ?? '').trim();
    return c.col === REVIEW_COLS.date ? (parseUkDate(got) ?? got) === c.write : got === c.after;
  });
  if (shows) return { ok: true, row: after.row };
  // Unchanged after a clear failure: nothing landed, so say what Google said.
  if (writeError && sameSnapshot(plan.snapshot, after.row)) throw writeError;
  return { ok: false, reason: 'unconfirmed', row: after.row };
}
