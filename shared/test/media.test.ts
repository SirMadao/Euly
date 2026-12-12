import { describe, expect, it } from 'vitest';
import { embedSize, freeName, imageRefs, isImageName, pastedName, usedImages } from '../src/media';

describe('media', () => {
  it('finds image embeds by file name, ignoring notes and Athena embeds', () => {
    const body = 'See ![[attachments/Board 1.png|300]] and ![[diagram.JPG]]\n![[Other note]] ![[athena:abc|Book]] [[not-embed.png]]';
    expect(imageRefs(body)).toEqual(['Board 1.png', 'diagram.JPG']);
    expect(isImageName('a.webp')).toBe(true);
    expect(isImageName('a.pdf')).toBe(false);
  });
  it('names pasted images like Obsidian and finds a free name', () => {
    expect(pastedName(new Date(2026, 11, 12, 21, 5, 9).getTime(), 'png')).toBe('Pasted image 20261212210509.png');
    expect(freeName('x.png', ['X.PNG', 'x 1.png'])).toBe('x 2.png');
    expect(freeName('y.png', ['x.png'])).toBe('y.png');
  });
  it('reads width or alt text from the alias', () => {
    expect(embedSize('300')).toEqual({ width: 300, alt: null });
    expect(embedSize('300x200')).toEqual({ width: 300, alt: null });
    expect(embedSize('A board')).toEqual({ width: null, alt: 'A board' });
    expect(embedSize(null)).toEqual({ width: null, alt: null });
  });
  it('collects images used across pages, case-insensitively', () => {
    expect([...usedImages(['![[A.png]]', 'x ![[b.gif|50]]'])]).toEqual(['a.png', 'b.gif']);
  });
});
