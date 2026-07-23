import { useEffect, useState } from 'preact/hooks';
import { listPieces, createPiece } from '../lib/pieces.js';
import { getTokenExpiry, clearToken } from '../lib/storage.js';

export function Home({ onOpenPiece, onPieceCreated, onForgetToken, onStartSession }) {
  const [pieces, setPieces] = useState(null); // null = loading
  const [error, setError] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);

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
  }, []);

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

  const expiry = getTokenExpiry();

  return (
    <div>
      <div class="top-bar">
        <h1>Pieces</h1>
        <button class="secondary" onClick={onForgetToken} title="Forget token">
          Forget token
        </button>
      </div>

      {expiry && <p class="muted">Token expires {new Date(expiry).toLocaleDateString()}</p>}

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
        <ul class="piece-list">
          {pieces.map((p) => (
            <li key={p.path}>
              <button class="piece-row" onClick={() => onOpenPiece(p.path)}>
                <span class="piece-title">{p.title}</span>
                <span class={`status-pill ${p.status}`}>{p.status}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
