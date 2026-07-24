import { useEffect, useMemo, useState } from 'preact/hooks';
import Fuse from 'fuse.js';
import { listPieces, createPiece } from '../lib/pieces.js';
import { fetchPromptDeck } from '../lib/promptDeck.js';
import { attachPromptText, filterByStatus } from '../lib/search.js';

const STATUS_FILTERS = ['all', 'draft', 'published'];

export function Home({ onOpenPiece, onPieceCreated, onOpenSettings, onStartSession }) {
  const [pieces, setPieces] = useState(null); // null = loading
  const [deck, setDeck] = useState(null); // optional — enriches search with prompt text
  const [error, setError] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');

  async function refresh() {
    setError('');
    setPieces(null);
    try {
      const list = await listPieces();
      setPieces(list);
    } catch (err) {
      setError(err.message || 'Could not load pieces.');
      setPieces([]);
    }
  }

  useEffect(() => {
    refresh();
    fetchPromptDeck()
      .then(setDeck)
      .catch(() => {
        // Non-critical: search still works over title/tags without prompt text.
      });
  }, []);

  const searchable = useMemo(() => attachPromptText(pieces || [], deck), [pieces, deck]);
  const fuse = useMemo(
    () => new Fuse(searchable, { keys: ['title', 'tags', 'promptText'], threshold: 0.35 }),
    [searchable]
  );
  const queried = query.trim() ? fuse.search(query.trim()).map((r) => r.item) : searchable;
  const filtered = filterByStatus(queried, statusFilter);

  async function handleCreate(e) {
    e.preventDefault();
    setCreating(true);
    setError('');
    try {
      const piece = await createPiece(newTitle.trim());
      setNewTitle('');
      onPieceCreated(piece);
    } catch (err) {
      setError(err.message || 'Could not create the piece.');
      setCreating(false);
    }
  }

  return (
    <div>
      <div class="top-bar">
        <h1>Pieces</h1>
        <button class="secondary" onClick={onOpenSettings} title="Settings">
          Settings
        </button>
      </div>

      {error && <div class="error-banner">{error}</div>}

      <form onSubmit={handleCreate}>
        <label for="new-title">New piece</label>
        <div class="row">
          <input
            id="new-title"
            type="text"
            value={newTitle}
            onInput={(e) => setNewTitle(e.currentTarget.value)}
            placeholder="Working title"
            style="flex: 1;"
          />
          <button type="submit" disabled={creating}>
            {creating ? 'Creating…' : 'Create'}
          </button>
        </div>
      </form>

      <div class="row">
        <button class="secondary" onClick={onStartSession}>
          Start a session
        </button>
      </div>

      {pieces === null && <p class="muted">Loading…</p>}

      {pieces && pieces.length === 0 && !error && (
        <p class="muted">No pieces yet — start one above.</p>
      )}

      {pieces && pieces.length > 0 && (
        <>
          <label for="piece-search" class="visually-hidden">
            Search pieces
          </label>
          <input
            id="piece-search"
            type="text"
            placeholder="Search title, tags, prompt…"
            value={query}
            onInput={(e) => setQuery(e.currentTarget.value)}
          />

          <div class="row">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f}
                type="button"
                class={statusFilter === f ? '' : 'secondary'}
                onClick={() => setStatusFilter(f)}
              >
                {f === 'all' ? 'All' : f[0].toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>

          {filtered.length === 0 ? (
            <p class="muted">No pieces match.</p>
          ) : (
            <ul class="piece-list">
              {filtered.map((p) => (
                <li key={p.path}>
                  <button class="piece-row" onClick={() => onOpenPiece(p.path)}>
                    <span class="piece-title">{p.title}</span>
                    <span class={`status-pill ${p.status}`}>{p.status}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}
