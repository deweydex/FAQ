import { useState } from 'preact/hooks';
import { config } from '../config.js';
import { setToken, clearToken } from '../lib/storage.js';
import { getRepoInfo } from '../lib/github.js';

const CONTENT_REPO_FULL = `${config.GITHUB_OWNER}/${config.CONTENT_REPO}`;

export function TokenEntry({ onTokenSaved }) {
  const [value, setValue] = useState('');
  const [status, setStatus] = useState('idle'); // idle | checking | error
  const [errorMsg, setErrorMsg] = useState('');

  const isPlaceholderConfig = config.GITHUB_OWNER === 'YOUR_GITHUB_USERNAME';

  async function handleSave(e) {
    e.preventDefault();
    const trimmed = value.trim();
    if (!trimmed) return;

    setToken(trimmed);
    setStatus('checking');
    setErrorMsg('');

    try {
      await getRepoInfo(CONTENT_REPO_FULL);
      setStatus('idle');
      onTokenSaved();
    } catch (err) {
      clearToken();
      setStatus('error');
      setErrorMsg(err.message || 'Something went wrong reaching GitHub.');
    }
  }

  return (
    <div>
      <h1>Connect your token</h1>
      <p class="subdued">
        Paste a fine-grained personal access token with contents read/write on{' '}
        <strong>{CONTENT_REPO_FULL}</strong>. It's stored only in this browser's localStorage —
        never sent anywhere but api.github.com.
      </p>

      {isPlaceholderConfig && (
        <div class="error-banner">
          src/config.js still has placeholder values. Fill in GITHUB_OWNER (and repo names, if
          different) before connecting a token.
        </div>
      )}

      <form onSubmit={handleSave}>
        <label for="token-input">Fine-grained personal access token</label>
        <input
          id="token-input"
          type="password"
          autocomplete="off"
          autocapitalize="off"
          spellcheck={false}
          value={value}
          onInput={(e) => setValue(e.currentTarget.value)}
          placeholder="github_pat_..."
        />

        {status === 'error' && <div class="error-banner">{errorMsg}</div>}

        <div class="row">
          <button type="submit" disabled={status === 'checking' || !value.trim()}>
            {status === 'checking' ? 'Checking…' : 'Save & connect'}
          </button>
        </div>
      </form>
    </div>
  );
}
