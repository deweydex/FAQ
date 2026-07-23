import { config } from '../config.js';
import { getTokenExpiry } from '../lib/storage.js';

// Computed live from where the app is actually running, not reconstructed
// from config.js — accurate even behind a custom domain, which guessing a
// github.io URL from GITHUB_OWNER/PUBLIC_REPO would get wrong.
function currentAppUrl() {
  return window.location.href.split('#')[0].split('?')[0];
}

export function publicSiteUrl(appUrl) {
  try {
    return new URL('../', appUrl).toString();
  } catch {
    return null;
  }
}

export function Settings({ onBack, onForgetToken }) {
  const appUrl = currentAppUrl();
  const siteUrl = publicSiteUrl(appUrl);
  const expiry = getTokenExpiry();
  const contentRepo = `${config.GITHUB_OWNER}/${config.CONTENT_REPO}`;
  const publicRepo = `${config.GITHUB_OWNER}/${config.PUBLIC_REPO}`;

  return (
    <div>
      <div class="top-bar">
        <button class="secondary" onClick={onBack}>
          ← Back
        </button>
        <h1>Settings</h1>
      </div>

      <label>This app</label>
      <p>
        <a href={appUrl}>{appUrl}</a>
      </p>

      <label>Public site</label>
      <p>
        {siteUrl ? <a href={siteUrl}>{siteUrl}</a> : <span class="muted">Could not be determined.</span>}
      </p>
      <p class="muted">
        Computed from this page's own URL (one directory up from <code>/app/</code>), so it's
        correct even behind a custom domain — not guessed from repo names.
      </p>

      <label>Content repo</label>
      <p>
        <a href={`https://github.com/${contentRepo}`}>{contentRepo}</a>{' '}
        <span class="muted">— pieces and the prompt deck live here (private)</span>
      </p>

      <label>Public repo</label>
      <p>
        <a href={`https://github.com/${publicRepo}`}>{publicRepo}</a>{' '}
        <span class="muted">— this app's code, plus published posts/</span>
      </p>

      <label>Prompt deck path</label>
      <p class="muted">{config.CONTENT_DIR}/ for pieces, {config.PROMPT_DECK_PATH} for sessions</p>

      <label>Token</label>
      {expiry ? (
        <p class="muted">Expires {new Date(expiry).toLocaleString()}</p>
      ) : (
        <p class="muted">No expiry captured yet — it's read from the first API response after connecting.</p>
      )}
      <p class="muted">
        Fine-grained PAT scopes aren't retrievable from the contents API this app uses — check
        exactly what a token can reach at{' '}
        <a href="https://github.com/settings/personal-access-tokens">github.com/settings/personal-access-tokens</a>.
      </p>
      <div class="row">
        <button class="danger" onClick={onForgetToken}>
          Forget token
        </button>
      </div>
    </div>
  );
}
