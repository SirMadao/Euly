// Turns design/tokens.json (owned by ChatGPT) into CSS custom properties.
// v2: two styles (minimal, cockpit) x two modes (dark, light), resolved from theme.<style>.<mode>.
//
// Implementation deviation (recorded in docs/adr/0002-visual-v2.md): subject tints are
// recomputed here at stronger strengths than the design's 3.5-5.5% / 7.5-11.5%, because
// those were too faint to see. Every tint is checked for WCAG AA text contrast and the
// build fails if any pair drops below 4.5:1.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const tokens = JSON.parse(readFileSync(resolve(here, '../../design/tokens.json'), 'utf8'));
const out = resolve(here, '../src/styles/tokens.css');

/** Tint strengths: how much of the subject colour is mixed into the surface. */
export const TINT = {
  minimal: { dark: { panel: 0.08, selected: 0.16 }, light: { panel: 0.06, selected: 0.12 } },
  cockpit: { dark: { panel: 0.16, selected: 0.26 }, light: { panel: 0.12, selected: 0.2 } }
};
const STYLES = ['minimal', 'cockpit'];
const MODES = ['dark', 'light'];

const get = (path) => path.split('.').reduce((o, k) => o?.[k], tokens);
function resolveValue(v, seen = 0) {
  if (seen > 20) throw new Error('alias loop');
  if (typeof v === 'string' && /^\{.+\}$/.test(v)) {
    const t = get(v.slice(1, -1));
    if (!t) throw new Error(`Unknown alias ${v}`);
    return resolveValue(t.$value ?? t, seen + 1);
  }
  return v;
}
const dim = (v) => `${v.value}${v.unit}`;
const hexOf = (c) => {
  c = resolveValue(c);
  return c.hex ? c.hex.slice(0, 7) : '#' + c.components.map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('');
};
const cssColour = (c) => {
  c = resolveValue(c);
  if (c.alpha != null && c.alpha < 1) return `rgb(${c.components.map((x) => Math.round(x * 255)).join(' ')} / ${c.alpha})`;
  return hexOf(c);
};
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const toHex = (a) => '#' + a.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('').toUpperCase();
const mix = (base, top, t) => toHex(rgb(base).map((b, i) => b + (rgb(top)[i] - b) * t));
const lum = (hex) => {
  const [r, g, b] = rgb(hex).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const failures = [];
const report = [];

function palette(style, mode) {
  const t = tokens.theme[style][mode];
  const v = (k) => hexOf(t[k].$value);
  const lines = [];
  const roles = ['canvas', 'surface', 'surface-raised', 'text', 'text-muted', 'accent', 'on-accent', 'success', 'warning', 'danger', 'border', 'focus'];
  for (const k of roles) lines.push(`  --${k}: ${v(k)};`);
  const subjects = Object.keys(t.subject).filter((k) => !k.startsWith('$'));
  const surface = v('surface');
  let minText = Infinity, minSubject = Infinity;
  for (const s of subjects) {
    const sc = hexOf(t.subject[s].$value);
    const panel = mix(surface, sc, TINT[style][mode].panel);
    const selected = mix(surface, sc, TINT[style][mode].selected);
    lines.push(`  --subject-${s}: ${sc};`, `  --tint-panel-${s}: ${panel};`, `  --tint-selected-${s}: ${selected};`);
    for (const bg of [panel, selected]) {
      for (const fg of ['text', 'text-muted', 'accent']) {
        const r = contrast(v(fg), bg);
        minText = Math.min(minText, r);
        if (r < 4.5) failures.push(`${style}/${mode} ${fg} on ${s} tint: ${r.toFixed(2)}:1`);
      }
      const r = contrast(sc, bg);
      minSubject = Math.min(minSubject, r);
      if (r < 3) failures.push(`${style}/${mode} subject ${s} stroke on its tint: ${r.toFixed(2)}:1`);
    }
  }
  report.push(`${style}/${mode}: text on tints >= ${minText.toFixed(2)}:1, subject stroke on tints >= ${minSubject.toFixed(2)}:1`);
  lines.push(`  --xp-fill: ${hexOf(t.xp.fill.$value)};`, `  --xp-track: ${hexOf(t.xp.track.$value)};`);
  lines.push(`  --level-ink: ${hexOf(t.level.ink.$value)};`, `  --level-surface: ${hexOf(t.level.surface.$value)};`);
  for (const [k, r] of Object.entries(t.rarity)) if (!k.startsWith('$')) lines.push(`  --rarity-${k}: ${hexOf(r.$value)};`);
  const g = resolveValue(t['accent-gradient'].$value);
  lines.push(`  --accent-gradient: linear-gradient(to right, ${g.map((s) => `${hexOf(s.color)} ${s.position * 100}%`).join(', ')});`);
  const e = resolveValue(t['active-elevation'].$value);
  const alpha = resolveValue(e.color).alpha ?? 1;
  lines.push(`  --active-elevation: ${alpha === 0 ? 'none' : `${dim(e.offsetX)} ${dim(e.offsetY)} ${dim(e.blur)} ${dim(e.spread)} ${cssColour(e.color)}`};`);
  lines.push(`  color-scheme: ${mode};`);
  return lines.join('\n');
}

const blocks = [];
for (const style of STYLES) {
  for (const mode of MODES) {
    const sel = [`[data-style='${style}'][data-theme='${mode}']`];
    if (style === 'cockpit' && mode === 'dark') sel.unshift(':root');
    blocks.push(`${sel.join(', ')} {\n${palette(style, mode)}\n}`);
  }
}

const group = (name, prefix, fmt) =>
  Object.entries(tokens[name] ?? {})
    .filter(([k, v]) => !k.startsWith('$') && v.$value !== undefined)
    .map(([k, v]) => `  --${prefix}-${k}: ${fmt(v.$value)};`)
    .join('\n');
const nested = (obj, prefix) =>
  Object.entries(obj).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `  --${prefix}-${k}: ${dim(v.$value)};`).join('\n');

const t = tokens.typography;
const typo = [
  ...Object.entries(t.family).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `  --font-${k}: ${v.$value.map((f) => (f.includes(' ') ? `"${f}"` : f)).join(', ')};`),
  ...Object.entries(t.size).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `  --size-${k}: ${dim(v.$value)};`),
  ...Object.entries(t.weight).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `  --weight-${k}: ${v.$value};`),
  ...Object.entries(t.leading).filter(([k]) => !k.startsWith('$')).map(([k, v]) => `  --leading-${k}: ${v.$value};`)
].join('\n');

const sh = tokens.shadow.overlay.$value;
const shadow = `  --shadow-overlay: ${dim(sh.offsetX)} ${dim(sh.offsetY)} ${dim(sh.blur)} ${dim(sh.spread)} ${cssColour(sh.color)};`;

const css = `/* Generated from design/tokens.json by scripts/tokens-to-css.mjs. Do not edit. */
${blocks.join('\n')}
:root {
${typo}
${group('space', 'space', dim)}
${group('radius', 'radius', dim)}
${group('layout', 'layout', dim)}
${nested(tokens.layout.icon, 'icon')}
${nested(tokens.layout.instrument, 'instrument')}
${group('motion', 'motion', dim)}
${shadow}
}
@media (prefers-reduced-motion: reduce) {
  :root { --motion-state: 0ms; --motion-sheet: 0ms; --motion-reward: 0ms; }
}
`;

if (failures.length) {
  console.error('Contrast check failed:\n  ' + failures.join('\n  '));
  process.exit(1);
}
console.log('tokens: ' + report.join('; '));
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, css);
const SUBJECT_COLOURS = Object.keys(tokens.colour.dark.subject).filter((k) => !k.startsWith('$'));
writeFileSync(resolve(here, '../src/styles/subjects.ts'), `// Generated. Do not edit.\nexport const SUBJECT_COLOURS = ${JSON.stringify(SUBJECT_COLOURS)} as const;\nexport type SubjectColour = (typeof SUBJECT_COLOURS)[number];\n`);
