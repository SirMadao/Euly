// Mission Control (design/screens/mission-control.md): goals with ordered milestones, a weekly
// plan and a daily top three. A milestone is met only by a measured source (Academy coverage,
// settled Sanctuary time, a Forge criterion or a Forge measurement); manual text, planned time
// and ticking a plan item never satisfy one. The goal's own outcome (a grade) stays "Result
// pending" until a result record exists.

import type { Comparator, Criterion } from './forge';
export type MilestoneSource =
  | { kind: 'academy'; subject: string; target: number }
  | { kind: 'time'; activityId: string; from: string; to: string; targetMin: number }
  /** `was`: the criterion as Dan linked it; a later definition that changes it needs relinking. */
  | { kind: 'criterion'; studioId: string; skill: string; criterion: string; was?: Criterion }
  /** `unit`: the unit at linking; only measurements in that unit count. */
  | { kind: 'measure'; studioId: string; measureKey: string; context: string; op: Comparator; target: number; unit?: string };

export type Milestone = { id: string; goalId: string; position: number; title: string; source: MilestoneSource };
export type Goal = { id: string; title: string; horizon: string; outcome: string; position: number };

/** One milestone's result as Dan sees it. `value`/`target` are null when the source can't be read. */
export type MilestoneResult = { met: boolean; text: string; value: number | null; target: number | null; provisional: string | null; unavailable: string | null };
export const unavailable = (why: string): MilestoneResult => ({ met: false, text: why, value: null, target: null, provisional: null, unavailable: why });

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const minutesText = (min: number) => (min < 60 ? `${Math.floor(min)} min` : `${Math.floor(min / 60)} h ${String(Math.floor(min % 60)).padStart(2, '0')} min`);
const day = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

/** Academy: distinct reviewed topics against the subject's roster, with the tracker's data-quality state. */
export function academyResult(c: { reviewed: number; total: number; unresolved: number; expected: number; provisional: boolean }, target: number, syncedOn: string | null): MilestoneResult {
  // Dan's target is kept as he set it (review of PRs 29-34): a target above the roster is never
  // quietly lowered to the roster, it is shown with a note until he edits it.
  const of = target;
  const over = c.expected && target > c.expected ? `Target ${target} is above the ${c.expected}-topic roster: edit the milestone` : null;
  const provisional = [c.provisional ? `Provisional: ${c.total} rows imported, ${c.expected} expected${c.unresolved ? `, ${c.unresolved} to check` : ''}` : null, over].filter(Boolean).join(' · ') || null;
  return { met: c.reviewed >= of && !c.unresolved, value: c.reviewed, target: of, provisional, unavailable: null, text: `${c.reviewed} of ${of} reviewed${syncedOn ? ` · last synced ${day(syncedOn)}` : ''}` };
}

/** Sanctuary: settled focus minutes against a target; time not yet settled is labelled separately. */
export function timeResult(settledMin: number, unsettledMin: number, targetMin: number): MilestoneResult {
  return {
    met: settledMin >= targetMin, value: settledMin, target: targetMin, unavailable: null,
    provisional: unsettledMin > 0 ? `${minutesText(unsettledMin)} still running or awaiting review` : null,
    text: `${minutesText(settledMin)} of ${minutesText(targetMin)}`
  };
}

/** Forge criterion: qualifying takes under the studio's current definition. */
export function criterionResult(have: number, need: number): MilestoneResult {
  return { met: have >= need, value: have, target: need, provisional: null, unavailable: null, text: `${Math.min(have, need)} of ${plural(need, 'required take')} demonstrated` };
}

/**
 * Forge measurement, reach once: the best recorded value counts and is kept even if later values
 * fall back. Only observations of the same measure and context are compared.
 */
export function measureResult(obs: Array<{ value: number; observedOn: string; createdAt: number }>, op: Comparator, target: number, unit: string): MilestoneResult {
  if (!obs.length) return { met: false, value: null, target, provisional: null, unavailable: null, text: `No ${unit ? `${unit} ` : ''}recorded yet · target ${target}` };
  const sorted = [...obs].sort((a, b) => a.observedOn.localeCompare(b.observedOn) || a.createdAt - b.createdAt);
  const latest = sorted[sorted.length - 1]!;
  const best = sorted.reduce((b, o) => (op === 'atLeast' ? (o.value > b.value ? o : b) : o.value < b.value ? o : b));
  const met = op === 'atLeast' ? best.value >= target : best.value <= target;
  return { met, value: best.value, target, provisional: null, unavailable: null, text: `${op === 'atLeast' ? 'Highest' : 'Lowest'} recorded ${best.value} · ${day(best.observedOn)}; latest ${latest.value} · target ${target}${unit ? ` ${unit}` : ''}` };
}

/** "2 of 3 milestones met", naming the met ones. An unweighted count; different units stay separate. */
export function goalSummary(results: Array<{ title: string; result: MilestoneResult }>): { met: number; of: number; text: string; names: string[]; partial: boolean } {
  const met = results.filter((r) => r.result.met);
  const partial = results.some((r) => r.result.unavailable || r.result.provisional);
  if (!results.length) return { met: 0, of: 0, text: 'Choose a measure', names: [], partial: false };
  return { met: met.length, of: results.length, text: `${met.length} of ${plural(results.length, 'milestone')} met`, names: met.map((r) => r.title), partial };
}

// ---------- daily top three ----------

export type PriorityStatus = 'open' | 'done' | 'deferred';
export type PriorityOrigin = { kind: 'milestone' | 'intention' | 'academy' | 'forge' | 'own' | 'carried'; ref: string; why: string; href: string };
export type Priority = { id: string; day: string; position: number; title: string; origin: PriorityOrigin; status: PriorityStatus; deferredTo: string | null };
export const TOP = 3;

/** Today's list, ordered; deferred items stay on the day they were moved to, not this one. */
export const todays = (all: Priority[], dayKey: string) => all.filter((p) => p.day === dayKey && p.status !== 'deferred').sort((a, b) => a.position - b.position);

/** Yesterday's (or any earlier day's) items still open, offered for explicit rescheduling. */
export function carryOver(all: Priority[], dayKey: string): Priority[] {
  const today = new Set(todays(all, dayKey).map((p) => key(p)));
  return all.filter((p) => p.day < dayKey && p.status === 'open' && !today.has(key(p))).sort((a, b) => b.day.localeCompare(a.day) || a.position - b.position);
}
const key = (p: Pick<Priority, 'title' | 'origin'>) => `${p.origin.kind}:${p.origin.ref}:${p.title.trim().toLowerCase()}`;
/** Whether an action is already on the list (the same source and title). */
export const alreadyListed = (list: Priority[], c: Pick<Priority, 'title' | 'origin'>) => list.some((p) => key(p) === key(c));

/** Positions after moving item `id` by -1 (up) or +1 (down). */
export function moved(list: Priority[], id: string, by: -1 | 1): Array<{ id: string; position: number }> {
  const order = [...list].sort((a, b) => a.position - b.position);
  const i = order.findIndex((p) => p.id === id), j = i + by;
  if (i < 0 || j < 0 || j >= order.length) return [];
  [order[i], order[j]] = [order[j]!, order[i]!];
  return order.map((p, k) => ({ id: p.id, position: k + 1 })).filter((x) => list.find((p) => p.id === x.id)!.position !== x.position);
}
