// Bushido (design/screens/bushido.md): principles in Dan's words, commitments that turn one into
// an observable action, and reflections. Dan decides what an experience meant: nothing here earns
// XP, completes a quest, builds a streak or grows an attribute, and a linked record never decides
// a commitment's outcome.

export type Principle = { id: string; name: string; sentence: string; archived: boolean };
export type CommitmentStatus = 'open' | 'kept' | 'released';
export type RecordRef = { kind: 'forge-page'; id: string; label: string; href: string };
export type CommitmentEvent = { at: number; what: 'created' | 'edited' | 'kept' | 'released' | 'reopened' | 'review-date'; action?: string; reviewOn?: string | null; note?: string };
export type Commitment = {
  id: string; action: string; principleId: string | null; reviewOn: string | null; ref: RecordRef | null;
  status: CommitmentStatus; history: CommitmentEvent[]; version: number; createdAt: number;
};
export type Reflection = { id: string; title: string; body: string; writtenOn: string; commitmentId: string | null; principleId: string | null; version: number; updatedAt: number };

export const REFLECTION_PROMPTS = ['What happened?', 'What mattered to you?', 'What would you try next?'] as const;

/** Open commitments: those with a review date first, in date order, then undated ones, newest first. */
export function openOrder(list: Commitment[]): Commitment[] {
  return list.filter((c) => c.status === 'open').sort((a, b) =>
    a.reviewOn && b.reviewOn ? a.reviewOn.localeCompare(b.reviewOn) || a.createdAt - b.createdAt
      : a.reviewOn ? -1 : b.reviewOn ? 1 : b.createdAt - a.createdAt);
}

/** "Review on Sunday 13 December", or "Review date was 9 December" once it has passed. Never "overdue". */
export function reviewText(reviewOn: string | null, today: string): string | null {
  if (!reviewOn) return null;
  const d = new Date(`${reviewOn}T12:00:00Z`);
  return reviewOn < today
    ? `Review date was ${d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' })}`
    : `Review on ${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}`;
}

export const COMMITMENT_LABEL: Record<CommitmentStatus, string> = { open: 'Open', kept: 'Kept', released: 'Released' };
