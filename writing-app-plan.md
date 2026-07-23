# Plan: A Draft/Publish Writing App on GitHub Pages

## The architecture, and the privacy problem it solves

GitHub Pages cannot be private on a personal account — that feature exists only on Enterprise. So the design splits into two repositories with different jobs:

**Repo 1 — `writing-app` (public, serves Pages).** One Pages site with two faces: the root URL belongs to readers and serves the published index and pieces; the writing app lives at `/app`, an unadvertised path behind its token gate. The repo holds the app's HTML, JS, and CSS, plus a `posts/` directory containing only pieces deliberately published. No drafts, no prompts, no token.

**Repo 2 — `writing-content` (private).** Everything that matters: your pieces as markdown files, and `faq-chart.xlsx` as the prompt source. The app reads and writes this repo through the GitHub REST API (`contents` endpoints) using a fine-grained personal access token scoped to this single repo with contents read/write permission — nothing else.

On first load the app asks for the token and stores it in `localStorage`. This is the standard trade-off for a single-user, no-backend app: acceptable because the token can only touch one repo, and revocable in seconds from GitHub settings if a device is compromised. The app should show which token is active and offer a "forget token" button in settings.

A side benefit worth naming: git *is* your version history. Every save is a commit, so revision history, the archive-don't-overwrite convention for question 93, and recovery from a bad edit all come free — no versioning system to build.

## Data model

Each piece is one markdown file in `content/`, with YAML frontmatter carrying the state the app needs:

```yaml
---
title: "On why I don't grade on a curve"
status: draft          # draft | published
prompt: 24             # row # in faq-chart.xlsx, if started from a prompt
tags: [grading curve, fairness]
created: 2026-07-23T10:14:00Z
updated: 2026-07-23T10:52:00Z
---
```

Filename is a slug derived from the title; a duplicate draft copies the file with `-2` appended and `status: draft`. Delete is a real file deletion via the API (recoverable from git history — worth surfacing in the UI as reassurance rather than hiding).

**Publishing means the public web.** The private repo remains the sole source of truth for every piece, published or not. Publish commits a copy of the markdown into `posts/` in the public repo; the deploy Action that already builds the app also renders those posts into pages, so the piece is live on the Pages site within a minute or two. The private copy flips to `status: published` and records the public path. Editing happens privately; re-publishing overwrites the public copy; Unpublish deletes it and flips the status back. Drafts never touch the public repo. The token needs contents write on both repos — still one fine-grained PAT.

One consequence to hold in mind: the public repo's git history is public, so every published revision — including anything later retracted — stays inspectable. Dated pieces like question 93's advice need no special machinery: a revision is simply a new page, and git keeps everything else.

## The spreadsheet as live data

Keep `faq-chart.xlsx` in the private repo as the canonical source. The app fetches it via the API and parses it in the browser with SheetJS, reading the FAQ Chart sheet's columns into prompt objects: number, category, question, tags, cross-references, connection explanations. You continue editing the file in Excel; a commit is a deploy.

The cross-references earn their keep here: when a prompt is on screen, its *see also* questions can render as tappable chips, so a session on #24 can drift legitimately into #121. The connection explanations from column F make good hover/tap text. Column G (outside works) stays available for when citations exist.

One parsing note: the "How to Use This" sheet should be skipped by name, and rows read by header rather than position, so reordering columns later doesn't break the app.

## Screens

**1. Home.** Two actions — *New piece* and *Start a session* — above a searchable list of existing pieces. Search covers title, tags, and prompt text (Fuse.js for fuzzy matching; the corpus is small enough to search entirely client-side). Filter toggle for draft/published. Tapping a piece opens the editor.

**2. Editor.** The core. Live markdown in the Obsidian/Notion style: type `# ` and the line becomes an H1 in place, `**bold**` renders bold with the syntax visible only at the cursor. Actions: **Save** (commit as draft), **Duplicate draft**, **Publish** (flip status), **Delete** (with confirmation). Autosave is the safety net — see below.

**3. Session.** Draws a prompt from the deck (random, or filtered by category — the category column supports a "session from: Math Confidence" mode almost for free). The prompt card offers *Write this* and *Next* — skipping a prompt that doesn't suit is a first-class action, not a workaround. A duration selector — presets of 20/30/45/60 plus a custom field, 20 as default. While writing, two buttons: **Save** (commit and keep going) and **Save & end session** (a popup confirms the save and offers to start a fresh session and timer). When the timer ends: a modal with **Save draft** (default), **Publish**, **Continue** (extends the clock on the same piece), and **New prompt** (saves the draft, deals fresh within the same session). If you do nothing and there's text on the page, it saves as a draft after a grace period — the timer must never be a way to lose work. The session ends with a list of what it produced, and the deck tracks answered/unanswered so the whole thing doubles as a progress view over the 128 questions.

**4. Published.** A reading-oriented list of `status: published` pieces, rendered markdown, one tap into the editor. This is deliberately the same editor, not a separate flow — publishing is a state, not a wall.

**5. Settings.** Persisted in `localStorage`:

- Dark mode (plus follow-system as default)
- Font: a good serif default (Source Serif 4 or Literata — both free, both designed for screen reading), sans alternative (system stack or Inter), maybe a mono option
- Text size and line width
- Link color
- Spellcheck toggle — this is just the browser's `spellcheck` attribute, and it works
- Token management: replace the token with a new one, forget it, and see its expiry — GitHub returns the expiration date in a response header, so the panel can show "token expires 14 March 2027" and the app can warn ahead of time instead of failing silently (view scopes, forget token)

## Autosave, and where drafts live

Committing to GitHub on every keystroke is wrong (rate limits, commit noise). Two tiers:

1. **Continuous local autosave** to `localStorage`/IndexedDB every few seconds. Closing the tab mid-thought loses nothing.
2. **Commits** on explicit save, on timer end, and on a quiet interval (e.g., every 2–3 minutes if the buffer is dirty). Commit messages can be generated: `draft: on why I don't grade on a curve (session, prompt #24)`.

On load, if local state is newer than the repo copy, offer to restore it. This also gives you a degree of offline tolerance on the phone.

## Component and library choices

| Concern | Choice | Why |
|---|---|---|
| Editor | **Milkdown** (ProseMirror-based, markdown-first) | Gives the Notion-style inline rendering out of the box; themable. Fallback: CodeMirror 6 + live-preview decorations, which is literally what Obsidian does but requires building the preview layer yourself. |
| xlsx parsing | **SheetJS** | Reads the workbook in-browser; the spreadsheet stays canonical. |
| Search | **Fuse.js** | Fuzzy, client-side, zero infrastructure. |
| GitHub API | **Octokit** (or plain `fetch` — the contents API is four endpoints) | Plain fetch keeps the bundle small; Octokit if the API surface grows. |
| Framework | **Vite + Preact** (or React) | Small, fast, and a GitHub Action builds and deploys to Pages on push. Vanilla JS is viable but the editor and state make a component model worth it. |
| Markdown render | **markdown-it** + KaTeX plugin + **Shiki**, at build time | One flavor shared with the editor; the public site ships no rendering JS. |

## Build order

**Phase 1 — skeleton and plumbing.** Two repos; token entry and storage; list pieces from the content repo; create/read/update/delete a markdown file with frontmatter; deploy pipeline to Pages. *Exit test: create, edit, and delete a piece from your phone.*

**Phase 2 — the editor.** Milkdown integration with the math and code plugins, frontmatter handled invisibly, save/duplicate/publish/delete actions, local autosave tier. *Exit test: write a real piece containing a code block and a display equation, on the phone, without wanting to open Obsidian instead.*

**Phase 3 — sessions.** SheetJS parsing of the prompt deck; prompt card with next/start; timer with duration selector; end-of-timer modal with save-as-default; answered/unanswered tracking. *Exit test: a full 20-minute session ends with a draft saved even when you ignore the modal.*

**Phase 4 — publishing pipeline.** Publish/unpublish commits to the public repo; the deploy Action renders posts (markdown-it + KaTeX + Shiki) and emits `posts.json`; the public root becomes the dated-FAQ site — category index, realtime filter bar, see-also links — with the app moved to `/app`. *Exit test: publish from the phone, and the piece is readable and filterable at the public URL within two minutes; unpublish removes it.*

**Phase 5 — settings and texture.** The full settings panel (theme, font, size, link color) applied to both editor and public site; search and filters; see-also chips in sessions; a per-piece history view. *Exit test: dark mode + serif on the phone reads well enough to proofread on.*

## The public site: a dated FAQ

A hybrid of blog and FAQ. Every published piece carries its date and, where relevant, its prompt lineage; the index groups pieces by the fourteen categories; a search bar at the top filters in realtime across tags, categories, and titles as the reader types. The build step emits a `posts.json` index (title, date, slug, tags, category, prompt number, see-also links) alongside the rendered pages, and a small script filters against it client-side — no server, no reload. See-also connections from the spreadsheet render as links between published pieces, so the site inherits the FAQ's connective tissue while the dates keep it honest about when each view was held. Successive versions of a dated piece (question 93) appear as dated siblings under the same tags.

## Markdown flavor and round-trip fidelity

Two renderers exist — the live editor and the public build — and they must agree, or a piece that looks right while writing breaks when published. One spec, pinned on both sides: **GitHub-flavored markdown plus math** (`$...$` inline, `$$...$$` display) rendered by KaTeX.

- **Editor:** Milkdown's math plugin (KaTeX) and code blocks with embedded CodeMirror for in-editor highlighting.
- **Public build:** markdown-it with the KaTeX plugin; **Shiki** for syntax highlighting. Both run at build time, so the public site ships no math or highlighting JavaScript.
- **KaTeX fonts self-hosted** in the repo, not fetched from a CDN.
- Math editing in live-preview editors is the fiddliest thing on iOS; it joins the Phase 2 mobile test alongside Milkdown itself.

## Choices still open

**Slug permanence.** Freeze the slug at first publish; later title revisions change the displayed title only. Published URLs never move.

**Images and media.** Deferred but desired. Entries are text, links, code, and math for now; when images arrive they touch the editor, the API layer, and the public renderer at once, so they become their own phase rather than a tweak.

## Risks worth stating

- **Token on a shared or lost device** is the real exposure. Mitigation is scope (one repo, contents only) and revocation, not encryption theatre.
- **Milkdown's mobile behaviour** needs early testing — inline-rendering editors are historically weakest on iOS Safari. Test in Phase 2, not Phase 5; CodeMirror is the fallback if it disappoints.
- **Merge conflicts** if you edit the same piece on two devices between syncs. For one user this is rare; the contents API's SHA check will refuse the stale write, and the app should respond by showing both versions rather than silently overwriting.
- **xlsx parsing fragility** if the sheet structure changes. Header-based reading and a visible "couldn't parse prompt deck" error state cover it.
- **Public git history is permanent.** Every published revision, including retracted ones, remains inspectable in the public repo. Treat Publish as a one-way door for the words themselves, even though the page can be taken down.
