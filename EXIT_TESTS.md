# Exit tests

One section per phase from `writing-app-plan.md`. Each lists what's
automated — unit tests (`npm test`) and the E2E suite (`npm run test:e2e`,
`tests/e2e/`), both required checks in CI (`.github/workflows/deploy.yml`)
— versus what only Josh, on his phone, against the real repos, can confirm.

**"Are we done with this phase" is this file, not a conversation.** If a
phase's automated row is green in CI and its manual row is checked, the
phase is done. If either isn't, it isn't — regardless of how confident the
last commit message sounded.

Automated coverage catches wiring regressions (a button not calling the
function it should, a build that silently breaks, a real bug like a save
firing before the editor's content had synced — see Phase 2's E2E test).
It cannot and never will replace the manual row: no CI secret should ever
hold a write-capable token for a personal single-user app, and no headless
browser has a real iOS Safari virtual keyboard. Those two limits are
permanent, not gaps to close later.

## Phase 1 — skeleton and plumbing

**Automated:**
- Unit: `src/lib/frontmatter.test.js`, `slug.test.js`, `github.test.js`
  (list/read/create/update/delete, including the SHA-conflict path)
- E2E: `tests/e2e/home-and-editor.spec.js` — create → edit → save → reopen
  (confirms the body actually persisted) → duplicate → delete; a
  visible-error-not-a-blank-screen check when the content repo is
  unreachable

**Manual (Josh, on phone, real `writing-content` repo, real token):**
- [x] Create, edit, and delete a piece. **Passed — 2026-07-23.**

## Phase 2 — the editor

**Automated:**
- Unit: `src/lib/pieces.test.js` (duplicate, prompt-recording), `autosave.test.js`
- E2E: `home-and-editor.spec.js` exercises the real Milkdown editor (not a
  textarea) for typing/saving/reopening

**Manual (Josh, on phone):**
- [x] Write a real piece with a code block and a display equation, without
  wanting to open Obsidian instead. **Passed — 2026-07-23.**

## Phase 3 — sessions

**Automated:**
- Unit: `src/lib/promptDeck.test.js` (CSV parsing, malformed-file error
  path), `session.test.js` (prompt selection, answered count, commit
  message format)
- E2E: `tests/e2e/session.spec.js` — deal a prompt, write, save, confirm
  the prompt number lands in the piece's frontmatter; a visible-error
  check for a malformed CSV

**Not automated, on purpose:** a real multi-minute countdown reaching
zero and the grace-period autosave actually firing — see DECISIONS.md.
The timer logic itself is covered indirectly (`session.js` tests plus the
ref-based stale-closure fix), but nothing here scripts a real-time wait
that long.

**Manual (Josh, on phone):**
- [x] A full session — including letting the timer run out and ignoring
  the modal — ends with a draft saved. **Passed — 2026-07-23.**

## Phase 4 — publishing pipeline

**Automated:**
- Unit: `src/lib/publish.test.js` (publish, re-publish reuses
  `published_path`, unpublish, unpublish when already gone),
  `scripts/renderMarkdown.test.js` (tables, strikethrough, math, task-list
  checkboxes, code highlighting incl. unknown-language fallback, see-also
  link resolution, HTML-escaping)
- E2E: `tests/e2e/publish.spec.js` — publish writes `posts/<slug>.md` to
  the public repo with the looked-up category/see-also, then unpublish
  removes it; both checked against the mocked public repo's actual state,
  not just the UI

**Not automated, on purpose:** the actual GitHub Pages deploy and CDN
propagation timing — "live within two minutes" is a claim about
infrastructure this repo doesn't control from a test.

**Manual (Josh, on phone):**
- [ ] Publish a piece; confirm it's readable and filterable at the public
  URL within two minutes. Unpublish; confirm it's removed.

## Phase 5 — settings and texture

**Automated:**
- Unit: `src/lib/theme.test.js` (settings defaults/merge/corrupt-storage
  fallback, `applySettings` resolving `system` vs. an explicit theme, CSS
  variables set from the font/size/link-color tables), `src/lib/search.test.js`
  (`attachPromptText`, `filterByStatus`), `src/lib/github.test.js`'s
  `listCommits` cases (mapping, 404-to-empty-list)
- E2E: `tests/e2e/phase5.spec.js` — Settings' theme/font selection updates
  `<html>`'s `data-theme` and `--font-family`, and survives a reload;
  toggling spellcheck off is reflected as `spellcheck="false"` the next
  time the editor opens; Home's search narrows the list and the
  draft/published filter isolates each; the "(i)" syntax-help panel opens
  and closes; the History panel opens (and shows its empty state against
  the mock, which has no commits endpoint)

**Not automated, on purpose:** whether dark mode and the serif font
actually read well on a real phone screen — that's a subjective, on-device
judgment call the plan's own exit test asks for, not something a headless
browser check can stand in for.

**Manual (Josh, on phone):**
- [ ] Dark mode + serif reads well enough to proofread on.

## Adding a phase

When Phase 5 (or beyond) lands: add a section here in the same shape
before calling it done — what's automated, what stays manual and why, and
an unchecked box for the manual pass. Check it only after it's actually
been run, not when the code merges.
