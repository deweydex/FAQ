import { useState } from 'preact/hooks';
import { config } from '../config.js';
import { listCommits } from '../lib/github.js';

const REPO = `${config.GITHUB_OWNER}/${config.CONTENT_REPO}`;

// Git already gives every save a commit — this just surfaces GitHub's
// commits-for-a-path API as a reading view, rather than building any
// versioning of our own (see the plan's "git *is* your version history").
export function PieceHistory({ path }) {
  const [open, setOpen] = useState(false);
  const [commits, setCommits] = useState(null); // null = not loaded yet
  const [error, setError] = useState('');

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    if (commits !== null) return; // already loaded this session
    setError('');
    try {
      setCommits(await listCommits(REPO, path));
    } catch (err) {
      setError(err.message || 'Could not load history.');
      setCommits([]);
    }
  }

  return (
    <>
      <button type="button" class="secondary" onClick={toggle}>
        History
      </button>
      {open && (
        <div class="conflict-panel help-panel">
          <h2>History</h2>
          <p class="subdued">Every save is a commit — this reads that history straight from GitHub.</p>
          {error && <div class="error-banner">{error}</div>}
          {commits === null && !error && <p class="muted">Loading…</p>}
          {commits && commits.length === 0 && !error && <p class="muted">No commits yet.</p>}
          {commits && commits.length > 0 && (
            <ul class="history-list">
              {commits.map((c) => (
                <li key={c.sha}>
                  <a href={c.url} target="_blank" rel="noreferrer">
                    {c.message.split('\n')[0]}
                  </a>
                  <p class="muted">{c.date ? new Date(c.date).toLocaleString() : ''}</p>
                </li>
              ))}
            </ul>
          )}
          <div class="row">
            <button type="button" class="secondary" onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
        </div>
      )}
    </>
  );
}
