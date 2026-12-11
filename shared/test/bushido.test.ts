import { describe, expect, it } from 'vitest';
import { openOrder, reviewText, type Commitment } from '../src';

const c = (id: string, reviewOn: string | null, createdAt: number, status: Commitment['status'] = 'open'): Commitment =>
  ({ id, action: id, principleId: null, reviewOn, ref: null, status, history: [], version: 1, createdAt });

describe('bushido', () => {
  it('dated commitments come first in date order, then undated; closed ones are not listed', () => {
    expect(openOrder([c('u1', null, 1), c('d2', '2026-12-20', 2), c('d1', '2026-12-13', 3), c('u2', null, 4), c('k', '2026-12-01', 5, 'kept')]).map((x) => x.id)).toEqual(['d1', 'd2', 'u2', 'u1']);
  });
  it('a passed review date is described, never called overdue', () => {
    expect(reviewText('2026-12-13', '2026-12-11')).toBe('Review on Sunday 13 December');
    expect(reviewText('2026-12-09', '2026-12-11')).toBe('Review date was 9 December');
    expect(reviewText(null, '2026-12-11')).toBeNull();
  });
});
