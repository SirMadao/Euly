// Odyssey quests (design/screens/odyssey.md). Progress and rewards are derived from the same
// settled, eligible facts as XP, so every device computes the same result and nothing is synced.
// A finished cycle earns its reward once (a deterministic ledger id); there is no Claim button,
// an unfinished cycle closes quietly, and rest days cost nothing.
import { derivedId } from './ids';
import { learningDayKey, learningDayStart, learningDaysBetween, nextLearningDayStart } from './day';
import { weekEnd, weekStart } from './odyssey';
import type { FocusSpan } from './session';
import type { LedgerEntry, OffPeriod } from './xp';

export const QUEST_RULE = { id: 'quest', version: 1 } as const;
/** A daily quest is worth 10 minutes of focus, a weekly one 30 (Dan chose these, 2026-12-11). */
export const QUEST_XP = { daily: 10, weekly: 30 } as const;
/**
 * The least credited focus that counts for a quest: a session, or a day of focus (review 2026-12:
 * a one-millisecond session must not complete a quest). Ten minutes, the same as a daily quest's XP.
 */
export const QUEST_MIN_MS = 10 * 60_000;
/**
 * The minimum is not retroactive (review of PRs 29-34): it applies to quest cycles that start on
 * or after the learning day that begins 2026-12-12 04:00 London, the first full day after it
 * shipped. Earlier cycles keep the rule they were earned under: any credited focus counts.
 */
export const QUEST_MIN_FROM = Date.parse('2026-12-12T04:00:00Z');
const minFor = (start: number) => (start >= QUEST_MIN_FROM ? QUEST_MIN_MS : 0);
const meets = (ms: number, min: number) => (min ? ms >= min : ms > 0);

export type QuestKey = 'session' | 'evidence' | 'focus-days' | 'topics';
export type Quest = { key: QuestKey; cycle: 'daily' | 'weekly'; name: string; of: number };
export const QUESTS: Quest[] = [
  { key: 'session', cycle: 'daily', name: 'Finish one credited Sanctuary session', of: 1 },
  { key: 'evidence', cycle: 'daily', name: 'Record evidence for a Forge criterion', of: 1 },
  { key: 'focus-days', cycle: 'weekly', name: 'Focus on three different days', of: 3 },
  { key: 'topics', cycle: 'weekly', name: 'Review two distinct Academy topics', of: 2 }
];
export const questName = (k: string) => QUESTS.find((q) => q.key === k)?.name ?? k;

export type QuestFacts = {
  /** Finished sessions. */
  sessions: Array<{ id: string; endedAt: number | null }>;
  /** Eligible credited focus spans (settled, allocated, gamification-off removed). */
  spans: FocusSpan[];
  /** When each evidence record was recorded (not the observation date typed). */
  evidence: number[];
  /** Academy review events: the topic and the instant Euly saw the review (durable, never moved). */
  reviews: Array<{ id: string; at: number; reviewedOn?: string }>;
  off: OffPeriod[];
  now: number;
};

const isOff = (off: OffPeriod[], t: number) => off.some((p) => t >= p.from && (p.to === null || t < p.to));
/** Whether gamification was off at any moment in [from, to). */
export const offDuring = (off: OffPeriod[], from: number, to: number) => off.some((p) => p.from < to && (p.to === null || p.to > from));

const civilDate = (ms: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London' }).format(ms);
/**
 * A review event earns quest credit only when the review is known to have happened then
 * (review of PRs 29-34): the Sheet date is the day Euly saw it (Mark reviewed writes today's
 * date), and gamification was on from the start of that learning day until Euly saw it. A count
 * corrected under an old date, or a review that may have happened while off, is coverage only.
 */
function reviewCounts(r: { at: number; reviewedOn?: string }, off: OffPeriod[]): boolean {
  if (r.reviewedOn === undefined) return !isOff(off, r.at);
  if (r.reviewedOn !== civilDate(r.at) && r.reviewedOn !== learningDayKey(r.at)) return false;
  return !offDuring(off, Math.min(learningDayStart(Date.parse(`${r.reviewedOn}T12:00:00Z`)), r.at), r.at + 1);
}

/**
 * Progress of one quest in the cycle starting at `start`, counted up to `now`, and the instant it
 * was completed (null while unfinished).
 */
export function questProgress(q: Quest, f: QuestFacts, start: number): { done: number; completedAt: number | null } {
  const end = Math.min(q.cycle === 'daily' ? nextLearningDayStart(start) : weekEnd(start), f.now + 1);
  const firstN = (times: number[]) => { const t = [...times].sort((a, b) => a - b); return { done: t.length, completedAt: t.length >= q.of ? t[q.of - 1]! : null }; };
  switch (q.key) {
    case 'session': {
      // A finished session with at least QUEST_MIN_MS of credited time in this learning day,
      // finished while gamification was on: an ineligible finish never takes the first place.
      const min = minFor(start);
      const credited = new Map<string, number>();
      for (const p of f.spans) { const ms = Math.min(p.end, end) - Math.max(p.start, start); if (ms > 0) credited.set(p.sessionId, (credited.get(p.sessionId) ?? 0) + ms); }
      return firstN(f.sessions.filter((s) => s.endedAt !== null && s.endedAt >= start && s.endedAt < end && !isOff(f.off, s.endedAt) && meets(credited.get(s.id) ?? 0, min)).map((s) => s.endedAt!));
    }
    case 'evidence': return firstN(f.evidence.filter((t) => t >= start && t < end && !isOff(f.off, t)));
    case 'focus-days': {
      // A day counts once it has QUEST_MIN_MS of credited focus, at the instant it reached it.
      const min = minFor(start);
      const pieces: Array<{ day: string; a: number; b: number }> = [];
      for (const p of f.spans) {
        const a = Math.max(p.start, start), b = Math.min(p.end, end);
        if (b <= a) continue;
        for (const d of learningDaysBetween(a, b)) pieces.push({ day: d.key, a: Math.max(a, d.start), b: Math.min(b, nextLearningDayStart(d.start)) });
      }
      pieces.sort((x, y) => x.a - y.a);
      const sum = new Map<string, number>(), reached = new Map<string, number>();
      for (const x of pieces) {
        if (reached.has(x.day)) continue;
        const before = sum.get(x.day) ?? 0, after = before + (x.b - x.a);
        if (meets(after, min)) reached.set(x.day, x.a + Math.max(0, min - before));
        sum.set(x.day, after);
      }
      return firstN([...reached.values()]);
    }
    case 'topics': {
      // Distinct topics with a review event in this week, each at its first event.
      const first = new Map<string, number>();
      for (const r of f.reviews) if (r.at >= start && r.at < end && reviewCounts(r, f.off) && !(first.get(r.id)! <= r.at)) first.set(r.id, r.at);
      return firstN([...first.values()]);
    }
  }
}

/**
 * Earned awards kept across rule changes win over a fresh computation of the same quest cycle
 * (same source id), so an award keeps its original date and rule and is never counted twice.
 */
export function keepEarned(kept: LedgerEntry[], fresh: LedgerEntry[]): LedgerEntry[] {
  const bySource = new Map<string, LedgerEntry>();
  for (const e of [...kept, ...fresh]) if (!bySource.has(e.sourceId)) bySource.set(e.sourceId, e);
  return [...bySource.values()];
}

/** One ledger entry per completed quest cycle, dated on the learning day it was completed. */
export function questLedger(f: QuestFacts, earliest: number): LedgerEntry[] {
  const out: LedgerEntry[] = [];
  const add = (q: Quest, start: number) => {
    const { completedAt } = questProgress(q, f, start);
    if (completedAt === null || isOff(f.off, completedAt)) return;
    const cycle = learningDayKey(start);
    out.push({ id: derivedId(QUEST_RULE.id, QUEST_RULE.version, q.key, cycle), ruleId: QUEST_RULE.id, ruleVersion: QUEST_RULE.version, sourceId: `${q.key}:${cycle}`, period: learningDayKey(completedAt), units: QUEST_XP[q.cycle] });
  };
  if (earliest > f.now) return out;
  for (const d of learningDaysBetween(earliest, f.now + 1)) for (const q of QUESTS) if (q.cycle === 'daily') add(q, d.start);
  for (let w = weekStart(earliest); w <= f.now; w = weekEnd(w)) for (const q of QUESTS) if (q.cycle === 'weekly') add(q, w);
  return out;
}
