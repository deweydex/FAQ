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

**Confirmed passed by Josh on his phone**: a full session, including the
timer running out and the modal being ignored, ended with a draft saved.
Phase 3 exit test met.

## Phase 4

**Category/see-also get snapshotted into the public copy's frontmatter at
publish time, not derived at public-build time.** The public repo's own
GitHub Actions build has (and should have) no access to the private
`writing-content` repo or its `faq-chart.csv` — granting it either would
undercut the whole two-repo privacy split the plan is built around. But
`posts.json` needs `category` and resolved `seeAlso` links (per "The
public site" section), and those live in the deck, not on the piece.
Resolution: `publish.js`'s `lookupPromptMeta` fetches the deck *from the
browser*, where both are available, and writes `category`/`seeAlso`
straight into the public `posts/<slug>.md`'s own frontmatter. This is a new
frontmatter shape distinct from the private schema (`title, date, slug,
tags, prompt, category, seeAlso` vs. the private piece's
`title, status, prompt, tags, created, updated`) — the plan gives an exact
schema for the private piece but not for the public copy, so this is a
gap-filled shape, not a relitigated one. A deck-fetch failure at publish
time doesn't block publishing the words themselves; category/seeAlso are
enrichment, and are simply omitted if the lookup fails.

**Slug permanence**, per the plan: `published_path` is set on the private
piece at first publish and never recomputed on re-publish, even if the
title changes later — `publishPiece` reuses `piece.data.published_path`
when present, falling back to deriving one from the current filename only
the first time. `unpublishPiece` leaves `published_path` in place after
deleting the public copy, so a later re-publish lands at the same URL
rather than minting a new one.

**Known gap, not engineered around: publish/unpublish aren't atomic across
the two repos.** Each is two API calls — write/delete the public copy,
then flip the private piece's status — and if the first succeeds but the
second throws (most likely a stale-sha `ConflictError` on the private
write), the public repo and the private frontmatter briefly disagree about
whether the piece is published. For a single user acting sequentially,
this is a rare race, and it's self-healing (resolving the conflict and
retrying Publish just re-writes the same already-published public copy).
A real two-phase-commit protocol is more machinery than a personal writing
app needs; noted here so it's a documented tradeoff, not a silent gap.

**Public rendering pipeline** (`scripts/renderMarkdown.mjs`,
`scripts/render-posts.mjs`, run as part of `npm run build` — no separate
CI step needed): markdown-it (GFM tables and strikethrough are core,
no plugin needed) + `markdown-it-texmath` for the plan's `$...$`/`$$...$$`
KaTeX delimiters + `markdown-it-task-lists` for real checkbox rendering
(plain markdown-it renders `- [ ] x` as literal bracket text, which would
have broken round-trip fidelity with Milkdown's Crepe editor, where
checklists are a first-class feature) + Shiki for code highlighting.
KaTeX's CSS/fonts are copied into `dist/assets/katex/` at build time —
self-hosted, not CDN-fetched, same principle as the editor (Phase 2).

**Shiki's highlighter creation is async; `codeToHtml` is synchronous once
languages are loaded.** That's what let it plug directly into markdown-it's
synchronous `fence` renderer override with no two-pass/token-walking
workaround — the highlighter is created once per build, with a fixed set of
common languages loaded up front, and unrecognized languages fall back to
plain (unhighlighted) text rather than failing the whole build.

**Public site is plain HTML/CSS/one inline `<script>`, no framework, no
build step of its own** — `site/index.html` fetches `/posts.json` and
does realtime substring filtering (title/tags/category) and category
grouping entirely client-side. This is deliberately the only JavaScript
the public site ships; math and code highlighting are pre-rendered at
build time specifically so it doesn't need more than this.

**Editor's Status field became a Publish/Unpublish action, not a dropdown**
— Phases 1–2 had a `<select>` that just flipped `status` locally with a
note that the real pipeline was Phase 4's job. Now that publishing has a
real side effect (a cross-repo write, category/see-also lookup, slug
permanence), a raw form field that silently no-ops half its state would be
actively misleading; a button matches the plan's own framing of Publish as
one of the Editor's actions (alongside Save/Duplicate/Delete), not a field.

**Verified**: `publish.js` unit tests (first publish, re-publish reusing
`published_path`, unpublish, unpublish when the public copy is already
gone) and `scripts/renderMarkdown.mjs` tests (tables, strikethrough, inline
and display math, task-list checkboxes, known/unknown-language code
highlighting, see-also link resolution, HTML-escaping of user content in
page titles). A full build with sample posts was run locally end-to-end
(not committed — sample content, not real) and checked headlessly at
390px width: the public index's realtime filter, a rendered post page with
math/code/checkboxes/see-also all correct, and the Editor's real
Publish → Unpublish round trip against a mocked two-repo GitHub API.
**Not verified here**: the actual "publish from the phone, live within two
minutes" timing and the real public URL rendering correctly through an
actual GitHub Pages deploy — that's the plan's Phase 4 exit test, and (as
with every phase) needs Josh's phone and a real deploy, not a mocked one.

**Before the exit test can run:** the token pasted into the app needs
**Contents: Read and write on both repos** — Phases 1–3 only ever wrote to
`writing-content`; this is the first phase where the app writes to `FAQ`
(the public repo) too. If the current token was scoped to `writing-content`
only, Publish will fail with a permissions error and a fresh token
(scoped to both) is needed.

## Cross-cutting: automated E2E suite + EXIT_TESTS.md

Requested directly (not a plan gap): a committed, CI-run end-to-end suite,
and a single file answering "is this phase actually done" without a
conversational back-and-forth each time. See `EXIT_TESTS.md` for the
per-phase breakdown; this section covers how the suite itself is built.

**Playwright (`@playwright/test`), not the ad hoc scripts used to verify
each phase in this conversation.** Those were real but throwaway — written
into a scratchpad, run once, never checked in. Formalizing them into
`tests/e2e/` makes the same checks repeatable and CI-enforced instead of
something only run when a session happens to think to.

**A stateful in-memory GitHub API mock** (`tests/e2e/githubMock.js`), not
one-shot mocked response sequences. The ad hoc scripts hard-coded exact
call orders — fragile, and unable to express "create it, then later prove
it's actually listed/readable/deletable" in one flow. The mock behaves
like a real (single-process) fake repo — GET a directory or a file, PUT
with real SHA-conflict semantics, DELETE — keyed by the same
`owner/repo`/path shapes `github.js` actually requests, so realistic
multi-step flows (create → list shows it → edit → publish → check the
*other* repo's state → unpublish) are expressible and, critically, tests
can assert on the mock's own stored state directly (not just infer success
from the UI) since the test and the route handler share one Node process.

**No real token or repo, ever, in this suite** — every test seeds
`localStorage`'s token directly and lets the mock stand in for
`api.github.com`. This is deliberate, not a shortcut: a CI secret holding a
write-capable PAT for a personal single-user app is the wrong tradeoff
(see the token-handling rules in the original task brief), so "real
end-to-end against real GitHub" was never the goal — "real enough to catch
wiring regressions without needing a live credential" is.

**A hand-rolled static file server** (`scripts/serve-dist.mjs`), not the
`serve` package — same call as the CSV/frontmatter parsers: serving static
files with the right content-type is a small, fixed thing that doesn't
need a dependency. Playwright's `webServer` config runs
`npm run build && node scripts/serve-dist.mjs`, so the suite always tests
the actual production build (matching how GitHub Pages serves it — the
`/` + `/app/` split, not Vite's dev server), not a dev-mode approximation.

**Found a real bug, not just test flakiness.** The first draft of the
reopen-and-confirm-persistence check in `home-and-editor.spec.js` failed
intermittently in a way that traced to something real: Milkdown's
`markdownUpdated` listener (the callback wired to `MilkdownEditor`'s
`onChange`) doesn't fire perfectly synchronously with typing — there's a
beat of internal scheduling delay. A Save fired immediately after the last
keystroke could commit whatever `body` state happened to be at that
instant, which might still be stale (in the test's case, empty). Fixed at
the source, not by loosening the test: `MilkdownEditor` now exposes
`getMarkdown()` via an `onReady` callback once Crepe finishes creating,
and every commit point in `Editor.jsx` and `Session.jsx`
(`getCurrentBody()`) pulls the true current value through that instead of
trusting the last `onChange` value. This closes a real, if narrow, way to
lose the last few words typed before a fast Save — worth having whether or
not a human would usually type slower than a test script.

**CI wiring**: `npx playwright install --with-deps chromium` then
`npm run test:e2e`, replacing the old standalone `npm run build` step —
`test:e2e`'s own `webServer` config already runs the full build before
serving it, so a separate build step would just repeat the work. A failing
E2E test fails the job the same way a failing unit test or a broken build
already did, blocking the deploy that depends on it.

**Vitest and Playwright both look for `*.spec.js`/`*.test.js` by default,
and their `test()` globals collide if both try to collect the same file.**
`vite.config.js` now excludes `tests/e2e/**` from vitest's collection;
`playwright.config.js`'s `testDir` points only at `tests/e2e/`. Two
runners, two non-overlapping directories, no shared file ever loaded by both.

## Cross-cutting: a Settings screen, ahead of Phase 5 — scoped deliberately

Requested directly: "a place in settings that tells us whatever info we
might need like where the URL ends up." The plan's Settings screen
(screens section 5) is Phase 5 scope, and bundles two different kinds of
thing: reference/diagnostic info (token expiry, forget token) and texture
(dark mode, font, size, line width, link color, spellcheck). Only the
first kind is what was asked for here, so `Settings.jsx` is exactly that —
app/public-site URLs, repo links, prompt-deck path, token expiry, forget
token. **Theming is still Phase 5's job, not started.** Calling this
"Settings" rather than something Phase-5-avoidant like "Info" matches the
plan's own naming and gives the eventual theming panel a screen to grow
into, rather than requiring a second one later.

**App/public-site URLs are computed from the page's own `window.location`,
not reconstructed from `config.js`'s `GITHUB_OWNER`/`PUBLIC_REPO`.** The
app is a client-rendered SPA with no internal routing (view state, not URL
state — see `App.jsx`'s `view` object), so `window.location.href` at any
point *is* the app's true root URL, whatever it actually is right now —
correct even behind a custom domain, where guessing a `github.io` pattern
from repo names would be wrong. The public site's URL is derived from that
via `new URL('../', appUrl)` — one directory up from `/app/`, matching the
plan's `/` + `/app/` split exactly, and equally accurate regardless of
domain. `publicSiteUrl()` is exported and unit-tested directly
(`Settings.test.js`) against this exact logic, including the
un-parseable-input case (returns `null` rather than throwing).

**Fine-grained PAT scopes aren't shown — said plainly, not glossed over.**
The plan's Settings description says "view scopes"; there's no GitHub
contents-API endpoint this app already talks to that exposes a fine-grained
token's actual granted permissions (unlike the expiration, which arrives
as a response header on every call — see Phase 1 DECISIONS.md). Rather
than fake it or silently drop the feature, the screen says so and links to
GitHub's own token settings page where the real answer lives.

**"Forget token" moved from Home's top bar into Settings**, matching where
the plan actually puts token management. Home's top bar now opens Settings
instead of forgetting the token directly — one fewer destructive action
sitting one tap away on the screen you land on every visit.

## Phase 5

**`src/lib/theme.js` is the single source of truth for settings** —
`localStorage` key `wa_settings`, defaults `{theme: 'system', font: 'serif',
fontSize: 'medium', lineWidth: 'medium', linkColor: '#2f5d50', spellcheck:
true}` — applied as CSS custom properties (`--font-family`,
`--base-font-size`, `--line-width`, `--link-color`) plus a `data-theme`
attribute on `<html>`, per the plan's exact settings list. `Settings.jsx`
(already built ahead of Phase 5 for the reference/diagnostic half — see the
cross-cutting section above) now grows the texture half: `<select>`s for
theme/font/size/width, a color input for link color, a checkbox for
spellcheck, each calling `saveSettings()` + `applySettings()` immediately so
the effect is visible without a page reload.

**Two new runtime dependencies: `@fontsource/source-serif-4` and
`@fontsource/inter`.** The plan's library table names "Source Serif 4 or
Literata" and "system stack or Inter" as the font choices, and both ship
self-hostable per-weight CSS files referencing local `.woff2`/`.woff`
assets — no CDN fetch, same principle already applied to KaTeX's fonts in
Phase 2/4. Only the weights actually used (400, 400-italic, 700) are
imported on the app side (Vite's CSS pipeline resolves and bundles just
those); the public site copies only the same three weights' referenced font
files at build time (see below) rather than each package's full `files/`
directory (which also carries cyrillic/greek/vietnamese subsets and every
other weight — ~7.5MB combined, most of it dead weight for this site).

**Crepe's editor theme is overridden via its own CSS custom properties**
(`--crepe-color-background`, `--crepe-color-on-background`, etc., all
scoped to `.milkdown`), remapped in `app.css` under a
`.milkdown-editor .milkdown { ... }` selector — higher specificity than
Crepe's own `.milkdown { ... }` rule, so it wins regardless of stylesheet
load order without needing `!important`. This is how the editor follows
dark mode and font choice instead of keeping its own fixed light palette.

**Public site theming duplicates `src/lib/theme.js`'s logic into
`site/theme.js`, rather than sharing code.** The public site ships no
bundler (Phase 4's deliberate choice — see the cross-cutting notes above),
so there's nothing to import the app's module into; `site/theme.js` is a
plain, synchronous script with the same `wa_settings` key, defaults, and
`FONT_STACKS`/`FONT_SIZES`/`LINE_WIDTHS` tables, copy-pasted rather than
imported. This works because the app (`/app/`) and the public site (`/`)
are the same origin, so `localStorage` is shared even though the two are
built completely differently — a setting changed in the app is already in
effect the next time a published piece is read. `site/post.css` uses the
exact same CSS variable names as `app.css` (`--ink`, `--paper`, `--surface`,
`--line`, `--muted`, `--accent`, `--font-family`, `--font-mono`,
`--base-font-size`, `--line-width`, `--link-color`) for the same reason —
one shared vocabulary, two independent stylesheets.

**Flash-of-wrong-theme prevention: an inline `<head>` script in `index.html`
(the app shell), and `site/theme.js` loaded synchronously (not `defer`, not
`type="module"`) before the stylesheet in both `site/index.html` and every
generated post page (`renderPostPage()` in `scripts/renderMarkdown.mjs`).**
Each of these is a separate HTML document that must self-bootstrap before
its own first paint — there's no single shared "app load" moment to hook
for a static multi-page site — so the small duplication across three
places (app shell, site index, post template) is accepted as the normal
cost of that shape, not a maintenance gap. `index.html`'s inline version
only sets `data-theme` (font/size/width/link-color are applied a moment
later by `main.jsx`'s `applySettings(getSettings())`, since the app is a
single bundled entry point); `site/theme.js` sets everything at once,
since for the static site it *is* the entire bootstrap.

**Font/size/width/link-color copy is the app's own CSS custom properties on
`<html>`, computed once at `main.jsx` startup** — `applySettings(getSettings())`
runs before `render()`, so the first paint already reflects stored settings
rather than a default flash-then-correct.

**Fuse.js wired into Home's search**, per the plan's library table — fuzzy
match over `title`, `tags`, and (new) `promptText`, the prompt deck's
question text for pieces that started from a session prompt. Pulling in the
deck for this is an extra `fetchPromptDeck()` call on Home mount, made
non-critical (same pattern as `Session.jsx`'s answered-count fetch): if it
fails, search still works over title/tags alone rather than blocking the
screen. `src/lib/search.js` holds the two pure pieces (`attachPromptText`,
`filterByStatus`) so they're unit-testable without Fuse.js or a rendered
DOM; the draft/published filter is a three-way button toggle (all/draft/
published), not a checkbox, to make the current selection visible at a
glance.

**Per-piece history reads GitHub's own commits-for-a-path endpoint**
(`GET /repos/{repo}/commits?path=...`), added as `listCommits()` in
`github.js` — no versioning system of our own, exactly as the plan's "git
*is* your version history" section promises. Rendered as a small panel
(`PieceHistory.jsx`) opened from a "History" button in the Editor, listing
each commit's message/date linked out to GitHub's own commit view. A 404
(e.g. a brand-new piece with no history yet, or the mocked API in tests)
resolves to an empty list rather than an error — an unwritten history is a
normal state, not a failure.

**See-also chips in sessions need no Phase 5 work** — `Session.jsx`
already renders them (Phase 3, from the prompt deck's `References to Other
Questions` column). Noted here only so this file has a record that the
plan's Phase 5 bullet was checked, not silently skipped.

**A syntax/help "(i)" icon** (`SyntaxHelp.jsx`) — requested directly,
matching the plan's own screens-2/3 spirit of not making math/code syntax
something you have to already know. A small round button next to the
status pill in the Editor's and Session's top bar opens a static cheat
sheet (headings, bold/italic, inline/block code, inline/display math, task
lists, tables, links) — reference only, not a live preview, since the
editor already renders these live as you type.

**Minimal, borderless editor layout — a mid-build request, not a plan
gap.** Requested directly: no boxed textarea/input affordances, text
reading as though written directly on the page background. `app.css`'s
`.milkdown-editor` lost its border/background/padding (it already inherits
`var(--paper)` via the Crepe variable overrides above, so removing the box
just lets that show through); the Editor's title field became a borderless,
larger `input.title-field` with a placeholder instead of a label-above-box
pattern; tags became a row of pill-shaped chips with a dashed "+" pill to
add one, instead of a comma-separated text box (`Editor.jsx`'s `addTag`/
`removeTag`, backed by the same `tagsText` string state and
`textToTags`/`tagsToText` round-trip already there — the chip UI is a
different view over the same data, not a new storage shape). A hairline
`<hr class="piece-divider">` replaces the boxed-section boundary. Visible
`<label>`s that would reintroduce the "form" look are kept as
`.visually-hidden` for screen readers rather than dropped outright.

**Known limitation, not fixed here: Shiki-highlighted code blocks don't
follow dark mode.** `scripts/renderMarkdown.mjs` renders fenced code with a
single fixed theme (`github-light`) baked in as inline styles per token —
that's how Shiki's synchronous, build-time `codeToHtml` call works (see
Phase 4 DECISIONS.md). Dark-mode CSS variables can't override inline
`style="color:#24292e"` attributes. Fixing this properly means Shiki's
dual-theme mode (`themes: {light, dark}` plus CSS-variable output and a
theme-switching rule) — real added complexity for a case that doesn't
block the Phase 5 exit test, which is about prose readability
("proofread on"), not code blocks specifically. Left as a documented gap
for a future pass, not silently accepted.

**Verified**: `src/lib/theme.test.js` (settings defaults/merge/corrupt-
storage fallback, `applySettings` resolving `system` vs. an explicit
choice, CSS variables set correctly), `src/lib/search.test.js`
(`attachPromptText`/`filterByStatus`), `github.test.js`'s new
`listCommits` cases (mapping, 404-to-empty-list). E2E
(`tests/e2e/phase5.spec.js`): theme/font selection updates `<html>`'s
`data-theme` and `--font-family` and survives a reload; toggling spellcheck
off in Settings is reflected as `spellcheck="false"` the next time the
editor opens; Home's search narrows the list and the draft/published
filter isolates each; the "(i)" syntax panel opens and closes; the History
panel opens and shows its (mock-appropriate) empty state. A full build was
also run and served locally to confirm the public site's font files and
`theme.js`/`post.css` actually resolve (200s, not 404s) — see the dist
smoke check run alongside this phase's commits.

**Not verified here, needs Josh's phone, per the plan's exact Phase 5 exit
test:** "dark mode + serif on the phone reads well enough to proofread
on." Nothing here substitutes for that. The Phase 4 manual exit test
(publish/unpublish live within two minutes) is also still outstanding —
see `EXIT_TESTS.md`.

**Bug found and fixed in a post-build sweep: Escape while adding a tag
committed it anyway, instead of cancelling.** `Editor.jsx`'s tag input is
conditionally rendered (`addingTag ? <input> : <button>`), and its `onBlur`
commits whatever was typed — needed so tapping away from the field still
saves a tag, the normal mobile pattern. Escape set `addingTag` to `false`
to dismiss the field, which unmounts the `<input>`; removing a focused
element fires a native `blur` first, which still ran the same commit
handler — with a closure captured *before* Escape's state update, so it
saw the pre-cancel text and added it anyway. Confirmed with a failing
Playwright test before touching the fix (`tests/e2e/phase5.spec.js`'s "Tag
chip editor" case), then fixed with a ref flag (`cancelingTagRef`) set
synchronously in the Escape handler — refs keep the same identity across
renders, so the stale blur-time closure still sees the flag and skips the
commit. Found via a deliberate sweep of the Phase 5 diff, not reported by
Josh.

## Bug: the public site was completely broken on the real deployed URL

Josh checked the live site (`deweydex.github.io/FAQ/`) and got "Couldn't
load pieces (posts.json request failed: 404)." — the page underneath was
also unstyled, meaning `post.css` had 404'd too.

**Root cause**: `deweydex.github.io/FAQ/` is a GitHub Pages *project*
site, served under a `/FAQ/` subpath, not the domain root. Every
public-site reference — `site/index.html`'s `<script src="/theme.js">`,
`<link href="/post.css">`, `fetch('/posts.json')`, its per-post
`a.href = '/' + slug + '/'`, and `renderMarkdown.mjs`'s `renderPostPage()`
template (`/theme.js`, `/assets/katex/katex.min.css`, `/post.css`,
`href="/"`, see-also links) — used a domain-root-absolute path. Those
resolve to `deweydex.github.io/post.css`, not
`deweydex.github.io/FAQ/post.css`. This predates Phase 5: Phase 4 already
shipped `/post.css`/`/posts.json`/`href="/"` this way; Phase 5 just
extended the same (broken) pattern to `/theme.js`. It went undetected
through every phase's E2E suite and every earlier "verified: 200, not 404"
build check in this file, because `scripts/serve-dist.mjs` (used by both
local dev checks and the Playwright `webServer`) serves `dist/` at
`localhost`'s own root — so root-absolute paths resolve correctly there
and only break once actually deployed under a repo-name subpath. Confirmed
via the GitHub Actions API that the deploy itself had succeeded (so this
wasn't a broken build or a stale deploy) before concluding it was a path
bug, not a pipeline bug.

**Fix**: every public-site reference is now relative instead of
domain-root-absolute — `./post.css`/`./theme.js`/`./posts.json`/bare
`slug + '/'` from `site/index.html` (site root, depth 0), and
`../post.css`/`../theme.js`/`../assets/katex/katex.min.css`/`../`/`../slug/`
from `renderPostPage()`'s template (every post page lives exactly one
directory deep, `/<slug>/index.html`, a fixed depth — no need for a
general-purpose relative-depth calculator). This is the same principle
the app side already used (Vite's `base: './'`, chosen in Phase 1
specifically so the build wouldn't need to know its own deployed subpath)
extended to the hand-written public site, which had never gotten the same
treatment. `site/post.css`'s own font `@import`s were already relative
and unaffected — CSS `@import` resolves against the *stylesheet's* own
URL, which never changes regardless of which page links to it, so that
part was fine without changes.

**Verified properly this time**: added a regression test
(`scripts/renderMarkdown.test.js`) asserting the generated post-page HTML
and `site/index.html`'s raw source contain no `href="/`/`src="/`/`fetch('/`
pattern — cheap, catches this whole bug class without needing a
subpath-aware test server. Then, since that class of bug is specifically
invisible to root-served local checks, verified by actually reproducing
GitHub Pages' subpath behavior: built `dist/`, copied it into a directory
literally named `FAQ/`, served *that* with a plain static server, and
curled every reference (`/FAQ/`, `/FAQ/post.css`, `/FAQ/theme.js`,
`/FAQ/posts.json`, `/FAQ/<slug>/`, and the post page's own `../post.css`/
`../assets/katex/katex.min.css` resolving correctly from one level deep)
— all 200s. Not the same as an actual GitHub Pages deploy, but a much
closer approximation than root-serving, and it's what actually caught this
the second time.

## The prompt deck moved again: CSV to JSONL — Josh's call, for in-app editing

The deck went `.xlsx` → `.csv` in Phase 3 (see above). It's now
`faq-chart.jsonl` — one JSON object per line, one line per prompt — because
Josh wants prompts addable and editable from inside the app itself (the
Session screen's "none of these, let's make a new prompt" escape valve,
plus editing an existing prompt), and asked directly whether CSV or a more
"dictionary-like" format would serve that better.

**Why JSONL over CSV, and over a single JSON array:**

- **Appending is a single line, not a whole-file rewrite with re-escaping.**
  A CSV append means re-serializing a row through the same
  comma/quote-escaping logic every other row used; a JSON-array append
  means re-parsing and re-stringifying the entire array. A JSONL append is
  `oldText + '\n' + JSON.stringify(newPrompt)`.
- **Editing one prompt touches exactly one line** — a git diff shows the
  one prompt that changed, not a reflowed CSV row or a reindented chunk of
  a pretty-printed array. Still exactly as git-diffable as the CSV was
  (the property Phase 3 picked CSV for over `.xlsx` in the first place),
  arguably more legible since each line stands alone.
- **Dictionary-like, addressed by field name, not column position** — the
  literal thing asked for. `tags`/`seeAlso` are native arrays, not a
  sub-delimited string inside one CSV cell (no delimiter-within-delimiter
  ambiguity to parse around, which the CSV reader already had nontrivial
  logic for).
- No new dependency either way — `JSON.parse`/`JSON.stringify` per line
  replaces the ~60-line hand-rolled CSV reader from Phase 3, which is now
  dead and removed.

**Shape**, one line, e.g.:
`{"number":24,"category":"Assessment","question":"On grading curves","tags":["grading"],"seeAlso":[121],"connections":"See 121.","outsideWorks":""}`
— the same fields `parsePromptDeck` already produced from CSV, so nothing
downstream (`session.js`, `Session.jsx`, `publish.js`'s `lookupPromptMeta`)
needed to change; only `promptDeck.js` itself did.

**Numbering**: `addPrompt` computes the next number itself (current max +
1) — the caller never supplies or guesses one, so two prompts can never
collide by picking the same number, and Session's quick-add form only
ever asks for category/question/tags.

**Write path reuses `github.js`'s existing `updateFile` / `ConflictError`
machinery** (the same read-sha, write-with-sha, catch-409 pattern every
other write in this app uses) rather than inventing a separate concurrency
story for the deck specifically — `addPrompt`/`updatePrompt` both read the
current file (and its sha) fresh, mutate the in-memory array, and write
the whole file back. For a single user this is a rare race in practice,
same acceptance already made for cross-repo publish/unpublish (Phase 4).

**"Excel" is out of the picture entirely now, not just `.xlsx`.** Phase 3's
CSV move still described the deck as something exported from
Excel/Sheets/Numbers; now that prompts are meant to be added/edited from
the app itself, that's no longer the primary path (direct JSONL editing,
by hand or via the app, is) — `config.js`'s stale `faq-chart.xlsx` comment
and README's Excel/Sheets/Numbers export instructions are updated to match.
Editing the raw file directly (by hand, or with any text/JSON tool) still
works fine if ever wanted — JSONL has no format lock-in the way `.xlsx`
did.

**Done: the real `faq-chart.csv` in `writing-content` is migrated.**
Josh confirmed nothing there was sensitive and authorized adding the repo
to scope. Converted with the exact CSV parser the app used to read it
(preserved from git history, not reconstructed from memory), then
verified by re-parsing the written JSONL and diffing every field against
the CSV-parsed version — all 128 prompts matched exactly, same 14
categories as Phase 1's original count. `faq-chart.csv` is kept in place
as a non-destructive backup, not deleted. Pushed as its own commit,
rebased onto `writing-content`'s `main` (which had moved — Josh had been
using the live app while this was in progress, adding real draft pieces
from sessions) rather than force-pushing over that new work.

## In-app prompt add/edit, and tag autocomplete

Requested directly, building on the JSONL move above. Session's picking
screen gets a "None of these — new prompt" button next to Write this/Next,
and an "Edit this prompt" button on the currently dealt prompt's card —
both open the same small form (category, question, tags), backed by
`promptDeck.js`'s new `addPrompt`/`updatePrompt`. Saving an add hands the
new prompt back as the current one, exactly as if it had been dealt
normally — "Write this" afterward is the ordinary flow, per Josh's own
description, not a special case. The category field has a `<datalist>`
of existing categories (free text still works — it's a suggestion list,
not a closed enum), so "dictionary-like" doesn't mean rigid.

**Numbering is never guessed by the caller.** `addPrompt` reads the deck
fresh (not from possibly-stale local React state) and assigns
current-max + 1 — so if the deck changed elsewhere since this screen
loaded, the new prompt still gets a genuinely unused number, not a
collision. Local `deck`/`prompt` state is then updated from the
authoritative response, not recomputed locally.

**Tag autocomplete (Editor.jsx)** uses the same native `<datalist>`
technique — no new dependency. On mount, a non-critical `listPieces()`
call collects every tag already used anywhere, offered as suggestions on
the tag-add input, filtered to exclude tags already on the current piece.
Purely a suggestion, not a closed vocabulary — typing anything new still
works exactly as before.

**Found two real E2E-test bugs while verifying this, not app bugs:**
(1) `expect(locator('h2'))` assertions right after saving the prompt
form matched *two* h2 elements — the form's own "New prompt"/"Edit
prompt" heading, momentarily alongside the prompt card's — because a
strict-mode-violation on a multi-element locator isn't retried the way a
"wrong text" assertion is; confirmed the app itself was correct (via
manual console/network-logged debugging showing the form closes and the
deck updates with no error) before concluding it was the test, not the
code, and fixed by waiting for the form to close first. (2) The edit-
prompt test asserted a fixed "other prompt is untouched" text that
assumed which of the two prompts `pickPrompt`'s randomness had dealt —
true only half the time. Fixed by capturing the dealt prompt's actual
text and deriving the untouched one from it, and confirmed stable across
24 repeated runs (both random outcomes) rather than trusting one green
run.

**Verified**: `promptDeck.test.js`'s existing `addPrompt`/`updatePrompt`
coverage from the JSONL move above. New E2E cases in
`tests/e2e/session.spec.js` ("none of these" adds and deals a new prompt
with a correctly-computed number; editing rewrites in place, leaving the
other prompt untouched) and `tests/e2e/phase5.spec.js` (tag suggestions
include tags used elsewhere, excluding ones already on the current
piece).

## Editable site intro/contact, and a persistent home link

Requested directly, designed together after Josh answered three concrete
questions (contact: free markdown; intro: same, at the top of the index;
nav: a persistent "Josh's FAQ" home link, upper left, on every page).

**Storage: `site-content/home-intro.md` and `site-content/contact.md` in
the *public* repo**, not `writing-content` — this is reader-facing prose,
not private content, so it belongs with the code/posts it's part of.
Both are optional: a build with neither present just renders without an
intro block and without a `/contact/` page, rather than erroring — the
feature only turns on once something's actually been written, no
placeholder copy invented on Josh's behalf.

**A new in-app screen** (`SiteContent.jsx`, dynamic-imported as
`LazySiteContent` — same reason as the Editor/Session split, it pulls in
Milkdown), reachable from a new "Edit site content" button in Settings.
One Milkdown editor, a two-way toggle between "Home page intro" and
"Contact page," Save writes straight to the public repo via
`src/lib/siteContent.js`'s `getSiteContent`/`saveSiteContent` (same
read-sha/write-with-sha shape as every other write in this app — no new
concurrency story). The token already needs write access to the public
repo for Publish/Unpublish, so no new scope is needed.

**Rendered at build time, through the same `createMarkdownRenderer()`
already used for posts** — one flavor of markdown, one place either could
break, matching the plan's round-trip-fidelity principle. The intro is
spliced into `dist/index.html` via a literal `<!-- HOME_INTRO -->`
placeholder comment in `site/index.html` that `render-posts.mjs`
string-replaces after `assemble-dist.mjs` has already copied the file —
this runs last in the build for exactly this reason (posts.json's own
generation already worked the same way: append after the static copy,
don't fight over who's the source of truth for `dist/index.html`). The
contact page reuses the post-page template's head boilerplate via a new
`renderContentPage()` — same self-hosted fonts/KaTeX/theme.js, minus the
per-post meta/tags/see-also that don't apply to free-written prose.

**The "Josh's FAQ" home link replaces the old "&larr; All pieces" back-
link on post pages**, rather than sitting alongside it — one persistent,
always-in-the-same-place way home is what was asked for ("so we can
always go home easily... that's sufficient"), and a second, differently-
worded link to the same place would just be redundant chrome. Same nav
markup (`siteNav()`, exported from `renderMarkdown.mjs`) is used on the
index, every post page, and the contact page, so the site has one
consistent navigation element rather than three ad hoc ones.

**Verified**: `src/lib/siteContent.test.js` (get/save, both the create-
new and update-existing-sha paths), `renderMarkdown.test.js` (`siteNav`
and `renderContentPage` never emit a domain-root-absolute path — the
same bug class as the fix above, guarded against from the start this
time — plus title-escaping), a real build with fixture intro/contact
content checked both by direct file inspection and against the `/FAQ/`-
subpath simulation (index's injected intro, the generated `/contact/`
page, and its `../post.css`/`../theme.js` all resolving correctly one
directory deep). E2E (`tests/e2e/settings.spec.js`): editing the home
intro and the contact page from the app writes each to its own file in
the public repo, independently of the other.
