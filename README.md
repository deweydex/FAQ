# writing-app

A personal, single-user writing app: draft privately, run timed writing
sessions off a prompt deck, and publish selected pieces to a public,
searchable FAQ-style site — all backed by git, with no server of its own.
Built from `writing-app-plan.md`; every deviation and gap-fill along the
way is recorded in `DECISIONS.md`, and `EXIT_TESTS.md` tracks what's
verified vs. what still needs a manual pass on a phone.

## How it fits together

**Two repos, one reason: GitHub Pages can't be private on a personal
account.**

- **This repo (`FAQ`, public)** is the code. It builds via GitHub Actions
  and serves the Pages site two ways from one build: the root URL (`/`) is
  the public, dated-FAQ site — published pieces, browsable by category,
  filterable in real time — and `/app/` is the writing app itself, an
  unadvertised path behind a token gate. Published pieces' markdown lives
  here too, in `posts/`, committed by the app's Publish action.
- **`writing-content` (private)** holds everything that isn't meant to be
  public: every piece as a markdown file with YAML frontmatter, and
  `faq-chart.jsonl`, the prompt deck sessions draw from.

**No backend.** The app is a static single-page app (Preact) that talks
directly to the GitHub REST contents API from the browser, using a
fine-grained personal access token pasted into the app and kept only in
`localStorage` — never written to a file, never sent anywhere but
`api.github.com`. Every save, publish, or delete is a real git commit to
one of the two repos, so revision history, recovery from a bad edit, and
"undo" all come free — there's no separate versioning system to build or
trust.

## Screens

- **Token entry** — paste a fine-grained PAT; the app validates it against
  the content repo immediately and captures its expiration from GitHub's
  own response header.
- **Home** — lists pieces (draft/published), a "New piece" action, "Start a
  session," and a Fuse.js-powered fuzzy search (title/tags/prompt text)
  with a draft/published filter toggle.
- **Editor** — the actual writing surface: a live Milkdown (Notion/Obsidian-
  style) editor with math (KaTeX) and code blocks (CodeMirror, syntax
  highlighted), laid out with no boxed textarea/input affordances — a
  borderless title, a pill-shaped tag-chip row, and the editor itself
  reading as though written directly on the page background (see
  `DECISIONS.md`, Phase 5). Save, Duplicate draft, Publish/Unpublish,
  Delete, a per-piece History panel (reads GitHub's own commit history for
  the file — no versioning system of our own), and an "(i)" syntax-help
  panel (headings, bold/italic, code, inline/display math, task lists,
  tables, links). Autosaves locally every couple of seconds and commits to
  GitHub on explicit save and on a quiet interval if the buffer is dirty.
  The tag-add input suggests tags already used elsewhere (a native
  `<datalist>`, no dependency) — a suggestion, not a closed vocabulary.
- **Session** — deals a prompt from the deck (optionally filtered by
  category), with see-also chips linking related prompts. "None of these —
  new prompt" and "Edit this prompt" write straight to the deck (see
  `src/lib/promptDeck.js`) and hand the result back as the current prompt,
  so writing continues exactly as normal afterward. Pick a duration
  (20/30/45/60 or custom), write against a countdown, and at zero a modal
  offers Save draft / Publish / Continue / New prompt — or, if ignored,
  autosaves a draft on its own after a grace period. The timer is never a
  way to lose work. Same borderless layout and "(i)" syntax help as the
  Editor.
- **Settings** — where the app/public site actually live right now (computed
  live, not guessed), links to both repos, the prompt-deck path, token
  expiry, and Forget token, plus the full texture panel: theme (system/
  light/dark), font (serif/sans/mono), text size, line width, link color,
  and a spellcheck toggle — applied live via CSS custom properties, and
  shared with the public site (same origin, same `localStorage` key; see
  `DECISIONS.md`). "Edit site content" opens a small screen for the
  public site's home-page intro and contact page — free markdown, saved
  straight to the public repo.
- **Public site** (no login, no app code) — a dated FAQ: pieces grouped by
  category, a realtime search/filter bar, see-also links between published
  pieces. A persistent "Josh's FAQ" link (upper left, every page) always
  goes home. An optional free-markdown intro renders at the top of the
  index, and an optional `/contact/` page, both edited from the app's
  Settings screen — see `site-content/` below. Pre-rendered at build time
  (markdown-it + KaTeX + Shiki), so it ships almost no JavaScript of its
  own — `theme.js` (a small, synchronous, unbundled script) is the one
  exception, applying the same theme/font/size/width/link-color settings
  the app uses before first paint.

## Data model

Each piece is one markdown file in the content repo's `content/`:

```yaml
---
title: "On why I don't grade on a curve"
status: draft # draft | published
prompt: 24 # a prompt's "number" field in faq-chart.jsonl, if started from a session
tags: [grading curve, fairness]
created: 2026-07-23T10:14:00Z
updated: 2026-07-23T10:52:00Z
published_path: on-why-i-dont-grade-on-a-curve # set at first publish, frozen after
---
Body text, GitHub-flavored markdown plus $inline$ and $$display$$ math.
```

The filename is a slug derived from the title; `-2`, `-3`, ... resolves
collisions (also how Duplicate draft names its copy). `published_path` is
only ever set once, at first publish — the plan's "published URLs never
move" — so a later title change doesn't relocate the live page.

## How publishing works

Publish does two things in one action, from the browser:

1. Looks up the piece's prompt (if any) in the deck for its category and
   see-also numbers, then writes/overwrites `posts/<slug>.md` in **this**
   repo — a public copy with its own frontmatter shape (`title, date,
   slug, tags, prompt, category, seeAlso`), distinct from the private
   piece's schema.
2. Flips the private piece to `status: published` and records
   `published_path`.

From there, the next push to `main` — which happens automatically, since
Publish's commits land right on `main` — builds the site:
`scripts/render-posts.mjs` reads every file in `posts/`, renders each
through `scripts/renderMarkdown.mjs` (markdown-it + `markdown-it-texmath`/
KaTeX + `markdown-it-task-lists` + Shiki), and writes `dist/<slug>/index.html`
plus `dist/posts.json` — the index the public site's realtime filter reads.
Unpublish deletes the public copy and flips status back to draft;
`published_path` stays, so a later re-publish lands at the same URL.

## One-time setup

1. This repo is repo 1 (public, serves Pages) — already created. Create
   repo 2: a **private** repo for content, `writing-content` by default.
2. Activate the pre-commit token guard: `git config core.hooksPath githooks`
3. Edit `src/config.js` — set `GITHUB_OWNER` to your GitHub username, and
   change `CONTENT_REPO` / `PUBLIC_REPO` if you named either repo
   differently (`PUBLIC_REPO` doesn't have to match this repo's actual
   name — Vite's relative `base` means the build doesn't care).
4. In this repo's GitHub settings → Pages, set Source to
   **GitHub Actions**.
5. Create a fine-grained personal access token scoped to just the two repos
   above, with **Contents: Read and write** permission and nothing else —
   both repos; Publish writes to this repo (`FAQ`) too, not just
   `writing-content`. Don't put it in any file — paste it into the running
   app's token screen.
6. `npm install`
7. For sessions: put `faq-chart.jsonl` in the content repo's root — one
   JSON object per line, one line per prompt (see `src/lib/promptDeck.js`
   for the exact shape). New prompts can also be added from the Session
   screen itself, so this file only needs to exist, even empty of anything
   but a first prompt, to get started — see `DECISIONS.md`.

## Day to day

```
npm run dev       # local dev server
npm test          # vitest — unit tests (mocked fetch, no real token/repo)
npm run build      # vite build + assemble-dist.mjs + render-posts.mjs (renders posts/ into the public site)
npm run test:e2e  # Playwright — golden paths through the real built app, mocked GitHub API
```

Pushing to `main` runs `npm test`, then installs Playwright's browser and
runs `npm run test:e2e` (which builds `dist/` itself before serving it —
no separate `npm run build` CI step needed), then deploys `dist/` to Pages
(`.github/workflows/deploy.yml`). Either failing blocks the deploy.

## Testing strategy

Three layers, each catching a different kind of mistake:

1. **Unit tests** (`npm test`, `vitest`) — pure logic: frontmatter
   parse/serialize, slugs, the GitHub API layer's conflict handling
   (mocked `fetch`), prompt-deck parse/add/edit, session prompt selection, the markdown
   render pipeline, publish/unpublish. Fast, no browser.
2. **E2E tests** (`npm run test:e2e`, `tests/e2e/`, Playwright) — real
   browser, real built app, against `tests/e2e/githubMock.js`, a stateful
   in-memory fake of the GitHub contents API (real SHA-conflict semantics,
   no real token or repo ever). Covers each phase's golden path end to
   end: create/edit/save/reopen/duplicate/delete, a session's deal/write/
   save, publish/unpublish checked against the mock's actual stored state.
   Caught a real bug once already — see `DECISIONS.md`.
3. **Manual exit tests** (`EXIT_TESTS.md`) — the two things automation
   can't and shouldn't cover: anything needing a real write-capable token
   against real repos (no CI secret should ever hold one, for a personal
   single-user app), and anything needing real phone hardware (touch,
   virtual keyboard, timers across a backgrounded tab, or — Phase 5's exit
   test — whether dark mode and a serif font actually read well on the
   device you'll proofread on). One file, one checkbox per phase — that
   file is the answer to "is this phase done," not a conversation.

## Where things live

```
src/
  config.js           owner/repo names — no secrets
  lib/
    storage.js         localStorage: token + captured expiry
    github.js           GitHub contents API (list/read/create/update/delete, per-path commit history)
    frontmatter.js       parse/serialize the piece frontmatter schema
    slug.js               filename slugs + collision handling
    pieces.js               piece-level ops (list/load/create/save/duplicate/delete)
    publish.js                publish/unpublish — the public-repo half
    autosave.js               local-only draft safety net, keyed by piece path
    promptDeck.js             faq-chart.jsonl fetch/parse/add/edit
    session.js                prompt selection, answered-count, commit-message format
    theme.js                  settings persistence + application (theme/font/size/width/link-color)
    search.js                  pure helpers behind Home's Fuse.js search + status filter
    siteContent.js             get/save the public site's home-intro.md and contact.md
  components/
    TokenEntry.jsx
    Home.jsx                search + draft/published filter over the piece list
    Settings.jsx             app/public URLs, repo links, token expiry, forget token, the texture panel
    lazyImport.jsx           shared dynamic-import machinery
    LazyEditor.jsx           dynamic-imports Editor.jsx (Milkdown is real weight — see DECISIONS.md)
    LazySession.jsx          dynamic-imports Session.jsx (same reason)
    LazySiteContent.jsx        dynamic-imports SiteContent.jsx (same reason)
    Editor.jsx               save/duplicate/publish/delete/history
    Session.jsx              prompt card, duration/timer, end-of-timer modal
    SiteContent.jsx            edits site-content/home-intro.md and contact.md
    MilkdownEditor.jsx         Crepe wrapped for Preact — math + code blocks, spellcheck passthrough
    SyntaxHelp.jsx             the "(i)" markdown/math/code syntax reference panel
    PieceHistory.jsx           per-piece commit history, reads github.js's listCommits
  App.jsx                token gate + view switch (no router yet)
posts/                  published pieces' markdown — written by Publish, read by render-posts.mjs
site-content/           optional free-markdown home-intro.md / contact.md, edited from Settings
site/
  index.html              the public dated-FAQ index: fetches ./posts.json, realtime filter, no framework
  post.css                shared stylesheet (same CSS variable names as app.css) for the index and every post page
  theme.js                 site's own copy of src/lib/theme.js's logic — plain script, no bundler
scripts/
  assemble-dist.mjs        copies site/ into dist/ after the Vite build
  renderMarkdown.mjs         markdown-it + KaTeX + Shiki + task-lists, see-also resolution, site nav (testable, pure)
  render-posts.mjs           reads posts/*.md + site-content/*.md, writes dist/<slug>/index.html + dist/contact/index.html + dist/posts.json + self-hosted fonts
  serve-dist.mjs             minimal static server, used by the E2E suite (and handy for a manual local check)
tests/
  e2e/
    githubMock.js            stateful in-memory fake of the GitHub contents API — no real token needed
    home-and-editor.spec.js  Phase 1-2 golden path
    session.spec.js          Phase 3 golden path
    publish.spec.js          Phase 4 golden path
    settings.spec.js         Settings screen (reference/diagnostic half) + site content editing
    phase5.spec.js           theming, search/filter, syntax help, piece history, spellcheck
githooks/
  pre-commit               blocks commits containing a GitHub-token-shaped string
writing-app-plan.md      the spec this was built from
DECISIONS.md             every choice made where the plan was silent, and why
EXIT_TESTS.md            automated vs. manual verification, per phase
```
