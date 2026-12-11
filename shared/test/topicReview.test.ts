import { describe, expect, it } from 'vitest';
import { parseTab, planReview, sameSnapshot, HEADER } from '../src';

const tab = (rows: string[][]) => parseTab('maths', [[], [], [], [], [...HEADER], ...rows]).topics;
const today = '2026-12-11';

describe('planReview', () => {
  const [t] = tab([['1.1', 'Proof', '01/12/2026', '10', '3', '2', '50%', '']]);
  it('updates the date and count when both are inputs', () => {
    const p = planReview(t!, ['1.1', 'Proof', '01/12/2026', '=TODAY()-C6', '3', '2', '50%', ''], today);
    expect(p.ok && p.changes.map((c) => [c.label, c.before, c.after, c.write])).toEqual([['Last Reviewed', '01/12/2026', '11/12/2026', '2026-12-11'], ['# of Reviews', '2', '3', '3']]);
    expect(p.ok && p.recalculated).toEqual(['Days Since']);
  });
  it('never overwrites a formula', () => {
    const p = planReview(t!, ['1.1', 'Proof', '01/12/2026', '10', '3', '=COUNTA(I6:Z6)', '', ''], today);
    expect(p.ok && p.changes.map((c) => c.label)).toEqual(['Last Reviewed']);
    expect(p.ok && p.recalculated).toEqual(['# of Reviews']);
    expect(planReview(t!, ['1.1', 'Proof', '=MAX(I6:Z6)', '', '3', '2'], today).ok).toBe(false);
  });
  it('refuses a row that moved or changed identity', () => {
    const p = planReview(t!, ['1.2', 'Induction', '', '', '', '0'], today);
    expect(p.ok).toBe(false);
  });
  it('a second review on the same day only adds to the count', () => {
    const [s] = tab([['1.1', 'Proof', '11/12/2026', '0', '3', '2', '', '']]);
    const p = planReview(s!, ['1.1', 'Proof', '11/12/2026', '0', '3', '2'], today);
    expect(p.ok && p.again).toBe(true);
    expect(p.ok && p.changes.map((c) => c.label)).toEqual(['# of Reviews']);
  });
  it('first review of a never-reviewed topic', () => {
    const [n] = tab([['1.3', 'Sets', '', '', '2', '0', '', '']]);
    const p = planReview(n!, ['1.3', 'Sets', '', '', '2', '0'], today);
    expect(p.ok && p.changes.map((c) => [c.before, c.after])).toEqual([['empty', '11/12/2026'], ['0', '1']]);
  });
  it('refuses rows that need checking', () => {
    const [c] = tab([['1.4', 'Bad', 'soon', '', '2', '1', '', '']]);
    expect(planReview(c!, ['1.4', 'Bad', 'soon', '', '2', '1'], today).ok).toBe(false);
  });
  it('compares snapshots with trailing blanks', () => {
    expect(sameSnapshot(['a', 'b'], ['a', 'b', '', ''])).toBe(true);
    expect(sameSnapshot(['a', 'b'], ['a', 'c'])).toBe(false);
  });
});
