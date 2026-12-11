// A small, safe Markdown renderer for studio pages: builds React elements (never HTML strings).
// Supports headings, lists, blockquotes and Obsidian callouts, fenced code, paragraphs, **bold**,
// *italic*, `code`, http(s) links, [[wikilinks]], ![[athena:id|Title]] embeds and #tags.
import { Fragment, type ReactNode } from 'react';
import { athenaId, linkLabel, parseLinks, type WikiLink } from '@euly/shared';

export type MdContext = {
  link: (l: WikiLink, key: string) => ReactNode;
  embed: (l: WikiLink, key: string) => ReactNode;
  tag: (t: string, key: string) => ReactNode;
};

type Block =
  | { k: 'h'; level: number; text: string; line: number }
  | { k: 'p'; text: string }
  | { k: 'ul' | 'ol'; items: string[] }
  | { k: 'quote'; title: string | null; lines: string[] }
  | { k: 'code'; text: string }
  | { k: 'embed'; text: string };

export function blocks(src: string): Block[] {
  const lines = src.replace(/\r\n/g, '\n').split('\n');
  const out: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (/^\s*```/.test(line)) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^\s*```/.test(lines[i]!)) buf.push(lines[i++]!);
      i++;
      out.push({ k: 'code', text: buf.join('\n') });
      continue;
    }
    const h = /^(#{1,6})\s+(.*)$/.exec(line);
    if (h) { out.push({ k: 'h', level: h[1]!.length, text: h[2]!, line: i }); i++; continue; }
    if (/^\s*!\[\[[^\]]+\]\]\s*$/.test(line)) { out.push({ k: 'embed', text: line.trim() }); i++; continue; }
    if (/^\s*>/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i]!)) buf.push(lines[i++]!.replace(/^\s*>\s?/, ''));
      const c = /^\[!(\w+)\][-+]?\s*(.*)$/.exec(buf[0] ?? '');
      out.push({ k: 'quote', title: c ? c[2] || c[1]!.charAt(0).toUpperCase() + c[1]!.slice(1) : null, lines: c ? buf.slice(1) : buf });
      continue;
    }
    const li = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) {
      const ordered = /\d/.test(li[1]!);
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]!);
        if (!m || /\d/.test(m[1]!) !== ordered) break;
        items.push(m[2]!.replace(/^\[( |x)\]\s*/i, (_, x: string) => (x === ' ' ? '☐ ' : '☑ ')));
        i++;
      }
      out.push({ k: ordered ? 'ol' : 'ul', items });
      continue;
    }
    if (!line.trim()) { i++; continue; }
    const buf: string[] = [];
    while (i < lines.length && lines[i]!.trim() && !/^(#{1,6}\s|\s*>|\s*([-*+]|\d+[.)])\s|\s*```)/.test(lines[i]!)) buf.push(lines[i++]!);
    out.push({ k: 'p', text: buf.join('\n') });
  }
  return out;
}

const INLINE = /(!?\[\[[^[\]\n]+?\]\])|(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*|_[^_\s][^_]*_)|(\[[^\]]+\]\((https?:\/\/[^)\s]+)\))|(https?:\/\/[^\s)]+)|((?:^|(?<=[\s(]))#[A-Za-z][\w/-]*)/g;

export function inline(text: string, ctx: MdContext, kp: string): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0, n = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index! > last) out.push(text.slice(last, m.index));
    const k = `${kp}-${n++}`;
    if (m[1]) { const l = parseLinks(m[1])[0]!; out.push(l.embed ? ctx.embed(l, k) : ctx.link(l, k)); }
    else if (m[2]) out.push(<code key={k}>{m[2].slice(1, -1)}</code>);
    else if (m[3]) out.push(<strong key={k}>{inline(m[3].slice(2, -2), ctx, k)}</strong>);
    else if (m[4]) out.push(<em key={k}>{inline(m[4].slice(1, -1), ctx, k)}</em>);
    else if (m[5]) out.push(<a key={k} href={m[6]} target="_blank" rel="noreferrer">{/^\[([^\]]+)\]/.exec(m[5])![1]}</a>);
    else if (m[7]) out.push(<a key={k} href={m[7]} target="_blank" rel="noreferrer">{m[7]}</a>);
    else if (m[8]) out.push(ctx.tag(m[8].slice(1).toLowerCase(), k));
    last = m.index! + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const withBreaks = (text: string, ctx: MdContext, kp: string) => text.split('\n').map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l, ctx, `${kp}-${i}`)}</Fragment>);

export function Markdown({ source, ctx }: { source: string; ctx: MdContext }) {
  return (
    <div className="md flex flex-col gap-[var(--space-md)]">
      {blocks(source).map((b, i) => {
        const k = `b${i}`;
        switch (b.k) {
          case 'h': {
            const H = (`h${Math.min(6, b.level + 2)}`) as 'h3';
            return <H key={k} className="m-0">{inline(b.text, ctx, k)}</H>;
          }
          case 'p': return <p key={k} className="m-0">{withBreaks(b.text, ctx, k)}</p>;
          case 'ul': return <ul key={k} className="m-0 pl-[var(--space-lg)] flex flex-col gap-[var(--space-xs)]">{b.items.map((t, j) => <li key={j}>{inline(t, ctx, `${k}-${j}`)}</li>)}</ul>;
          case 'ol': return <ol key={k} className="m-0 pl-[var(--space-lg)] flex flex-col gap-[var(--space-xs)]">{b.items.map((t, j) => <li key={j}>{inline(t, ctx, `${k}-${j}`)}</li>)}</ol>;
          case 'code': return <pre key={k} className="m-0 p-[var(--space-md)] rounded-control bg-surface-raised overflow-x-auto"><code>{b.text}</code></pre>;
          case 'embed': return <Fragment key={k}>{ctx.embed(parseLinks(b.text)[0]!, k)}</Fragment>;
          case 'quote':
            return (
              <blockquote key={k} className="m-0 rounded-control bg-surface-raised p-[var(--space-md)] flex flex-col gap-[var(--space-xs)]" style={{ borderLeft: 'var(--layout-stroke, 3px) solid var(--accent)' }}>
                {b.title && <p className="m-0 font-[number:var(--weight-medium)]">{inline(b.title, ctx, `${k}t`)}</p>}
                {b.lines.length > 0 && <p className="m-0">{withBreaks(b.lines.join('\n'), ctx, k)}</p>}
              </blockquote>
            );
        }
      })}
    </div>
  );
}

/** Plain-text label of an embed that isn't an Athena item (attachments, plugin embeds). */
export const embedText = (l: WikiLink) => (athenaId(l) ? null : linkLabel(l));
