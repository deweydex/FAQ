import { useEffect, useRef, useState } from 'preact/hooks';
import { getSiteContent, saveSiteContent } from '../lib/siteContent.js';
import { getSettings } from '../lib/theme.js';
import { MilkdownEditor } from './MilkdownEditor.jsx';

const SECTIONS = [
  { key: 'homeIntro', label: 'Home page intro' },
  { key: 'contact', label: 'Contact page' },
];

export function SiteContent({ onBack }) {
  const [active, setActive] = useState('homeIntro');
  const [body, setBody] = useState('');
  const [sha, setSha] = useState(null);
  const [bodyVersion, setBodyVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  const milkdownApiRef = useRef(null);

  function getCurrentBody() {
    return milkdownApiRef.current?.getMarkdown() ?? body;
  }

  useEffect(() => {
    setLoading(true);
    setError('');
    setSaved(false);
    getSiteContent(active)
      .then(({ body: loadedBody, sha: loadedSha }) => {
        setBody(loadedBody);
        setSha(loadedSha);
        setBodyVersion((v) => v + 1);
      })
      .catch((err) => setError(err.message || 'Could not load this page.'))
      .finally(() => setLoading(false));
  }, [active]);

  async function handleSave() {
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      const newSha = await saveSiteContent(active, getCurrentBody(), sha);
      setSha(newSha);
      setSaved(true);
    } catch (err) {
      setError(err.message || 'Could not save.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div class="top-bar">
        <button class="secondary" onClick={onBack}>
          ← Back
        </button>
        <h1>Site content</h1>
      </div>

      <div class="row">
        {SECTIONS.map((s) => (
          <button
            key={s.key}
            type="button"
            class={active === s.key ? '' : 'secondary'}
            onClick={() => setActive(s.key)}
          >
            {s.label}
          </button>
        ))}
      </div>
      <p class="muted">
        Free markdown, rendered on the next build. {active === 'homeIntro'
          ? 'Shown at the top of the public index page.'
          : "Shown at /contact/ — linked from wherever you'd like on the site."}
      </p>

      {error && <div class="error-banner">{error}</div>}

      {loading ? (
        <p class="muted">Loading…</p>
      ) : (
        <>
          <MilkdownEditor
            key={`${active}:${bodyVersion}`}
            defaultValue={body}
            spellcheck={getSettings().spellcheck}
            onChange={setBody}
            onReady={(api) => {
              milkdownApiRef.current = api;
            }}
          />
          <div class="row">
            <button onClick={handleSave} disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
            {saved && <span class="muted">Saved</span>}
          </div>
        </>
      )}
    </div>
  );
}
