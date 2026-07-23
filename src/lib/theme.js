// Settings persistence + application — the plan's Phase 5 "texture" half of
// Settings (the reference/diagnostic half is Settings.jsx itself, built
// earlier). Applied via CSS custom properties on <html>, so the same
// values can be read and applied by the public site too (see
// site/theme.js) — both are same-origin, so localStorage is shared between
// /app/ and the public pages even though they're built completely
// differently (one bundled by Vite, one static). Deliberately duplicated
// logic, not imported — see DECISIONS.md.
const KEY = 'wa_settings';

export const DEFAULTS = {
  theme: 'system', // 'system' | 'light' | 'dark'
  font: 'serif', // 'serif' | 'sans' | 'mono'
  fontSize: 'medium', // 'small' | 'medium' | 'large'
  lineWidth: 'medium', // 'narrow' | 'medium' | 'wide'
  linkColor: '#2f5d50',
  spellcheck: true,
};

export const FONT_STACKS = {
  serif: "'Source Serif 4', Georgia, 'Times New Roman', serif",
  sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, monospace",
};

export const FONT_SIZES = { small: '15px', medium: '17px', large: '19px' };
export const LINE_WIDTHS = { narrow: '34rem', medium: '40rem', wide: '48rem' };

export function getSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(partial) {
  const next = { ...getSettings(), ...partial };
  localStorage.setItem(KEY, JSON.stringify(next));
  return next;
}

function resolvedTheme(theme) {
  if (theme !== 'system') return theme;
  const prefersDark = typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  return prefersDark ? 'dark' : 'light';
}

/** Applies settings as CSS custom properties + a data-theme attribute on
 * <html>. Safe to call before the app has rendered anything (see the
 * inline bootstrap script in index.html, which avoids a flash of the
 * wrong theme by doing this synchronously before first paint). */
export function applySettings(settings) {
  const root = document.documentElement;
  root.setAttribute('data-theme', resolvedTheme(settings.theme));
  root.style.setProperty('--font-family', FONT_STACKS[settings.font] || FONT_STACKS.serif);
  root.style.setProperty('--base-font-size', FONT_SIZES[settings.fontSize] || FONT_SIZES.medium);
  root.style.setProperty('--line-width', LINE_WIDTHS[settings.lineWidth] || LINE_WIDTHS.medium);
  root.style.setProperty('--link-color', settings.linkColor || DEFAULTS.linkColor);
}
