// Cortex (design/screens/cortex.md): a vault of linked notes, separate from Forge studios. Links are
// Obsidian-style [[wikilinks]] resolved by title or alias (shared with Forge pages), so backlinks,
// the graph and orphans all come from the note text itself.
import { frontmatter, linkGraph, type PageRef } from './pages';

export type CortexNote = { id: string; title: string; body: string; aliases: string[]; createdAt: number; updatedAt: number; version: number };

/** Notes as link targets (Forge's resolver needs a section and type; Cortex has neither). */
export const noteRefs = (notes: CortexNote[]): Array<PageRef & { body: string }> => notes.map((n) => ({ id: n.id, title: n.title, aliases: n.aliases, section: 'cortex', type: 'page', body: n.body }));

/** Linked notes and orphans (no resolved link in or out). */
export function cortexGraph(notes: CortexNote[]) {
  const g = linkGraph(noteRefs(notes));
  const linked = new Set(g.edges.flatMap((e) => [e.from, e.to]));
  return { ...g, orphans: notes.filter((n) => !linked.has(n.id)) };
}

/** Headings of a note, for the outline. Fenced code is skipped. */
export function outline(body: string): Array<{ level: number; text: string; line: number }> {
  const out: Array<{ level: number; text: string; line: number }> = [];
  let fenced = false;
  body.split('\n').forEach((l, i) => {
    if (/^\s*(```|~~~)/.test(l)) { fenced = !fenced; return; }
    const m = !fenced && /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(l);
    if (m) out.push({ level: m[1]!.length, text: m[2]!, line: i });
  });
  return out;
}

export type Hit = { note: CortexNote; inTitle: boolean; excerpt: string | null };
/** Full-text search: title and alias matches first, then body matches with the line around the first hit. */
export function searchNotes(notes: CortexNote[], q: string): Hit[] {
  const t = q.trim().toLowerCase();
  if (!t) return notes.map((note) => ({ note, inTitle: false, excerpt: null }));
  const hits: Hit[] = [];
  for (const note of notes) {
    const inTitle = note.title.toLowerCase().includes(t) || note.aliases.some((a) => a.toLowerCase().includes(t));
    const at = note.body.toLowerCase().indexOf(t);
    if (!inTitle && at < 0) continue;
    let excerpt: string | null = null;
    if (at >= 0) {
      const s = note.body.lastIndexOf('\n', at) + 1, e = note.body.indexOf('\n', at);
      const line = note.body.slice(s, e < 0 ? undefined : e).trim();
      excerpt = line.length > 120 ? `${line.slice(Math.max(0, at - s - 40), at - s + 80).trim()}…` : line;
    }
    hits.push({ note, inTitle, excerpt });
  }
  return hits.sort((a, b) => Number(b.inTitle) - Number(a.inTitle) || a.note.title.localeCompare(b.note.title));
}

/** A title for a note made from a capture: its first line, trimmed to a sensible length. */
export function captureTitle(text: string): string {
  const first = text.trim().split('\n')[0]!.replace(/[[\]|#^]/g, ' ').replace(/\s+/g, ' ').trim();
  return (first.length > 60 ? `${first.slice(0, 57).trim()}…` : first) || 'Untitled capture';
}

export type CortexImport = { create: Array<{ title: string; body: string; aliases: string[] }>; unchanged: string[]; collisions: string[] };
/**
 * Plan a Markdown folder import. A note whose title already exists is unchanged when the text is the
 * same, otherwise a collision that is listed and left alone (nothing is overwritten). Re-importing
 * an unchanged vault creates nothing.
 */
export function planCortexImport(files: Array<{ path: string; text: string }>, existing: CortexNote[]): CortexImport {
  const byTitle = new Map(existing.map((n) => [n.title.trim().toLowerCase(), n]));
  const plan: CortexImport = { create: [], unchanged: [], collisions: [] };
  const seen = new Set<string>();
  for (const f of files) {
    if (!/\.md$/i.test(f.path) || /(^|\/)\.(obsidian|trash|git)\//.test(f.path)) continue;
    const title = f.path.split('/').pop()!.replace(/\.md$/i, '').trim();
    const k = title.toLowerCase();
    const fm = frontmatter(f.text);
    const have = byTitle.get(k);
    if (have) { (have.body.trim() === fm.body.trim() ? plan.unchanged : plan.collisions).push(title); continue; }
    if (seen.has(k)) { plan.collisions.push(f.path); continue; }
    seen.add(k);
    plan.create.push({ title, body: fm.body, aliases: fm.aliases });
  }
  return plan;
}
