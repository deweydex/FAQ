import { useState } from 'preact/hooks';
import { config } from '../config.js';
import { getTokenExpiry } from '../lib/storage.js';
import { getSettings, saveSettings, applySettings } from '../lib/theme.js';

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

export function Settings({ onBack, onForgetToken, onOpenSiteContent }) {
  const appUrl = currentAppUrl();
  const siteUrl = publicSiteUrl(appUrl);
  const expiry = getTokenExpiry();
  const contentRepo = `${config.GITHUB_OWNER}/${config.CONTENT_REPO}`;
  const publicRepo = `${config.GITHUB_OWNER}/${config.PUBLIC_REPO}`;

  const [settings, setSettings] = useState(getSettings());

  function update(partial) {
    const next = saveSettings(partial);
    setSettings(next);
    applySettings(next);
  }

  return (
    <div>
      <div class="top-bar">
        <button class="secondary" onClick={onBack}>
          ← Back
        </button>
        <h1>Settings</h1>
      </div>

      <label for="settings-theme">Theme</label>
      <select
        id="settings-theme"
        value={settings.theme}
        onChange={(e) => update({ theme: e.currentTarget.value })}
      >
        <option value="system">Follow system</option>
        <option value="light">Light</option>
        <option value="dark">Dark</option>
      </select>

      <label for="settings-font">Font</label>
      <select
        id="settings-font"
        value={settings.font}
        onChange={(e) => update({ font: e.currentTarget.value })}
      >
        <option value="serif">Serif (Source Serif 4)</option>
        <option value="sans">Sans (Inter)</option>
        <option value="mono">Mono</option>
      </select>

      <label for="settings-font-size">Text size</label>
      <select
        id="settings-font-size"
        value={settings.fontSize}
        onChange={(e) => update({ fontSize: e.currentTarget.value })}
      >
        <option value="small">Small</option>
        <option value="medium">Medium</option>
        <option value="large">Large</option>
      </select>

      <label for="settings-line-width">Line width</label>
      <select
        id="settings-line-width"
        value={settings.lineWidth}
        onChange={(e) => update({ lineWidth: e.currentTarget.value })}
      >
        <option value="narrow">Narrow</option>
        <option value="medium">Medium</option>
        <option value="wide">Wide</option>
      </select>

      <label for="settings-link-color">Link color</label>
      <input
        id="settings-link-color"
        type="color"
        value={settings.linkColor}
        onInput={(e) => update({ linkColor: e.currentTarget.value })}
      />

      <label for="settings-spellcheck">
        <input
          id="settings-spellcheck"
          type="checkbox"
          checked={settings.spellcheck}
          onChange={(e) => update({ spellcheck: e.currentTarget.checked })}
          style="width: auto; display: inline-block; margin-right: 0.5rem;"
        />
        Spellcheck while writing
      </label>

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

      <label>Site content</label>
      <p class="muted">The public site's home-page intro and contact page — free markdown, edited here.</p>
      <div class="row">
        <button type="button" class="secondary" onClick={onOpenSiteContent}>
          Edit site content
        </button>
      </div>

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
