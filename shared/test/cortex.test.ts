import { describe, expect, it } from 'vitest';
import { captureTitle, cortexGraph, outline, planCortexImport, searchNotes, type CortexNote } from '../src/cortex';

const note = (id: string, title: string, body: string): CortexNote => ({ id, title, body, aliases: [], createdAt: 0, updatedAt: 0, version: 1 });

describe('cortex', () => {
  const notes = [note('g', 'Graph traversal', '## Breadth-first search\nVisit neighbours using a [[Queue]].'), note('q', 'Queue', 'FIFO.'), note('m', 'Maze solver', 'Uses [[Graph traversal]].'), note('o', 'Loose idea', 'nothing linked')];
  it('graph edges, unresolved targets and orphans come from the text', () => {
    const g = cortexGraph([...notes, note('x', 'Broken', 'See [[Nowhere]]')]);
    expect(g.edges).toEqual([{ from: 'g', to: 'q' }, { from: 'm', to: 'g' }]);
    expect(g.unresolved).toEqual([{ from: 'x', target: 'Nowhere' }]);
    expect(g.orphans.map((n) => n.id)).toEqual(['o', 'x']);
  });
  it('search ranks title matches first and gives a body excerpt', () => {
    const hits = searchNotes(notes, 'queue');
    expect(hits.map((h) => h.note.id)).toEqual(['q', 'g']);
    expect(hits[1]!.excerpt).toBe('Visit neighbours using a [[Queue]].');
    expect(searchNotes(notes, '').length).toBe(4);
  });
  it('outline skips code fences', () => {
    expect(outline('# A\n```\n# not\n```\n### B')).toEqual([{ level: 1, text: 'A', line: 0 }, { level: 3, text: 'B', line: 4 }]);
  });
  it('capture titles use the first line', () => {
    expect(captureTitle('Look up Dijkstra [[x]]\nmore')).toBe('Look up Dijkstra x');
    expect(captureTitle('   ')).toBe('Untitled capture');
  });
  it('import never overwrites: unchanged is skipped, different text is a collision, re-import adds nothing', () => {
    const files = [{ path: 'CS/Queue.md', text: 'FIFO.' }, { path: 'CS/Maze solver.md', text: 'changed' }, { path: 'New.md', text: '---\naliases: [Fresh]\n---\nHello' }, { path: '.obsidian/x.md', text: '' }];
    const p = planCortexImport(files, notes);
    expect(p.unchanged).toEqual(['Queue']);
    expect(p.collisions).toEqual(['Maze solver']);
    expect(p.create).toEqual([{ title: 'New', body: 'Hello', aliases: ['Fresh'] }]);
    expect(planCortexImport([{ path: 'Queue.md', text: 'FIFO.' }], notes).create).toEqual([]);
  });
});
