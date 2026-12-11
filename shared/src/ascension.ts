// Ascension (design/screens/ascension.md): which kinds of learning Dan has recorded, as attribute
// ranks. Units are derived from eligible source facts and never enter Odyssey's XP ledger.
import { learningDayKey, nextLearningDayStart } from './day';
import { derivedId } from './ids';
import type { FocusSpan } from './session';

export type Family = 'sanctuary' | 'academy' | 'forge' | 'athena';
export const FAMILIES: Family[] = ['sanctuary', 'academy', 'forge', 'athena'];
export const FAMILY_LABEL: Record<Family, string> = { sanctuary: 'Sanctuary focus', academy: 'Academy reviews', forge: 'Forge demonstrations', athena: 'Athena finishes' };

/** Version 1 earning rules: units per event (Sanctuary: per 10 focus minutes) and a daily cap per family. */
export const RULE_VERSION = 1;
export const RULES: Record<Family, { units: number; cap: number; text: string }> = {
  sanctuary: { units: 1, cap: 12, text: '1 unit per 10 eligible focus minutes, up to 12 a day' },
  academy: { units: 2, cap: 6, text: '2 units per confirmed review, one per topic a day, up to 6 a day' },
  forge: { units: 5, cap: 10, text: '5 units per newly demonstrated skill, up to 10 a day' },
  athena: { units: 3, cap: 6, text: '3 units per first finish, up to 6 a day' }
};

export type Attribute = { id: string; name: string; retired: boolean; position: number };
/** Shares are whole percentages per attribute id and total 100. scope null is the family default. */
export type Mapping = { id: string; family: Family; scope: string | null; shares: Record<string, number>; effectiveFrom: number; deleted?: boolean };

export const STARTER_ATTRIBUTES = ['Intellect', 'Mathematics', 'Computer Science', 'Discipline', 'Creativity'];
export const attributeId = (name: string) => derivedId('asc-attribute', name);

/** A source fact before caps and splitting. */
export type SourceEvent = { id: string; family: Family; scope: string; at: number; gross: number; label: string; href?: string };

export type Attributed = SourceEvent & {
  day: string;
  /** Units removed by the family's daily cap. */
  capped: number;
  mapping: Mapping | null;
  /** Units per attribute after the cap and the split (full precision). */
  split: Record<string, number>;
};

// ---------- source events ----------

/** Sanctuary: settled, eligible focus spans split at 04:00, 0.1 unit per minute (exact, not rounded). */
export function sanctuaryEvents(spans: FocusSpan[], activityName: (id: string) => string): SourceEvent[] {
  const out: SourceEvent[] = [];
  for (const p of spans) {
    for (let a = p.start; a < p.end; ) {
      const b = Math.min(p.end, nextLearningDayStart(a));
      out.push({ id: `${p.intervalId}:${a}`, family: 'sanctuary', scope: p.activityId, at: b, gross: ((b - a) / 600_000) * RULES.sanctuary.units, label: `${activityName(p.activityId)} focus`, href: '#/sanctuary/history' });
      a = b;
    }
  }
  return out;
}

/** Academy: one per topic per learning day, from review events (never from a last-reviewed snapshot). */
export function academyEvents(reviews: Array<{ topicId: string; subject: string; at: number; name?: string }>): SourceEvent[] {
  const seen = new Set<string>();
  return [...reviews].sort((a, b) => a.at - b.at).flatMap((r) => {
    const k = `${r.topicId}:${learningDayKey(r.at)}`;
    if (seen.has(k)) return [];
    seen.add(k);
    return [{ id: `academy:${k}`, family: 'academy' as const, scope: r.subject, at: r.at, gross: RULES.academy.units, label: `Review · ${r.name ?? r.topicId}`, href: '#/academy' }];
  });
}

/** Forge: each skill's first demonstration, by studio and skill. */
export function forgeEvents(demos: Array<{ studioId: string; studioName: string; skill: string; name: string; at: number }>): SourceEvent[] {
  return demos.map((d) => ({ id: `forge:${d.studioId}:${d.skill}`, family: 'forge' as const, scope: d.studioId, at: d.at, gross: RULES.forge.units, label: `${d.studioName} · ${d.name} demonstrated`, href: `#/forge/${d.studioId}` }));
}

/**
 * Athena: the first dated change to Finished for each item. A first record that is already
 * Finished (an import, or an item added as finished) has no known completion time and earns nothing;
 * reopening and finishing again earns nothing either. Quotations never finish.
 */
export function athenaEvents(history: Array<{ itemId: string; observedAt: number; status: string }>, items: Map<string, { title: string; type: string }>): SourceEvent[] {
  const byItem = new Map<string, Array<{ observedAt: number; status: string }>>();
  for (const h of [...history].sort((a, b) => a.observedAt - b.observedAt)) byItem.set(h.itemId, [...(byItem.get(h.itemId) ?? []), h]);
  const out: SourceEvent[] = [];
  for (const [itemId, rows] of byItem) {
    const it = items.get(itemId);
    if (!it || it.type === 'quotation') continue;
    const i = rows.findIndex((r) => r.status === 'finished');
    if (i <= 0) continue;
    out.push({ id: `athena:${itemId}`, family: 'athena', scope: itemId, at: rows[i]!.observedAt, gross: RULES.athena.units, label: `Finished · ${it.title}`, href: '#/athena' });
  }
  return out;
}

// ---------- mappings ----------

/** The mapping in force for a source at an instant: a specific scope wins over the family default. */
export function mappingFor(mappings: Mapping[], family: Family, scope: string, at: number): Mapping | null {
  const live = mappings.filter((m) => m.family === family && m.effectiveFrom <= at);
  const latest = (s: string | null) => live.filter((m) => m.scope === s).sort((a, b) => b.effectiveFrom - a.effectiveFrom)[0] ?? null;
  const m = latest(scope) ?? latest(null);
  return m && !m.deleted && Object.keys(m.shares).length ? m : null;
}

export function sharesProblem(shares: Record<string, number>): string | null {
  const vals = Object.values(shares);
  if (!vals.length) return 'Choose at least one attribute, or remove the mapping.';
  if (vals.some((v) => !Number.isInteger(v) || v <= 0)) return 'Each share must be a whole percentage above 0.';
  const sum = vals.reduce((a, b) => a + b, 0);
  return sum === 100 ? null : `Shares add up to ${sum}%. They must total 100%.`;
}

// ---------- attribution ----------

/**
 * Apply each family's daily cap (to mapped events only, in order of credited time then identity),
 * then split by the mapping in force. Events while gamification was off are dropped first.
 */
export function attribute(events: SourceEvent[], mappings: Mapping[], off: Array<{ from: number; to: number | null }> = []): { attributed: Attributed[]; unmapped: SourceEvent[] } {
  const isOff = (t: number) => off.some((p) => t >= p.from && (p.to === null || t < p.to));
  const used = new Map<string, number>();
  const attributed: Attributed[] = [];
  const unmapped: SourceEvent[] = [];
  for (const e of [...events].filter((x) => !isOff(x.at)).sort((a, b) => a.at - b.at || a.id.localeCompare(b.id))) {
    const mapping = mappingFor(mappings, e.family, e.scope, e.at);
    if (!mapping) { unmapped.push(e); continue; }
    // A Sanctuary piece is credited at its end, which can be exactly 04:00: its day is the one it ended in.
    const day = learningDayKey(e.family === 'sanctuary' ? e.at - 1 : e.at);
    const key = `${e.family}:${day}`;
    const left = Math.max(0, RULES[e.family].cap - (used.get(key) ?? 0));
    const net = Math.min(e.gross, left);
    used.set(key, (used.get(key) ?? 0) + net);
    const split: Record<string, number> = {};
    for (const [a, pct] of Object.entries(mapping.shares)) split[a] = (net * pct) / 100;
    attributed.push({ ...e, day, capped: e.gross - net, mapping, split });
  }
  return { attributed, unmapped };
}

export function totals(attributed: Attributed[], from = -Infinity, to = Infinity): Map<string, number> {
  const t = new Map<string, number>();
  for (const a of attributed) if (a.at >= from && a.at < to) for (const [k, v] of Object.entries(a.split)) t.set(k, (t.get(k) ?? 0) + v);
  return t;
}

// ---------- growth curve ----------

/** Cumulative units needed to reach rank r: 0, 25, 75, 150, 250 … (each step is 25 × the rank left). */
export const rankThreshold = (r: number) => 12.5 * r * (r - 1);
export function rankOf(units: number): { rank: number; into: number; need: number } {
  let r = 1;
  while (rankThreshold(r + 1) <= units + 1e-9) r++;
  return { rank: r, into: units - rankThreshold(r), need: 25 * r };
}

/** Display units: whole when whole, else one decimal place. */
export const unitsText = (n: number) => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1));

/** Proposed starter mappings for Dan to preview before activation; nothing is mapped until saved. */
export function suggestedMappings(attrs: Attribute[], sources: { activities: Array<{ id: string; name: string; kind: string }>; subjects: string[]; studios: Array<{ id: string; name: string }> }): Array<Omit<Mapping, 'id' | 'effectiveFrom'>> {
  const id = (name: string) => attrs.find((a) => a.name === name && !a.retired)?.id;
  const one = (name: string) => (id(name) ? { [id(name)!]: 100 } : null);
  const out: Array<Omit<Mapping, 'id' | 'effectiveFrom'>> = [];
  const push = (family: Family, scope: string | null, shares: Record<string, number> | null) => { if (shares) out.push({ family, scope, shares }); };
  const guess = (n: string) => /comput|program|software|code|\bcs\b/i.test(n) ? one('Computer Science') : /math|mechanic|statistic|pure/i.test(n) ? one('Mathematics') : /piano|music|draw|art|writ/i.test(n) ? (id('Creativity') && id('Discipline') ? { [id('Creativity')!]: 75, [id('Discipline')!]: 25 } : one('Creativity')) : /chess|read|physics|history/i.test(n) ? one('Intellect') : null;
  for (const a of sources.activities) push('sanctuary', a.id, guess(a.name));
  for (const s of sources.subjects) push('academy', s, s === 'computer-science' ? one('Computer Science') : one('Mathematics'));
  for (const s of sources.studios) push('forge', s.id, guess(s.name));
  push('athena', null, one('Intellect'));
  return out;
}
