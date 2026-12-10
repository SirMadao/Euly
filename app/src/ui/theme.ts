export type Theme = 'dark' | 'light' | 'system';
const KEY = 'euly-theme';
export const getTheme = (): Theme => (localStorage.getItem(KEY) as Theme) ?? 'dark';
export function applyTheme(t: Theme = getTheme()) {
  localStorage.setItem(KEY, t);
  const resolved = t === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : t;
  document.documentElement.dataset.theme = resolved;
}
