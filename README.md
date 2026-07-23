# writing-app

The code repo from the two-repo split in `writing-app-plan.md`: this repo is
public, builds via GitHub Actions, and serves the Pages site — the root URL
is now the real dated-FAQ public site, `/app` is the writing app itself.
Pieces themselves live in the private `writing-content` repo, which this app
talks to over the GitHub contents API.

Phases 1–4 so far: token entry, list/create/edit/delete pieces, a live
Milkdown editor (math + code blocks), duplicate draft, local autosave, timed
writing sessions drawn from a prompt deck, and publishing — Publish/Unpublish
commit a rendered-ready copy to/from this repo's `posts/`, which the same
build renders to static pages plus a `posts.json` index for the public
site's realtime filter. See `writing-app-plan.md` for the full build order
and `DECISIONS.md` for choices made where the plan didn't specify one —
including the Phase 3 switch from `.xlsx` to `.csv` for the prompt deck, and
Phase 4's public-frontmatter shape for published copies. See
`EXIT_TESTS.md` for what's automated vs. what still needs a manual pass on
a phone, per phase — that file, not a conversation, is the answer to "are
we done with this phase yet."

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
   both repos; Phase 4's Publish writes to this repo (`FAQ`) too, not just
   `writing-content`. Don't put it in any file — paste it into the running
   app's token screen.
6. `npm install`
7. For sessions (Phase 3): put `faq-chart.csv` in the content repo's root —
   export the "FAQ Chart" sheet from Excel/Sheets/Numbers as CSV under that
   name (see `src/config.js`'s `PROMPT_DECK_PATH`). Not `.xlsx` — see
   `DECISIONS.md`.

## Day to day

```
npm run dev       # local dev server
npm test          # vitest — frontmatter, slug, pieces, publish, autosave, promptDeck, session, render pipeline, GitHub API layer (mocked fetch)
npm run build      # vite build + assemble-dist.mjs + render-posts.mjs (renders posts/ into the public site)
npm run test:e2e  # Playwright — golden paths through the real built app, mocked GitHub API (see EXIT_TESTS.md)
```

Pushing to `main` runs `npm test`, then installs Playwright's browser and
runs `npm run test:e2e` (which builds `dist/` itself before serving it —
no separate `npm run build` CI step needed), then deploys `dist/` to Pages
(`.github/workflows/deploy.yml`). Either failing blocks the deploy.

## Where things live

```
src/
  config.js           owner/repo names — no secrets
  lib/
    storage.js         localStorage: token + captured expiry
    github.js           GitHub contents API (list/read/create/update/delete)
    frontmatter.js       parse/serialize the piece frontmatter schema
    slug.js               filename slugs + collision handling
    pieces.js               piece-level ops (list/load/create/save/duplicate/delete)
    publish.js                publish/unpublish — the public-repo half (see DECISIONS.md, Phase 4)
    autosave.js               local-only draft safety net, keyed by piece path
    promptDeck.js             faq-chart.csv fetch + parse (see DECISIONS.md, Phase 3)
    session.js                prompt selection, answered-count, commit-message format
  components/
    TokenEntry.jsx
    Home.jsx
    lazyImport.jsx           shared dynamic-import machinery
    LazyEditor.jsx           dynamic-imports Editor.jsx (see DECISIONS.md, Phase 2)
    LazySession.jsx          dynamic-imports Session.jsx
    Editor.jsx               includes Publish/Unpublish (Phase 4)
    Session.jsx              prompt card, duration/timer, end-of-timer modal
    MilkdownEditor.jsx         Crepe wrapped for Preact — math + code blocks
  App.jsx                token gate + view switch (no router yet)
posts/                  published pieces' markdown — written by Publish, read by render-posts.mjs
site/
  index.html              the public dated-FAQ index: fetches /posts.json, realtime filter, no framework
  post.css                shared stylesheet for the index and every rendered post page
scripts/
  assemble-dist.mjs        copies site/ into dist/ after the Vite build
  renderMarkdown.mjs         markdown-it + KaTeX + Shiki + task-lists, see-also resolution (testable, pure)
  render-posts.mjs           reads posts/*.md, writes dist/<slug>/index.html + dist/posts.json
  serve-dist.mjs             minimal static server, used by the E2E suite (and handy for a manual local check)
tests/
  e2e/
    githubMock.js            stateful in-memory fake of the GitHub contents API — no real token needed
    home-and-editor.spec.js  Phase 1-2 golden path
    session.spec.js          Phase 3 golden path
    publish.spec.js          Phase 4 golden path
githooks/
  pre-commit               blocks commits containing a GitHub-token-shaped string
```
