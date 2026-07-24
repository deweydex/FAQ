// Public-site counterpart to src/lib/theme.js. This is a plain, unbundled
// script (the public site ships no framework/build step — see
// writing-app-plan.md), so the settings logic is duplicated here rather than
// imported. It reads the same "wa_settings" localStorage key the app writes
// to; both are served from the same origin (this site at /, the app at
// /app/), so localStorage is shared even though the two are built
// completely differently. See DECISIONS.md.
//
// Loaded synchronously from <head>, before first paint, so there's no flash
// of the wrong theme/font while the rest of the page loads.
(function () {
  var KEY = 'wa_settings';
  var DEFAULTS = {
    theme: 'system',
    font: 'serif',
    fontSize: 'medium',
    lineWidth: 'medium',
    linkColor: '#2f5d50',
  };
  var FONT_STACKS = {
    serif: "'Source Serif 4', Georgia, 'Times New Roman', serif",
    sans: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif",
    mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
  };
  var FONT_SIZES = { small: '15px', medium: '17px', large: '19px' };
  var LINE_WIDTHS = { narrow: '34rem', medium: '40rem', wide: '48rem' };

  function getSettings() {
    try {
      var raw = localStorage.getItem(KEY);
      return raw ? Object.assign({}, DEFAULTS, JSON.parse(raw)) : Object.assign({}, DEFAULTS);
    } catch (e) {
      return Object.assign({}, DEFAULTS);
    }
  }

  function resolvedTheme(theme) {
    if (theme !== 'system') return theme;
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    return prefersDark ? 'dark' : 'light';
  }

  var settings = getSettings();
  var root = document.documentElement;
  root.setAttribute('data-theme', resolvedTheme(settings.theme));
  root.style.setProperty('--font-family', FONT_STACKS[settings.font] || FONT_STACKS.serif);
  root.style.setProperty('--base-font-size', FONT_SIZES[settings.fontSize] || FONT_SIZES.medium);
  root.style.setProperty('--line-width', LINE_WIDTHS[settings.lineWidth] || LINE_WIDTHS.medium);
  root.style.setProperty('--link-color', settings.linkColor || DEFAULTS.linkColor);
})();
