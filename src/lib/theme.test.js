import { describe, it, expect, beforeEach } from 'vitest';
import { getSettings, saveSettings, applySettings, DEFAULTS, FONT_STACKS } from './theme.js';

// Same "no jsdom dependency" call as autosave.test.js — minimal stubs for
// exactly what theme.js touches (localStorage, document.documentElement,
// window.matchMedia), not a full DOM environment.
beforeEach(() => {
  const store = new Map();
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };

  const cssVars = {};
  global.document = {
    documentElement: {
      attributes: {},
      setAttribute(name, value) {
        this.attributes[name] = value;
      },
      style: {
        setProperty: (name, value) => {
          cssVars[name] = value;
        },
        _vars: cssVars,
      },
    },
  };
  global.window = {
    matchMedia: (query) => ({ matches: false, media: query }),
  };
});

describe('getSettings / saveSettings', () => {
  it('returns defaults when nothing is stored', () => {
    expect(getSettings()).toEqual(DEFAULTS);
  });

  it('merges a partial save over the current settings', () => {
    saveSettings({ theme: 'dark' });
    saveSettings({ font: 'mono' });
    const settings = getSettings();
    expect(settings.theme).toBe('dark');
    expect(settings.font).toBe('mono');
    expect(settings.fontSize).toBe(DEFAULTS.fontSize); // untouched fields survive
  });

  it('falls back to defaults on corrupted storage rather than throwing', () => {
    localStorage.setItem('wa_settings', '{not json');
    expect(getSettings()).toEqual(DEFAULTS);
  });
});

describe('applySettings', () => {
  it('resolves theme "system" against prefers-color-scheme', () => {
    global.window.matchMedia = () => ({ matches: true });
    applySettings({ ...DEFAULTS, theme: 'system' });
    expect(document.documentElement.attributes['data-theme']).toBe('dark');
  });

  it('uses an explicit theme choice as-is, without consulting matchMedia', () => {
    global.window.matchMedia = () => ({ matches: true }); // would say "dark" if consulted
    applySettings({ ...DEFAULTS, theme: 'light' });
    expect(document.documentElement.attributes['data-theme']).toBe('light');
  });

  it('sets the font-family variable from the font stack table', () => {
    applySettings({ ...DEFAULTS, font: 'sans' });
    expect(document.documentElement.style._vars['--font-family']).toBe(FONT_STACKS.sans);
  });

  it('sets the link-color variable from the raw value', () => {
    applySettings({ ...DEFAULTS, linkColor: '#ff0000' });
    expect(document.documentElement.style._vars['--link-color']).toBe('#ff0000');
  });
});
