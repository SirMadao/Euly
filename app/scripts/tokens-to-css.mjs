// Turns design/tokens.json (owned by ChatGPT) into CSS custom properties.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(resolve(here, '../../design/tokens.json'), 'utf8'));
const out = resolve(here, '../src/styles/tokens.css');

const dim = (v) => `${v.value}${v.unit}`;
const colour = (v) => v.hex ?? `rgb(${v.components.map((c) => Math.round(c * 255)).join(' ')} / ${v.alpha ?? 1})`;

function colours(theme) {
  const lines = [];
  for (const [k, v] of Object.entries(tokens.colour[theme])) {
    if (k.startsWith('$')) continue;
    if (k === 'subject') {
      for (const [s, sv] of Object.entries(v)) if (!s.startsWith('$')) lines.push(`  --subject-${s}: ${colour(sv.$value)};`);
    } else lines.push(`  --${k}: ${colour(v.$value)};`);
  }
  return lines.join('\n');
}

function group(name, prefix, fmt) {
  return Object.entries(tokens[name] ?? {})
    .filter(([k]) => !k.startsWith('$'))
    .map(([k, v]) => `  --${prefix}-${k}: ${fmt(v.$value)};`)
    .join('\n');
}

const t = tokens.typography;
const typo = [
  ...Object.entries(t.family).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `  --font-${k}: ${v.$value.map((f) => (f.includes(' ') ? `"${f}"` : f)).join(', ')};`),
  ...Object.entries(t.size).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `  --size-${k}: ${dim(v.$value)};`),
  ...Object.entries(t.weight).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `  --weight-${k}: ${v.$value};`),
  ...Object.entries(t.leading).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `  --leading-${k}: ${v.$value};`)
].join('\n');

const sh = tokens.shadow.overlay.$value;
const shadow = `  --shadow-overlay: ${dim(sh.offsetX)} ${dim(sh.offsetY)} ${dim(sh.blur)} ${dim(sh.spread)} ${colour(sh.color)};`;

const css = `/* Generated from design/tokens.json by scripts/tokens-to-css.mjs. Do not edit. */
:root, [data-theme='dark'] {
${colours('dark')}
  color-scheme: dark;
}
[data-theme='light'] {
${colours('light')}
  color-scheme: light;
}
:root {
${typo}
${group('space', 'space', dim)}
${group('radius', 'radius', dim)}
${group('layout', 'layout', dim)}
${group('motion', 'motion', dim)}
${shadow}
}
@media (prefers-reduced-motion: reduce) {
  :root { --motion-state: 0ms; --motion-sheet: 0ms; }
}
`;
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, css);
export const SUBJECT_COLOURS = Object.keys(tokens.colour.dark.subject).filter((k) => !k.startsWith('$'));
writeFileSync(resolve(here, '../src/styles/subjects.ts'), `// Generated. Do not edit.\nexport const SUBJECT_COLOURS = ${JSON.stringify(SUBJECT_COLOURS)} as const;\nexport type SubjectColour = (typeof SUBJECT_COLOURS)[number];\n`);
