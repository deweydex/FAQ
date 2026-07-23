import { useEffect, useState } from 'preact/hooks';
import { loadPiece, savePiece, deletePiece } from '../lib/pieces.js';
import { parseFrontmatter } from '../lib/frontmatter.js';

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
  const [saved, setSaved] = useState(false);

  const [title, setTitle] = useState(initialPiece?.data.title || '');
  const [status, setStatus] = useState(initialPiece?.data.status || 'draft');
  const [tagsText, setTagsText] = useState(tagsToText(initialPiece?.data.tags));
  const [body, setBody] = useState(initialPiece?.body || '');

  const [conflict, setConflict] = useState(null); // { data, body, sha } of remote copy

  useEffect(() => {
    if (initialPiece) return;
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
      } catch (err) {
        setError(err.message || 'Could not load this piece.');
      } finally {
        setLoading(false);
      }
    })();
  }, [path]);

  function markDirty() {
    setSaved(false);
  }

  async function handleSave(e) {
    e?.preventDefault();
    if (!piece) return;
    setSaving(true);
    setError('');
    const nextData = { ...piece.data, title, status, tags: textToTags(tagsText) };
    try {
      const updated = await savePiece(piece.path, piece.sha, nextData, body);
      setPiece(updated);
      setSaved(true);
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

  async function handleKeepMine() {
    if (!piece || !conflict) return;
    setSaving(true);
    setError('');
    const nextData = { ...piece.data, title, status, tags: textToTags(tagsText) };
    try {
      const updated = await savePiece(piece.path, conflict.sha, nextData, body);
      setPiece(updated);
      setConflict(null);
      setSaved(true);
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
        {saved && <span class="muted">Saved</span>}
      </div>

      {error && <div class="error-banner">{error}</div>}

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
        <label for="edit-title">Title</label>
        <input
          id="edit-title"
          type="text"
          value={title}
          onInput={(e) => {
            setTitle(e.currentTarget.value);
            markDirty();
          }}
        />

        <label for="edit-status">Status</label>
        <select
          id="edit-status"
          value={status}
          onChange={(e) => {
            setStatus(e.currentTarget.value);
            markDirty();
          }}
        >
          <option value="draft">draft</option>
          <option value="published">published</option>
        </select>
        <p class="muted">
          Changing this only updates the frontmatter for now — the public-repo publish pipeline is
          Phase 4.
        </p>

        <label for="edit-tags">Tags (comma-separated)</label>
        <input
          id="edit-tags"
          type="text"
          value={tagsText}
          onInput={(e) => {
            setTagsText(e.currentTarget.value);
            markDirty();
          }}
        />

        <label for="edit-body">Body</label>
        <textarea
          id="edit-body"
          value={body}
          onInput={(e) => {
            setBody(e.currentTarget.value);
            markDirty();
          }}
        />

        <div class="row">
          <button type="submit" disabled={saving}>
            {saving ? 'Saving…' : 'Save'}
          </button>
          <button type="button" class="danger" onClick={handleDelete} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </form>
    </div>
  );
}
