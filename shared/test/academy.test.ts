import { describe, expect, it } from 'vitest';
import { EXAMS_2027, ageLine, checkReasons, coverage, countdown, parseTab, parseUkDate, rank, reviseNext, score, papersFor, scopeToPaper, scoreSentence, statusOf } from '../src/academy';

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
    expect(rank(tab.topics, TODAY)[0]!.reason).toBe('Due for review · 28 days since review · difficulty 2/5');
  });

  it('reserves one revise-next slot for a never-reviewed topic marked taught', () => {
    expect(reviseNext(tab.topics, TODAY).map((r) => r.topic.name)).toEqual(['Gamma', 'Beta', 'Delta']);
    expect(reviseNext(tab.topics, TODAY, 3, undefined, new Set([tab.topics[0]!.id])).map((r) => r.topic.name)).toEqual(['Gamma', 'Beta', 'Alpha']);
  });

  it('counts coverage and marks it provisional when counts or records disagree', () => {
    expect(coverage(tab.topics, 8, TODAY)).toEqual({ reviewed: 5, total: 8, unresolved: 1, expected: 8, provisional: true });
  });

  it('counts down to exam dates', () => {
    expect(countdown('2027-05-12', '2027-05-12')).toBe('Today');
    expect(countdown('2027-05-12', '2027-05-13')).toBe('Finished');
    expect(countdown(EXAMS_2027[0]!.date, TODAY)).toBe('152 days');
  });
});

// Regression cases A1-A5 from docs/reviews/2026-12-progression-review.md.
const topic = (name: string, date: string, diff: string, count = '1', days = ''): string[] => ['X', name, date, days, diff, count, ''];
const dmy = (iso: string) => { const [y, m, d] = iso.split('-'); return `${Number(d)}/${Number(m)}/${y!.slice(2)}`; };
const ago = (n: number, from = '2026-12-11') => { const d = new Date(from + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() - n); return dmy(d.toISOString().slice(0, 10)); };

describe('progression review: Academy', () => {
  it('A1 cut-offs and scores at both difficulties', () => {
    for (const [diff, scores] of [['1', [13, 14, 27, 28]], ['5', [25, 26, 39, 40]]] as const) {
      const t = parseTab('maths', rows([13, 14, 27, 28].map((n) => topic(`T${n}`, ago(n), diff)))).topics;
      expect(t.map((x) => statusOf(x, TODAY))).toEqual(['recent', 'stale', 'stale', 'overdue']);
      expect(t.map((x) => score(x, TODAY))).toEqual(scores);
    }
  });

  it('A2 equal scores go to the older review; overdue label does not promise first place', () => {
    const t = parseTab('maths', rows([topic('A', ago(28), '1'), topic('B', ago(16), '5'), topic('C', ago(27), '5')])).topics;
    const r = rank(t, TODAY);
    expect(r.map((x) => [x.topic.name, x.score])).toEqual([['C', 39], ['A', 28], ['B', 28]]);
    expect(r[1]!.status).toBe('overdue');
  });

  it('A3 future dates, contradictory rows, unknown dates and blank difficulty', () => {
    const t = parseTab('maths', rows([topic('Future', '12/12/26', '2'), topic('Claims', '', '', '0', '9'), topic('NoDate', '', '', '2'), topic('Unrated', ago(20), '')])).topics;
    expect(t.map((x) => statusOf(x, TODAY))).toEqual(['check', 'check', 'date-unknown', 'stale']);
    expect(t.map((x) => score(x, TODAY))).toEqual([null, null, null, 20]);
    expect(rank(t, TODAY)[0]!.reason).toBe('20 days since review · difficulty unrated');
    expect(coverage(t, 4, TODAY)).toMatchObject({ reviewed: 2, unresolved: 2 });
  });

  it('A4 never slot needs a taught topic, holds steady and respects capacity', () => {
    const t = parseTab('maths', rows([topic('U', '', '', '0'), topic('R30', ago(30), '1'), topic('R25', ago(25), '1'), topic('R20', ago(20), '1'), topic('N', '', '', '0')])).topics;
    const N = new Set([t[4]!.id]);
    expect(reviseNext(t, TODAY, 3, undefined, N).map((r) => r.topic.name)).toEqual(['R30', 'R25', 'N']);
    expect(reviseNext(t, TODAY, 3).map((r) => r.topic.name)).toEqual(['R30', 'R25', 'R20']);
    const onlyNever = [t[0]!, t[4]!];
    expect(reviseNext(onlyNever, TODAY, 3, undefined, N).map((r) => r.topic.name)).toEqual(['N']);
    expect(reviseNext(t, TODAY, 0, undefined, N)).toEqual([]);
    const both = new Set([t[0]!.id, t[4]!.id]);
    const pick = reviseNext(t, TODAY, 3, undefined, both).at(-1)!.topic.id;
    expect(reviseNext([...t].reverse(), TODAY, 3, undefined, both).at(-1)!.topic.id).toBe(pick);
  });

  it('A5 review age changes at London midnight, not 04:00', () => {
    const [t] = parseTab('maths', rows([topic('A', '27/3/27', '2')])).topics;
    expect(score(t!, '2027-03-27')).toBe(3);
    expect(score(t!, '2027-03-28')).toBe(4);
  });
});

describe('academy edge states (design/screens/academy-edge-states.md)', () => {
  const t = (body: string[][]) => parseTab('further-maths', rows([['Core Pure'], ...body])).topics;
  it('worked score sentences and age lines', () => {
    const [a, b, c, d] = t([
      ['A', 'A', '14/11/26', '', '5', '1'], // 27 days, diff 5 -> 39
      ['B', 'B', '13/11/26', '', '1', '1'], // 28 days, diff 1 -> 28
      ['C', 'C', '12/11/26', '', '2', '1'], // 29 days
      ['D', 'D', '21/11/26', '', '', '1']   // 20 days, unrated
    ]);
    expect(scoreSentence(a!, TODAY)).toBe('27 days since review + 3 × (difficulty 5 − 1) = 39');
    expect(scoreSentence(b!, TODAY)).toBe('28 days since review + 3 × (difficulty 1 − 1) = 28');
    expect(scoreSentence(d!, TODAY)).toBe('20 days + difficulty unrated (+0) = 20');
    expect(ageLine(a!, TODAY)).toBe('Stale · 27 days since review');
    expect(ageLine(b!, TODAY)).toBe('Due for review · 28 days since review');
    expect(ageLine(c!, TODAY)).toBe('Overdue by 1 day · 29 days since review');
    expect(statusOf(b!, TODAY)).toBe('overdue');
    expect(rank([a!, b!], TODAY).map((r) => r.topic.name)).toEqual(['A', 'B']);
  });
  it('check reasons state the conflicting values', () => {
    const [f, z, m] = t([['F', 'F', '12/12/26', '', '2', '1'], ['Z', 'Z', '', '4', '', '0'], ['M', 'M', '', '', '', '']]);
    expect(checkReasons(f!, TODAY)).toEqual(["Last reviewed 12 Dec; today's date is 11 Dec."]);
    expect(checkReasons(z!, TODAY)).toEqual(['0 reviews, but Days Since shows 4.']);
    expect(statusOf(m!, TODAY)).toBe('check');
    expect(checkReasons(m!, TODAY)[0]).toMatch(/Review history missing/);
  });
  it('identical duplicates are ignored; conflicting duplicates are both flagged and counted once', () => {
    const same = t([['R', 'Topic', '1/12/26', '', '2', '1'], ['R', 'Topic', '1/12/26', '', '2', '1']]);
    expect(same).toHaveLength(1);
    const diff = t([['R', 'Topic', '1/12/26', '', '2', '1'], ['R', 'Topic', '5/12/26', '', '3', '2']]);
    expect(diff.map((x) => statusOf(x, TODAY))).toEqual(['check', 'check']);
    expect(diff[0]!.problems[0]).toMatch(/row 8/);
    expect(diff[1]!.problems[0]).toMatch(/row 7/);
    expect(coverage(diff, 1, TODAY)).toMatchObject({ total: 1, unresolved: 1 });
    expect(reviseNext(diff, TODAY)).toEqual([]);
  });
  it('discovery rotates in identity order by learning day and ignores row order', () => {
    const body = [['N1', 'N1', '', '', '', '0'], ['N2', 'N2', '', '', '', '0'], ['N3', 'N3', '', '', '', '0']];
    const one = t(body), two = t([...body].reverse());
    const taught = new Set(one.map((x) => x.id));
    for (const key of ['2026-12-11', '2026-12-12', '2026-12-13']) {
      expect(reviseNext(one, TODAY, 3, undefined, taught, key)[0]!.topic.id).toBe(reviseNext(two, TODAY, 3, undefined, taught, key)[0]!.topic.id);
    }
    expect(reviseNext(one, TODAY, 3, undefined, taught)).toHaveLength(1);
    expect(reviseNext(one, TODAY, 3, undefined, taught)[0]!.reason).toMatch(/Reserved slot · unscored/);
  });
  it('paper scope uses confirmed mappings only', () => {
    expect(scopeToPaper(tab.topics, 'fm-fm1')!.topics.map((x) => x.name)).toEqual(['Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta', 'Beta']);
    expect(scopeToPaper(tab.topics, 'my-own-paper')).toBeNull();
  });
});

describe('paper mapping from spec sections', () => {
  const m = (section: string, ref = 'x') => papersFor({ subject: 'maths', strand: null, section, ref });
  it('maths by section heading; ambiguous or unknown sections stay unmapped', () => {
    expect(m('Pure: Algebra and functions')).toEqual(['ma-p1', 'ma-p2', 'ma-p3']);
    expect(m('Mechanics: Kinematics')).toEqual(['ma-p2']);
    expect(m('Statistics')).toEqual(['ma-p3']);
    expect(m('Overarching themes')).toEqual([]);
    expect(m('Pure and Mechanics')).toEqual([]);
  });
  it('computer science by spec ref', () => {
    const c = (ref: string) => papersFor({ subject: 'computer-science', strand: null, section: '', ref });
    expect([c('1.1.1'), c('2.3.1'), c('3.1')]).toEqual([['cs-01'], ['cs-02'], []]);
  });
});
