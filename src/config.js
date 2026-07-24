// Fill these in once the two repos exist. Nothing secret lives here — no
// token, ever. See README.md "Setup" for the full checklist.
export const config = {
  // Your GitHub username or org.
  GITHUB_OWNER: 'deweydex',

  // The private repo holding pieces (markdown) and the prompt deck.
  CONTENT_REPO: 'writing-content',

  // The public repo this app builds and deploys into (this repo, whatever
  // it's actually named — Vite's relative base doesn't depend on this value
  // matching, but Phase 4's publish pipeline will write here).
  PUBLIC_REPO: 'FAQ',

  // Branch both repos use.
  BRANCH: 'main',

  // Directory inside CONTENT_REPO where piece markdown files live.
  CONTENT_DIR: 'content',

  // Path to the prompt deck inside CONTENT_REPO. JSONL — one JSON object
  // per line, one line per prompt — not a spreadsheet export. Prompts are
  // added/edited from the Session screen itself now; see DECISIONS.md for
  // the CSV-to-JSONL move and src/lib/promptDeck.js for the shape.
  PROMPT_DECK_PATH: 'faq-chart.jsonl',
};
