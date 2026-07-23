# Decisions

Choices made where writing-app-plan.md was silent, smallest-reasonable-choice
first. Architectural calls the plan already made (two-repo split, token
model, frontmatter schema, session semantics, GFM+KaTeX, the library table)
are not relitigated here — this file is only for the gaps.

## Phase 1

**Confirmed against the real faq-chart.xlsx** (not a Phase 1 concern to parse,
but worth locking in now so Phase 3 doesn't have to re-derive it): the sheets
are exactly `How to Use This` and `FAQ Chart`. `FAQ Chart`'s header row,
verbatim: `#`, `Category`, `Question / Topic`, `Keywords / Tags`, `References
to Other Questions`, `Explanation of Connections`, `References to Outside
Works / Authors`. 128 data rows, 14 distinct categories. All of this matches
the plan's description; no surprises to flag.

**Plain JS, not TypeScript.** The plan's library table doesn't call for
TypeScript, and adding it means a compiler step and type-authoring overhead
for a single-developer app. Revisit if the API layer's shape starts getting
hard to hold in your head.

**Vite `base: './'`** (relative), not a hardcoded `/app/`. GitHub Pages
project sites serve at `/<repo-name>/`, and the repo name is still a
placeholder in `src/config.js`. A relative base means the build doesn't
need to change when the real repo name is confirmed.

**`dist/` layout:** Vite's `outDir` is set to `dist/app`, so the built SPA
lands there; a `postbuild` step (`scripts/assemble-dist.mjs`) copies
`site/index.html` (a static placeholder for the future public FAQ site) to
`dist/index.html`. One `dist/` directory, uploaded whole to Pages, serves
both faces described in the plan.

**No router library yet.** Phase 1 has exactly two real screens (home,
editor) plus the token gate, so `App.jsx` switches between them with
`useState` rather than pulling in a router. Reconsider once Publish needs
shareable URLs or the public site needs real routing (Phase 4).

**Hand-rolled frontmatter parser** (`src/lib/frontmatter.js`) instead of
`gray-matter` + `js-yaml`. The schema is five known keys plus room for
future ones (e.g. a `published_path` added in Phase 4) — not general YAML.
Rolling a small reader/writer for that fixed shape avoids a YAML dependency
and its edge cases (anchors, block scalars, etc.) that this app will never
hit. Tested directly in `frontmatter.test.js`.

**Test tooling: added `vitest` as a devDependency.** Not in the plan's
library table (which covers runtime libraries), but Phase 1's exit test
needs a live token and Josh's phone — neither available here — so unit
tests against a mocked `fetch` are the only verification possible before
that manual pass. Dev-only; doesn't touch the shipped bundle. Recorded here
per the "no dependency without a library-table or DECISIONS.md entry" rule.

**Pre-commit token guard via a checked-in hook, not husky.** `githooks/
pre-commit` greps the staged diff for GitHub's known token prefixes
(`ghp_`, `github_pat_`, `gho_`, `ghu_`, `ghs_`, `ghr_`) and aborts the
commit on a match. Activate once per clone: `git config core.hooksPath
githooks`. Avoids adding a dependency for something this small.

**Slug handling.** `slugify()` falls back to `untitled-<timestamp>` for an
empty title (the plan doesn't say what an untitled piece's filename should
be). `uniqueSlug()` reuses the plan's own "-2" duplicate-draft convention
to resolve the rarer case of two *new* pieces reducing to the same slug —
same mechanism, one more caller.

**Token validation calls `GET /repos/{owner}/{repo}`,** not the content-
listing endpoint. A 404 from `contents/{path}` is ambiguous — it fires both
when the repo doesn't exist and when the path inside an existing repo
simply hasn't been created yet (a normal state for a fresh content repo
with no `content/` folder). Repo metadata gives an unambiguous check for
the token-entry screen; `listDir` elsewhere is left returning `[]` on 404,
since an empty/missing directory there is expected, not an error.

**Editor's Status field has no side effect yet.** It's present so the
draft/published value round-trips through frontmatter correctly, but
flipping it in Phase 1 does not copy anything to the public repo — that
pipeline is Phase 4, and Josh's Phase 1 scope list doesn't include Publish.
Said plainly in the UI, not just here.

**Home screen does one `listDir` + one `getFile` per piece** to populate
titles/status for the list. Fine at single-user scale; if the corpus grows
large enough that this feels slow, the fix is a generated index file rather
than an API call per piece. Not solving that now.

**CI pins Node 20**, even though local development here used Node 22. Both
work; 20 is the safer, more conservative LTS choice for a workflow that
runs unattended.

**`npm audit` flags esbuild/vite dev-server advisories** (moderate through
critical) in the vitest→vite→esbuild chain. These affect the local dev
server's handling of cross-origin requests, not the production build
output, and the fix (`npm audit fix --force`) is a major Vite version bump
that hasn't been tested against this project. Left as-is; noted here rather
than silently accepted. Worth another look before Phase 2 if it still nags.

**This repo (`deweydex/FAQ`) is repo 1 from the plan** — the public,
Pages-serving repo — even though its name predates the two-repo split and
doesn't match `writing-app`. A prior Phase 1 attempt (delivered separately,
outside this repo's history) built exactly this scope against the same
plan; rather than re-derive it, its commits were replayed onto this
branch (`git cherry-pick`, preserving original authorship) so the checked-in
history still reads as an incremental build log. Verified before continuing:
`npm test` (25/25 passing), `npm run build` (emits `dist/index.html` +
`dist/app/`), and a headless-browser check of the token-entry and home
screens at 390px width — both render legibly, and a network failure
(no live token in this environment) surfaces as a visible "Failed to fetch"
banner rather than a blank screen, consistent with the plan's error-visibility
requirement for the spreadsheet parser and worth holding to everywhere else,
too. `writing-app-plan.md` is now checked into the repo root alongside
`DECISIONS.md`, since both are referenced from `README.md` and should
version with the code they govern.

**Not yet verified — needs Josh, per the plan's exit test:** the actual
create/edit/delete round trip against a real `writing-content` repo with a
real token, on a phone. `src/config.js` still holds placeholder owner/repo
names for exactly this reason.

**Confirmed passed by Josh on his phone** (2026-07-23): create/edit/delete
round-trip against the real `writing-content` repo. Phase 1 exit test met.

## Phase 2

**Milkdown evaluation: passed, via `@milkdown/crepe`, not a hand-assembled
`@milkdown/core` + individual plugins.** The plan's library table names
"Milkdown" generically; investigating the actual current package layout
(Milkdown 7.21.x) turned up two things worth recording:

- The standalone `@milkdown/plugin-math` package the plan's phrasing evokes
  stopped being published after `7.5.9` — many versions behind the `7.21.x`
  core, almost certainly incompatible. Math support still exists, but moved
  into `@milkdown/crepe`, Milkdown's current "batteries included" editor
  preset, as a `Latex` feature flag backed by `katex` + `remark-math`. Crepe
  is also the actively-documented entry point on milkdown.dev now, not raw
  `@milkdown/core`, so building on it is the currently-supported path, not a
  workaround.
- `@milkdown/crepe` (and `@milkdown/components`, which it wraps) depends on
  **Vue** — a real, non-peer dependency — because several of its node-view
  widgets (code block chrome, link tooltip, etc.) are internally rendered
  with Vue regardless of the host app's framework. This is Milkdown's actual
  current architecture, not a mistake on our part, and it doesn't require
  writing any Vue code ourselves — Crepe's own API (`new Crepe({...}).create()`)
  is plain JS, wired into Preact via `useRef`/`useEffect` in
  `MilkdownEditor.jsx`, no `@milkdown/react` binding needed.

Net cost: the editor chunk is **~473KB gzipped** (Vue + ProseMirror + KaTeX +
CodeMirror's core, on top of Milkdown itself). That's real weight for a
single phone screen, so `App.jsx` now dynamic-`import()`s the editor
(`LazyEditor.jsx`) — the token-entry and Home screens, what every visit
actually starts on, stay at their original ~12KB gzip and never fetch it.
Opening a piece is the only path that pays the cost, once, cached after.

**What I could verify here, and what still needs Josh's phone.** Headless
Chromium at a 390px viewport confirms: the build succeeds, inline math
(`$E=mc^2$`) renders correctly via KaTeX, code blocks get real CodeMirror
syntax highlighting with a language picker, and heading/bold live-rendering
works Obsidian-style. What it could *not* confirm: the exact touch/keyboard
gesture for exiting a code block or confirming a display-math node didn't
behave the way a naive scripted "type markdown text" sequence expected —
consistent with the plan's own warning that math/code editing interactions
in ProseMirror-style editors are "the fiddliest thing on iOS" and need
testing on the actual device, not assumed from a desktop headless browser.
This is exactly the on-device check the plan asks for before Phase 2 is
considered closed — flagged plainly in the handoff, not glossed over.

**Crepe features enabled:** CodeMirror, Latex, ListItem, LinkTooltip,
Cursor, Placeholder, BlockEdit, Table (GFM tables, since the plan commits to
GFM). **Disabled:** ImageBlock (the plan explicitly defers images to their
own phase — "they become their own phase rather than a tweak" — so no
half-built upload UI should be sitting there unused), Toolbar and TopBar
(redundant chrome for a single-column mobile screen; slash-command
insertion via BlockEdit covers the same ground), AI (unrelated to this
project, opt-in only anyway).

**Crepe's default theme pads the editable area `60px 120px`** — sized for
a wide desktop demo. At phone width that leaves so little room the text
reads as visually centered. Overridden in `app.css` to `0.75rem 0.25rem`.
Full typography (serif default, size, line width) is Phase 5's job; this is
only the fix for content being nearly unreadable at 390px in the meantime.

**Frontmatter stays invisible to Milkdown entirely** — the editor only ever
sees/returns the markdown body (`getMarkdown()`/`markdownUpdated`); title,
status, and tags remain the plain form fields from Phase 1. Milkdown never
parses or serializes YAML, so there's no risk of it mangling the
frontmatter block the plan's schema depends on.

**Duplicate draft** reuses the same `uniqueSlug`/"-2" convention `createPiece`
already used for a rarer collision case (see Phase 1 notes) — one mechanism,
two callers. Status is forced to `draft` and `created`/`updated` are
refreshed to now, per the plan's description; title, tags, and body copy
verbatim (the plan doesn't say to rename the title on duplicate, and
silently renaming it would be a surprise, not a service).

**Local autosave: localStorage, not IndexedDB**, keyed by piece path
(`wa_draft_<path>`) — consistent with the plan's "localStorage/IndexedDB"
either-or, and consistent with how the token is already stored (`storage.js`).
Continuous local save is debounced 2s after the buffer goes quiet; the
GitHub-commit tier fires on explicit Save and on a 2.5-minute quiet interval
if the buffer is dirty (the plan's example range was "2–3 minutes"). On
load, if a local draft's `savedAt` is newer than the piece's `updated` from
the repo, a banner offers Restore/Discard rather than silently picking one —
same "surface both, don't overwrite" instinct as the SHA-conflict UI from
Phase 1.

**MilkdownEditor only reads `defaultValue` once, at creation** — Crepe's own
API has no supported "replace the whole document" call short of destroying
and recreating the editor. `Editor.jsx` handles this by keying the component
on `` `${path}:${bodyVersion}` ``, bumping `bodyVersion` on the two cases
where the buffer is replaced programmatically rather than typed (conflict
resolution's "Keep theirs", and restoring a local draft) — the remount is
the intended lever for that, not a workaround.

**Publish is still just a status flip, no public-repo write** — that
pipeline is Phase 4's scope per the plan's build order; Phase 2 only adds
Duplicate draft and the editor itself to the plan's screen-3 action list.

## Phase 3

**The prompt deck moved from `.xlsx` to `.csv` — Josh's explicit call, not a
gap-filling default.** The plan names `.xlsx` + SheetJS specifically; this
overrides it deliberately, after I flagged mid-build that the `xlsx` npm
package carries prototype-pollution/ReDoS advisories with no fix on the
registry (SheetJS's own fix requires installing from their CDN, which this
project avoids on principle). CSV also drops a real dependency entirely,
parses with ~60 lines of hand-rolled code instead of a library, and — the
argument that actually tipped it — is legible in a git diff, where the
`.xlsx` binary blob wasn't. Consequences worth being plain about, since
they land on Josh, not the app:

- Saving as CSV from Excel/Sheets/Numbers is an explicit export step now,
  not "just save," each time the deck changes.
- CSV has no multi-sheet concept, so **"How to Use This" no longer travels
  in the same file** — the "skip that sheet by name" requirement from the
  original task brief is now moot, since there's only one sheet's worth of
  data to begin with. That content needs a new home (its own file, or
  folded into a README) — not something the app itself touches.
- `config.js`'s `PROMPT_DECK_PATH` now points at `faq-chart.csv`.

**Hand-rolled CSV parser** (`src/lib/promptDeck.js`), not a library — same
call as the frontmatter parser in Phase 1: a small, fixed, well-understood
shape (RFC 4180 quoting: comma-separated, double-quote quoted fields, `""`
escapes a literal quote, quoted fields may contain commas/newlines) doesn't
need a general-purpose dependency. Validated against both hand-built edge
cases (embedded quotes, multi-value cells, embedded newlines) and the real
128-row file (converted to CSV once, locally, purely to check the parser —
never committed here, since it's Josh's private content).

**`getFileBase64` (added to `github.js` for the `.xlsx` attempt) was removed**
once CSV made it dead code — CSV is plain UTF-8 text, so the existing
`getFile` (which already decodes base64 to text) is all `fetchPromptDeck`
needs. No reason to carry an unused binary-fetch path.

**Column-name validation stayed** even though the format changed: `parsePromptDeck`
still checks all seven expected headers are present before mapping rows,
throwing a `PromptDeckError` (not returning an empty deck) if any are
missing — the task's "visible error state, never a blank prompt deck"
requirement doesn't depend on which file format got us there.

**Answered/unanswered is derived, not tracked separately.** `session.js`'s
`computeAnsweredNumbers` reads the `prompt` field already present on
existing pieces (via `listPieces()`) rather than maintaining a second,
local record of which prompts have been written about. Two sources of
truth for the same fact would drift; git already has the one that matters.

**The modal's four end-of-timer actions map to distinct, small handlers**
(`handleModalSaveDraft`/`Publish`/`Continue`/`NewPrompt`) rather than one
parameterized function, since they genuinely diverge: Continue doesn't
save at all (just extends the clock on the same piece); Save draft and
Publish save and return to the picking screen for the user to deal
manually; New prompt saves *and* immediately deals and starts writing the
next one, skipping the picking screen — the plan's wording ("deals fresh
within the same session") reads as continuing the flow, not pausing it.
`beginWriting()` is the shared piece between New Prompt and the initial
Write This, since both do the same create-piece-and-start-the-clock work.

**Grace-period timeout reads through refs (`bodyRef`, `handleModalSaveDraftRef`),
not closure.** Same class of bug as Phase 2's periodic auto-commit interval:
the `setTimeout` scheduled when the modal appears would otherwise capture
whatever `body` was at that instant, and silently ignore anything typed
during the grace period itself. Fixed the same way — indirect through a
ref that's reassigned every render, so the eventual firing reads the
latest values, not the ones from when the timer was scheduled.

**Session pieces get the local-autosave tier (continuous `localStorage`
save while writing) but not the periodic auto-commit-to-GitHub tier** that
`Editor.jsx` has. A session already has its own hard checkpoint — the
timer expiring — which is exactly when a commit happens; adding a second,
independent 2.5-minute commit timer on top would just be two clocks
doing overlapping work. The local safety net (closing the tab mid-sentence
loses nothing) is still worth keeping regardless.

**Verified via headless Chromium** (mocked GitHub API responses): dealing a
prompt, showing see-also chips and connection text, category filtering,
starting to write (creates the piece, starts the clock), typing, and
saving all work without errors, at 390px width. **Not exercised
automatically**: a real 20-plus-minute countdown reaching zero, the
end-of-timer modal's four branches, and the grace-period autosave actually
firing — scripting a real-time wait that long wasn't worth it against the
logic already covered by `session.js`'s unit tests and the ref-based
stale-closure fix above. This is exactly the plan's own Phase 3 exit test
("a full 20-minute session ends with a draft saved even when you ignore
the modal") and needs Josh's phone, same as Phases 1–2.
