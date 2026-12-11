import { describe, expect, it } from 'vitest';
import { agenda, normaliseEvents } from '../src/calendar';
import { londonInstant } from '../src/day';

const midnight = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return londonInstant(y!, m!, dd!, 0); };
const t = (h: number, mi = 0) => londonInstant(2026, 12, 11, h, mi);

describe('calendar', () => {
  const ev = normaliseEvents('primary', [
    { id: 'a', summary: 'Maths', start: { dateTime: '2026-12-11T09:00:00Z' }, end: { dateTime: '2026-12-11T10:00:00Z' } },
    { id: 'b', summary: 'CS', start: { dateTime: '2026-12-11T11:00:00Z' }, end: { dateTime: '2026-12-11T12:00:00Z' } },
    { id: 'c', summary: 'Chess club', start: { dateTime: '2026-12-11T15:00:00Z' }, end: { dateTime: '2026-12-11T16:00:00Z' } },
    { id: 'd', summary: 'Inset day', start: { date: '2026-12-11' }, end: { date: '2026-12-12' } },
    { id: 'x', status: 'cancelled', start: { dateTime: '2026-12-11T13:00:00Z' }, end: { dateTime: '2026-12-11T14:00:00Z' } },
    { id: 'y', summary: 'Declined', attendees: [{ self: true, responseStatus: 'declined' }], start: { dateTime: '2026-12-11T13:00:00Z' }, end: { dateTime: '2026-12-11T14:00:00Z' } },
    { id: 'z', summary: 'Tomorrow', start: { dateTime: '2026-12-12T09:00:00Z' }, end: { dateTime: '2026-12-12T10:00:00Z' } }
  ], null, midnight);
  it('drops cancelled and declined events', () => expect(ev.map((e) => e.id)).toEqual(['a', 'b', 'c', 'd', 'z']));
  it('lists today with all-day first and marks now and next', () => {
    const rows = agenda(ev, midnight('2026-12-11'), midnight('2026-12-12'), t(11, 30));
    expect(rows.map((r) => [r.id, r.state])).toEqual([['d', 'later'], ['a', 'done'], ['b', 'now'], ['c', 'next']]);
  });
});
