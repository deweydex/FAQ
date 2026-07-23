# writing-app

The code repo from the two-repo split in `writing-app-plan.md`: this repo is
public, builds via GitHub Actions, and serves the Pages site — the root URL
for the future public FAQ site (Phase 4), `/app` for the writing app itself.
Pieces themselves live in the private `writing-content` repo, which this app
talks to over the GitHub contents API.

Phases 1–2 so far: token entry, list/create/edit/delete pieces, a live
Milkdown editor (math + code blocks), duplicate draft, and local autosave.
See `writing-app-plan.md` for the full build order and `DECISIONS.md` for
choices made where the plan didn't specify one.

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
   above, with **Contents: Read and write** permission and nothing else.
   Don't put it in any file — paste it into the running app's token screen.
6. `npm install`

## Day to day

```
npm run dev       # local dev server
npm test          # vitest — frontmatter, slug, pieces, autosave, GitHub API layer (mocked fetch)
npm run build      # production build into dist/ (app + placeholder site)
```

Pushing to `main` runs the same build + test steps in CI and deploys `dist/`
to Pages (`.github/workflows/deploy.yml`).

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
    autosave.js               local-only draft safety net, keyed by piece path
  components/
    TokenEntry.jsx
    Home.jsx
    LazyEditor.jsx           dynamic-imports Editor.jsx (see DECISIONS.md, Phase 2)
    Editor.jsx
    MilkdownEditor.jsx         Crepe wrapped for Preact — math + code blocks
  App.jsx                token gate + view switch (no router yet)
site/
  index.html              public-root placeholder, copied into dist/ at build time
scripts/
  assemble-dist.mjs        copies site/ into dist/ after the Vite build
githooks/
  pre-commit               blocks commits containing a GitHub-token-shaped string
```
