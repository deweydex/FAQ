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
