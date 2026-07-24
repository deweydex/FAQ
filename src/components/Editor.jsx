import { useEffect, useRef, useState } from 'preact/hooks';
import { loadPiece, savePiece, deletePiece, duplicatePiece, listPieces } from '../lib/pieces.js';
import { publishPiece, unpublishPiece } from '../lib/publish.js';
import { parseFrontmatter } from '../lib/frontmatter.js';
import { saveLocalDraft, loadLocalDraft, clearLocalDraft } from '../lib/autosave.js';
import { getSettings } from '../lib/theme.js';
import { MilkdownEditor } from './MilkdownEditor.jsx';
import { SyntaxHelp } from './SyntaxHelp.jsx';
import { PieceHistory } from './PieceHistory.jsx';

const LOCAL_AUTOSAVE_DEBOUNCE_MS = 2000;
const AUTO_COMMIT_INTERVAL_MS = 150000; // 2.5 minutes, per the plan's "quiet interval"

function tagsToText(tags) {
  return (tags || []).join(', ');
}

function textToTags(text) {
  return text
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

export function Editor({ path, initialPiece, onBack, onDeleted }) {
  const [piece, setPiece] = useState(initialPiece || null);
  const [loading, setLoading] = useState(!initialPiece);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [duplicating, setDuplicating] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [title, setTitle] = useState(initialPiece?.data.title || '');
  const [status, setStatus] = useState(initialPiece?.data.status || 'draft');
  const [tagsText, setTagsText] = useState(tagsToText(initialPiece?.data.tags));
  const [body, setBody] = useState(initialPiece?.body || '');
  const [addingTag, setAddingTag] = useState(false);
  const [newTag, setNewTag] = useState('');
  const [knownTags, setKnownTags] = useState([]); // every tag already used elsewhere, for autocomplete

  const [conflict, setConflict] = useState(null); // { data, body, sha } of remote copy
  const [localDraft, setLocalDraft] = useState(null); // newer localStorage copy, offered as a restore

  // MilkdownEditor only reads its `defaultValue` once, at creation (see
  // MilkdownEditor.jsx) — remounting is how we hand it a new body wholesale,
  // for the cases where we replace the buffer ourselves rather than the user
  // typing (conflict resolution, local-draft restore). Bumped alongside those.
  const [bodyVersion, setBodyVersion] = useState(0);

  const hydratedRef = useRef(Boolean(initialPiece));
  const localSaveTimerRef = useRef(null);
  const milkdownApiRef = useRef(null);

  // markdownUpdated (MilkdownEditor's onChange) doesn't fire perfectly
  // synchronously with typing, so `body` state can lag the actual document
  // by a beat. Every commit point below pulls the true current value
  // through here instead of trusting `body` directly — otherwise a Save
  // fired right after the last keystroke could commit stale content.
  function getCurrentBody() {
    return milkdownApiRef.current?.getMarkdown() ?? body;
  }

  useEffect(() => {
    if (initialPiece) {
      checkForNewerLocalDraft(initialPiece.path, initialPiece.data);
      return;
    }
    (async () => {
      try {
        const loaded = await loadPiece(path);
        if (!loaded) {
          setError('This piece is gone — it may have been deleted elsewhere.');
          return;
        }
        setPiece(loaded);
        setTitle(loaded.data.title || '');
        setStatus(loaded.data.status || 'draft');
        setTagsText(tagsToText(loaded.data.tags));
        setBody(loaded.body || '');
        checkForNewerLocalDraft(loaded.path, loaded.data);
      } catch (err) {
        setError(err.message || 'Could not load this piece.');
      } finally {
        setLoading(false);
        hydratedRef.current = true;
      }
    })();
  }, [path]);

  // Populates the tag-add input's autocomplete list — non-critical, so a
  // failure here just leaves suggestions empty rather than blocking the
  // editor (same pattern as Session.jsx's answered-count fetch).
  useEffect(() => {
    listPieces()
      .then((pieces) => {
        const tags = new Set();
        for (const p of pieces) for (const t of p.tags || []) tags.add(t);
        setKnownTags([...tags].sort());
      })
      .catch(() => {});
  }, []);

  function checkForNewerLocalDraft(piecePath, remoteData) {
    const draft = loadLocalDraft(piecePath);
    // Date comparison, not string comparison: savedAt carries milliseconds
    // and remoteData.updated doesn't, so lexicographic compare mis-orders
    // timestamps that land in the same second.
    if (draft && new Date(draft.savedAt) > new Date(remoteData.updated || 0)) {
      setLocalDraft(draft);
    }
  }

  function markDirty() {
    setSaved(false);
    setDirty(true);
  }

  const tags = textToTags(tagsText);
  // Escape sets addingTag false, which unmounts the tag <input> — removing a
  // focused element fires a native blur first, which would otherwise still
  // invoke this same (now-stale) addTag closure and commit the just-
  // cancelled text. This ref is stable across renders, so setting it here
  // is visible to that stale closure when the blur fires a moment later.
  const cancelingTagRef = useRef(false);

  function addTag() {
    if (cancelingTagRef.current) {
      cancelingTagRef.current = false;
      setNewTag('');
      setAddingTag(false);
      return;
    }
    const t = newTag.trim();
    if (t && !tags.includes(t)) {
      setTagsText(tagsToText([...tags, t]));
      markDirty();
    }
    setNewTag('');
    setAddingTag(false);
  }

  function cancelAddTag() {
    cancelingTagRef.current = true;
    setNewTag('');
    setAddingTag(false);
  }

  function removeTag(t) {
    setTagsText(tagsToText(tags.filter((x) => x !== t)));
    markDirty();
  }

  // Continuous local autosave: a few seconds after the buffer goes quiet,
  // stash it in localStorage. This is the safety net, independent of commits
  // to GitHub — closing the tab mid-thought shouldn't lose anything.
  useEffect(() => {
    if (!hydratedRef.current || !piece) return;
    if (localSaveTimerRef.current) clearTimeout(localSaveTimerRef.current);
    localSaveTimerRef.current = setTimeout(() => {
      saveLocalDraft(piece.path, { title, status, tags: textToTags(tagsText) }, body);
    }, LOCAL_AUTOSAVE_DEBOUNCE_MS);
    return () => clearTimeout(localSaveTimerRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [title, status, tagsText, body]);

  // Commits on a quiet interval if the buffer is dirty — the second autosave
  // tier from the plan, distinct from the local-only one above. The interval
  // itself is only (re)created when `piece` changes, so it calls through
  // handleSaveRef rather than closing over `handleSave` directly — otherwise
  // it would keep re-invoking whatever title/body values were current when
  // the interval was set up, not the latest ones.
  const handleSaveRef = useRef();
  useEffect(() => {
    if (!piece) return;
    const id = setInterval(() => {
      setDirty((currentlyDirty) => {
        if (currentlyDirty) handleSaveRef.current(null, 'autosave');
        return currentlyDirty;
      });
    }, AUTO_COMMIT_INTERVAL_MS);
    return () => clearInterval(id);
  }, [piece]);

  async function handleSave(e, kind) {
    e?.preventDefault();
    if (!piece || saving) return;
    setSaving(true);
    setError('');
    const nextData = { ...piece.data, title, status, tags: textToTags(tagsText) };
    const message =
      kind === 'autosave' ? `draft: autosave ${title || '(untitled)'}` : undefined;
    try {
      const updated = await savePiece(piece.path, piece.sha, nextData, getCurrentBody(), message);
      setPiece(updated);
      setSaved(true);
      setDirty(false);
      clearLocalDraft(updated.path);
    } catch (err) {
      if (err.name === 'ConflictError' && err.remote) {
        const parsed = parseFrontmatter(err.remote.content);
        setConflict({ data: parsed.data, body: parsed.body, sha: err.remote.sha });
      } else {
        setError(err.message || 'Could not save.');
      }
    } finally {
      setSaving(false);
    }
  }
  handleSaveRef.current = handleSave;

  async function handleKeepMine() {
    if (!piece || !conflict) return;
    setSaving(true);
    setError('');
    const nextData = { ...piece.data, title, status, tags: textToTags(tagsText) };
    try {
      const updated = await savePiece(piece.path, conflict.sha, nextData, getCurrentBody());
      setPiece(updated);
      setConflict(null);
      setSaved(true);
      setDirty(false);
      clearLocalDraft(updated.path);
    } catch (err) {
      setError(err.message || 'Could not save over the remote copy.');
    } finally {
      setSaving(false);
    }
  }

  function handleKeepTheirs() {
    if (!piece || !conflict) return;
    setPiece({ ...piece, sha: conflict.sha, data: conflict.data, body: conflict.body });
    setTitle(conflict.data.title || '');
    setStatus(conflict.data.status || 'draft');
    setTagsText(tagsToText(conflict.data.tags));
    setBody(conflict.body || '');
    setConflict(null);
    setBodyVersion((v) => v + 1);
  }

  function handleRestoreLocalDraft() {
    if (!localDraft) return;
    setTitle(localDraft.data.title || '');
    setStatus(localDraft.data.status || 'draft');
    setTagsText(tagsToText(localDraft.data.tags));
    setBody(localDraft.body || '');
    setLocalDraft(null);
    setBodyVersion((v) => v + 1);
    markDirty();
  }

  function handleDiscardLocalDraft() {
    if (!piece) return;
    clearLocalDraft(piece.path);
    setLocalDraft(null);
  }

  async function handleDuplicate() {
    if (!piece) return;
    setDuplicating(true);
    setError('');
    try {
      const nextData = { ...piece.data, title, status, tags: textToTags(tagsText) };
      const copy = await duplicatePiece(piece.path, nextData, getCurrentBody());
      clearLocalDraft(piece.path);
      setPiece(copy);
      setTitle(copy.data.title || '');
      setStatus(copy.data.status || 'draft');
      setTagsText(tagsToText(copy.data.tags));
      setBody(copy.body || '');
      setSaved(true);
      setDirty(false);
    } catch (err) {
      setError(err.message || 'Could not duplicate this piece.');
    } finally {
      setDuplicating(false);
    }
  }

  async function handlePublish() {
    if (!piece || publishing) return;
    setPublishing(true);
    setError('');
    const current = { ...piece, data: { ...piece.data, title, tags: textToTags(tagsText) }, body: getCurrentBody() };
    try {
      const updated = await publishPiece(current);
      setPiece(updated);
      setStatus(updated.data.status);
      setSaved(true);
      setDirty(false);
      clearLocalDraft(updated.path);
    } catch (err) {
      if (err.name === 'ConflictError' && err.remote) {
        const parsed = parseFrontmatter(err.remote.content);
        setConflict({ data: parsed.data, body: parsed.body, sha: err.remote.sha });
      } else {
        setError(err.message || 'Could not publish.');
      }
    } finally {
      setPublishing(false);
    }
  }

  async function handleUnpublish() {
    if (!piece || publishing) return;
    setPublishing(true);
    setError('');
    const current = { ...piece, data: { ...piece.data, title, tags: textToTags(tagsText) }, body: getCurrentBody() };
    try {
      const updated = await unpublishPiece(current);
      setPiece(updated);
      setStatus(updated.data.status);
      setSaved(true);
      setDirty(false);
      clearLocalDraft(updated.path);
    } catch (err) {
      if (err.name === 'ConflictError' && err.remote) {
        const parsed = parseFrontmatter(err.remote.content);
        setConflict({ data: parsed.data, body: parsed.body, sha: err.remote.sha });
      } else {
        setError(err.message || 'Could not unpublish.');
      }
    } finally {
      setPublishing(false);
    }
  }

  async function handleDelete() {
    if (!piece) return;
    if (!window.confirm(`Delete "${title || '(untitled)'}"? This is recoverable from git history, but not from this app.`)) {
      return;
    }
    setDeleting(true);
    setError('');
    try {
      await deletePiece(piece.path, piece.sha, title);
      clearLocalDraft(piece.path);
      onDeleted();
    } catch (err) {
      if (err.name === 'ConflictError') {
        setError('This piece changed on GitHub since it loaded — reload before deleting.');
      } else {
        setError(err.message || 'Could not delete.');
      }
      setDeleting(false);
    }
  }

  if (loading) return <p class="muted">Loading…</p>;
  if (error && !piece) {
    return (
      <div>
        <div class="error-banner">{error}</div>
        <button class="secondary" onClick={onBack}>
          Back
        </button>
      </div>
    );
  }

  return (
    <div>
      <div class="top-bar">
        <button class="secondary" onClick={onBack}>
          ← Back
        </button>
        <div class="row" style="margin: 0;">
          <SyntaxHelp />
          <span class={`status-pill ${status}`}>{status}</span>
          {saved && <span class="muted">Saved</span>}
        </div>
      </div>

      {error && <div class="error-banner">{error}</div>}

      {localDraft && (
        <div class="conflict-panel">
          <h2>A newer draft is saved on this device</h2>
          <p class="subdued">
            This browser has local changes from {new Date(localDraft.savedAt).toLocaleString()},
            after this piece's last save to GitHub. Restore them, or discard and keep what's on
            GitHub.
          </p>
          <div class="row">
            <button onClick={handleRestoreLocalDraft}>Restore</button>
            <button class="secondary" onClick={handleDiscardLocalDraft}>
              Discard
            </button>
          </div>
        </div>
      )}

      {conflict && (
        <div class="conflict-panel">
          <h2>This piece changed on GitHub</h2>
          <p class="subdued">
            Someone (maybe another device) saved a different version since this loaded. Pick which
            copy to keep — nothing is overwritten until you choose.
          </p>
          <p class="muted">Remote title: {conflict.data.title || '(untitled)'}</p>
          <pre>{conflict.body}</pre>
          <div class="row">
            <button onClick={handleKeepMine} disabled={saving}>
              Keep mine
            </button>
            <button class="secondary" onClick={handleKeepTheirs}>
              Keep theirs
            </button>
          </div>
        </div>
      )}

      <form onSubmit={handleSave}>
        <label for="edit-title" class="visually-hidden">
          Title
        </label>
        <input
          id="edit-title"
          class="title-field"
          type="text"
          placeholder="Title"
          value={title}
          onInput={(e) => {
            setTitle(e.currentTarget.value);
            markDirty();
          }}
        />
        {status === 'published' && piece?.data.published_path && (
          <p class="muted">/{piece.data.published_path}/</p>
        )}

        <hr class="piece-divider" />

        <label id="edit-tags-label" class="visually-hidden">
          Tags
        </label>
        <div class="tag-row" aria-labelledby="edit-tags-label">
          {tags.map((t) => (
            <span class="tag-chip" key={t}>
              {t}
              <button type="button" class="tag-remove" onClick={() => removeTag(t)} aria-label={`Remove tag ${t}`}>
                ×
              </button>
            </span>
          ))}
          {addingTag ? (
            <input
              type="text"
              class="tag-input"
              autoFocus
              placeholder="Tag"
              list="edit-tags-suggestions"
              value={newTag}
              onInput={(e) => setNewTag(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addTag();
                }
                if (e.key === 'Escape') {
                  cancelAddTag();
                }
              }}
              onBlur={addTag}
            />
          ) : (
            <button type="button" class="tag-add-pill" onClick={() => setAddingTag(true)} aria-label="Add tag">
              +
            </button>
          )}
        </div>
        <datalist id="edit-tags-suggestions">
          {knownTags
            .filter((t) => !tags.includes(t))
            .map((t) => (
              <option key={t} value={t} />
            ))}
        </datalist>

        <hr class="piece-divider" />

        <label for="edit-body" class="visually-hidden">
          Body
        </label>
        <MilkdownEditor
          key={`${piece?.path}:${bodyVersion}`}
          defaultValue={body}
          spellcheck={getSettings().spellcheck}
          onChange={(next) => {
            setBody(next);
            markDirty();
          }}
          onReady={(api) => {
            milkdownApiRef.current = api;
          }}
        />

        <div class="row">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button type="button" class="secondary" onClick={handleDuplicate} disabled={duplicating}>
            {duplicating ? 'Duplicating…' : 'Duplicate draft'}
          </button>
          {piece && <PieceHistory path={piece.path} />}
          {status === 'published' ? (
            <button type="button" class="secondary" onClick={handleUnpublish} disabled={publishing}>
              {publishing ? 'Unpublishing…' : 'Unpublish'}
            </button>
          ) : (
            <button type="button" class="secondary" onClick={handlePublish} disabled={publishing}>
              {publishing ? 'Publishing…' : 'Publish'}
            </button>
          )}
          <button type="button" class="danger" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </form>
    </div>
  );
}
