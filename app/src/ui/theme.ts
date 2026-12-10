export type Theme = 'dark' | 'light' | 'system';
export type Style = 'cockpit' | 'minimal';
const KEY = 'euly-theme';
const STYLE_KEY = 'euly-style';
export const getTheme = (): Theme => (localStorage.getItem(KEY) as Theme) ?? 'dark';
// Cockpit is the default style (Dan asked for more colour); Minimal stays available.
export const getStyle = (): Style => (localStorage.getItem(STYLE_KEY) as Style) ?? 'cockpit';
const media = matchMedia('(prefers-color-scheme: light)');
export function applyTheme(t: Theme = getTheme(), s: Style = getStyle()) {
  localStorage.setItem(KEY, t);
  localStorage.setItem(STYLE_KEY, s);
  const el = document.documentElement;
  el.dataset.theme = t === 'system' ? (media.matches ? 'light' : 'dark') : t;
  el.dataset.style = s;
}
media.addEventListener('change', () => { if (getTheme() === 'system') applyTheme(); });
