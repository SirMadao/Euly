import { describe, expect, it } from 'vitest';
import { EXAMS_2027, coverage, countdown, parseTab, parseUkDate, rank, reviseNext, statusOf } from '../src/academy';

// Synthetic rows shaped like the tracker (no real data).
const rows = (body: string[][]) => [
  ['Board title'], ['', 'Topics', 'Reviewed'], ['', '5', '3'], [],
  ['Ref', 'Topic', 'Last Reviewed', 'Days Since', 'Difficulty', '# of Reviews', 'Progress', 'Notes'],
  ...body
];
const TODAY = '2026-12-11';
const tab = parseTab('further-maths', rows([
  ['Core Pure: Proof'],
  ['CP1', 'Alpha', '', '', '', '0', '░░░'],
  ['CP1', 'Beta', '1/12/26', '10', '5', '2', '██░'],          // 10 days, diff 5 -> 22
  ['Further Mechanics 1'],
  ['FM1.1', 'Gamma', '13/11/26', '28', '2', '1', '█░░'],       // 28 days, diff 2 -> 31 (overdue)
  ['FM1.1', 'Delta', '23/11/26', '18', '1', '1', '█░░'],       // 18 days, diff 1 -> 18 (stale)
  ['FM1.2', 'Epsilon', '10/12/26', '1', '5', '1', '█░░'],      // 1 day, diff 5 -> 13 (recent)
  ['FM1.2', 'Zeta', '', '', '3', '2', ''],                    // reviews but no date
  ['FM1.2', 'Eta', '31/2/26', '', '', '1', ''],               // invalid date
  ['', '', '', '', '', '', ''],
  ['FM1.2', 'Beta', '', '', '', '0']                           // same name, different ref: distinct
]));

describe('academy', () => {
  it('parses UK dates strictly', () => {
    expect(parseUkDate('26/8/26')).toBe('2026-08-26');
    expect(parseUkDate('1/12/2026')).toBe('2026-12-01');
    expect(parseUkDate('31/2/26')).toBeNull();
    expect(parseUkDate('2026-08-26')).toBeNull();
  });

  it('skips headings and blanks, keeps strands, gives stable distinct ids', () => {
    expect(tab.headerOk).toBe(true);
    expect(tab.topics.map((t) => t.name)).toEqual(['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Beta']);
    expect(tab.topics[0]!.strand).toBe('Core Pure');
    expect(tab.topics[2]!.strand).toBe('Further Mechanics 1');
    expect(new Set(tab.topics.map((t) => t.id)).size).toBe(8);
    expect(parseTab('further-maths', rows([['CP1', 'Beta', '1/12/26', '10', '5', '2']])).topics[0]!.id).toBe(tab.topics[1]!.id);
  });

  it('refuses a tab whose headers moved', () => {
    const bad = rows([]);
    bad[4] = ['Ref', 'Topic', 'Days Since'];
    expect(parseTab('maths', bad).headerOk).toBe(false);
  });

  it('classifies with the 14 / 28 day cut-offs', () => {
    const s = Object.fromEntries(tab.topics.map((t) => [t.name + t.ref, statusOf(t, TODAY)]));
    expect(s).toMatchObject({ AlphaCP1: 'never', BetaCP1: 'recent' });
    expect(statusOf(tab.topics[2]!, TODAY)).toBe('overdue');
    expect(statusOf(tab.topics[3]!, TODAY)).toBe('stale');
    expect(statusOf(tab.topics[5]!, TODAY)).toBe('date-unknown');
    expect(statusOf(tab.topics[6]!, TODAY)).toBe('check');
  });

  it('ranks by days + 3 x (difficulty - 1), with Dan\'s worked example', () => {
    expect(rank(tab.topics, TODAY).map((r) => [r.topic.name, r.score])).toEqual([['Gamma', 31], ['Beta', 22], ['Delta', 18], ['Epsilon', 13]]);
    expect(rank(tab.topics, TODAY)[0]!.reason).toBe('Overdue by 0 days · difficulty 2/5');
  });

  it('reserves one revise-next slot for a never-reviewed topic', () => {
    expect(reviseNext(tab.topics, TODAY).map((r) => r.topic.name)).toEqual(['Gamma', 'Beta', 'Alpha']);
  });

  it('counts coverage and marks it provisional when counts or records disagree', () => {
    expect(coverage(tab.topics, 8)).toEqual({ reviewed: 5, total: 8, unresolved: 1, expected: 8, provisional: true });
  });

  it('counts down to exam dates', () => {
    expect(countdown('2027-05-12', '2027-05-12')).toBe('Today');
    expect(countdown('2027-05-12', '2027-05-13')).toBe('Finished');
    expect(countdown(EXAMS_2027[0]!.date, TODAY)).toBe('152 days');
  });
});
