import { describe, expect, it } from 'vitest';
import { formatTimestamp, matches, parseTimestamp, progressError, progressText, quoteOfDay, spokenTimestamp, urlKey, videoAt } from '../src/athena';

describe('athena', () => {
  it('parses and formats timestamps', () => {
    expect(parseTimestamp('18:42')).toBe(1122);
    expect(parseTimestamp('1:02:15')).toBe(3735);
    expect(parseTimestamp('18:61')).toBeNull();
    expect(parseTimestamp('abc')).toBeNull();
    expect(formatTimestamp(1122)).toBe('18:42');
    expect(formatTimestamp(3735)).toBe('1:02:15');
    expect(spokenTimestamp(1122)).toBe('18 minutes 42 seconds');
  });
  it('describes progress and distinguishes zero from unknown', () => {
    expect(progressText({ unit: 'pages', value: 83, total: null })).toBe('p. 83');
    expect(progressText({ unit: 'pages', value: 83, total: 240 })).toBe('83 of 240 pages');
    expect(progressText({ unit: 'pages', value: 0, total: 240 })).toBe('0 of 240 pages');
    expect(progressText({ unit: 'pages', value: null, total: 240 })).toBeNull();
    expect(progressText({ unit: 'time', value: 1122, total: null })).toBe('18:42');
    expect(progressError({ unit: 'pages', value: 300, total: 240 })).toMatch(/beyond/);
    expect(progressError({ unit: 'percent', value: 120, total: null })).toMatch(/100/);
  });
  it('deep-links YouTube and normalises URLs for duplicates', () => {
    expect(videoAt('https://www.youtube.com/watch?v=abc', 1122)).toBe('https://www.youtube.com/watch?v=abc&t=1122s');
    expect(videoAt('https://vimeo.com/1', 5)).toBeNull();
    expect(urlKey('https://www.Example.com/a/?utm_source=x&id=2#top')).toBe('example.com/a?id=2');
    expect(urlKey('https://youtu.be/abc?t=30')).toBe('youtu.be/abc?t=30');
    expect(urlKey('javascript:alert(1)')).toBeNull();
  });
  it('rotates quotes daily through all before repeating', () => {
    const q = [{ id: 'b' }, { id: 'a' }, { id: 'c' }];
    expect([0, 1, 2, 3].map((d) => quoteOfDay(q, d)!.id)).toEqual(['a', 'b', 'c', 'a']);
    expect(quoteOfDay([], 4)).toBeNull();
  });
  it('filters by intersection', () => {
    const item = { type: 'book' as const, status: 'want' as const, tags: ['nn'], studios: ['s1'] };
    expect(matches(item, { type: 'book', status: null, tag: 'nn', studio: 's1' })).toBe(true);
    expect(matches(item, { type: 'book', status: 'finished', tag: null, studio: null })).toBe(false);
  });
});
