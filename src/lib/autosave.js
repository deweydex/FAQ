// Local-only safety net for the editor: continuous autosave to localStorage,
// independent of the commit-to-GitHub tier in pieces.js. Keyed by piece path
// so each piece has its own slot. See DECISIONS.md for why localStorage
// (not IndexedDB) and why keyed by path (not a single "current draft" slot).
const PREFIX = 'wa_draft_';

export function saveLocalDraft(path, data, body) {
  const record = { data, body, savedAt: new Date().toISOString() };
  localStorage.setItem(PREFIX + path, JSON.stringify(record));
}

export function loadLocalDraft(path) {
  const raw = localStorage.getItem(PREFIX + path);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function clearLocalDraft(path) {
  localStorage.removeItem(PREFIX + path);
}
