// Fill these in once the two repos exist. Nothing secret lives here — no
// token, ever. See README.md "Setup" for the full checklist.
export const config = {
  // Your GitHub username or org.
  GITHUB_OWNER: 'YOUR_GITHUB_USERNAME',

  // The private repo holding pieces (markdown) and faq-chart.xlsx.
  CONTENT_REPO: 'writing-content',

  // The public repo this app builds and deploys into.
  PUBLIC_REPO: 'writing-app',

  // Branch both repos use.
  BRANCH: 'main',

  // Directory inside CONTENT_REPO where piece markdown files live.
  CONTENT_DIR: 'content',

  // Path to the prompt spreadsheet inside CONTENT_REPO (Phase 3).
  PROMPT_DECK_PATH: 'faq-chart.xlsx',
};
