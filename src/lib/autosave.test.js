import { describe, it, expect, beforeEach } from 'vitest';
import { saveLocalDraft, loadLocalDraft, clearLocalDraft } from './autosave.js';

// No jsdom/happy-dom in this project (see DECISIONS.md) — a minimal
// in-memory stub is enough to exercise the localStorage calls autosave.js
// actually makes, same spirit as mocking fetch in github.test.js.
beforeEach(() => {
  const store = new Map();
  global.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, v),
    removeItem: (k) => store.delete(k),
  };
});

describe('saveLocalDraft / loadLocalDraft', () => {
  it('round-trips data, body, and a savedAt timestamp', () => {
    saveLocalDraft('content/x.md', { title: 'x', tags: [] }, 'body text');
    const draft = loadLocalDraft('content/x.md');
    expect(draft.data).toEqual({ title: 'x', tags: [] });
    expect(draft.body).toBe('body text');
    expect(typeof draft.savedAt).toBe('string');
  });

  it('returns null when nothing is saved for that path', () => {
    expect(loadLocalDraft('content/missing.md')).toBeNull();
  });

  it('keeps separate paths in separate slots', () => {
    saveLocalDraft('content/a.md', { title: 'a' }, 'a body');
    saveLocalDraft('content/b.md', { title: 'b' }, 'b body');
    expect(loadLocalDraft('content/a.md').body).toBe('a body');
    expect(loadLocalDraft('content/b.md').body).toBe('b body');
  });
});

describe('clearLocalDraft', () => {
  it('removes the draft for that path only', () => {
    saveLocalDraft('content/a.md', { title: 'a' }, 'a body');
    saveLocalDraft('content/b.md', { title: 'b' }, 'b body');
    clearLocalDraft('content/a.md');
    expect(loadLocalDraft('content/a.md')).toBeNull();
    expect(loadLocalDraft('content/b.md')).not.toBeNull();
  });
});
