import { useState } from 'preact/hooks';

// Kept as data rather than markup so the cheat sheet stays a single glance-
// able list; the editor already renders these live, so this is a reference
// for syntax you'd type before it's transformed, not a markdown preview.
const ENTRIES = [
  { label: 'Heading', syntax: '# H1\n## H2\n### H3' },
  { label: 'Bold / italic', syntax: '**bold**   *italic*' },
  { label: 'Inline code', syntax: '`code`' },
  { label: 'Code block', syntax: '```js\ncode here\n```' },
  { label: 'Math, inline', syntax: '$e = mc^2$' },
  { label: 'Math, display', syntax: '$$\\int_0^1 x\\,dx$$' },
  { label: 'Task list', syntax: '- [ ] todo\n- [x] done' },
  { label: 'Table', syntax: '| A | B |\n| - | - |\n| 1 | 2 |' },
  { label: 'Link', syntax: '[text](https://example.com)' },
];

export function SyntaxHelp() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        class="help-icon"
        aria-label="Writing syntax help"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
      >
        i
      </button>
      {open && (
        <div class="conflict-panel help-panel">
          <h2>Writing syntax</h2>
          <p class="subdued">Type these as you write — code and math render inline as you go.</p>
          <dl class="help-list">
            {ENTRIES.map((entry) => (
              <div class="help-entry" key={entry.label}>
                <dt>{entry.label}</dt>
                <dd>
                  <pre>{entry.syntax}</pre>
                </dd>
              </div>
            ))}
          </dl>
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
