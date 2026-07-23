// Fill these in once the two repos exist. Nothing secret lives here — no
// token, ever. See README.md "Setup" for the full checklist.
export const config = {
  // Your GitHub username or org.
  GITHUB_OWNER: 'deweydex',

  // The private repo holding pieces (markdown) and faq-chart.xlsx.
  CONTENT_REPO: 'writing-content',

  // The public repo this app builds and deploys into (this repo, whatever
  // it's actually named — Vite's relative base doesn't depend on this value
  // matching, but Phase 4's publish pipeline will write here).
  PUBLIC_REPO: 'FAQ',

  // Branch both repos use.
  BRANCH: 'main',

  // Directory inside CONTENT_REPO where piece markdown files live.
  CONTENT_DIR: 'content',

  // Path to the prompt deck inside CONTENT_REPO (Phase 3). CSV, not xlsx —
  // see DECISIONS.md. Export the "FAQ Chart" sheet as CSV under this name;
  // "How to Use This" no longer travels in the same file.
  PROMPT_DECK_PATH: 'faq-chart.csv',
};
