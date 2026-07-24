import { test, expect } from '@playwright/test';
import { installGithubMock, seedToken } from './githubMock.js';

const DECK_JSONL = [
  JSON.stringify({ number: 24, category: 'Assessment', question: 'On grading curves', tags: ['grading'], seeAlso: [121], connections: 'See 121.' }),
  JSON.stringify({ number: 121, category: 'Math Confidence', question: 'Why does math make me anxious?', tags: ['anxiety'], seeAlso: [24], connections: 'See 24.' }),
].join('\n');

test('a session deals a prompt, writes, and saves a piece with the prompt recorded', async ({ page }) => {
  const mock = installGithubMock(page, { contentRepo: { 'faq-chart.jsonl': { content: DECK_JSONL, sha: 'deck-sha' } } });
  await seedToken(page);

  await page.click('text=Start a session');
  await expect(page.locator('.error-banner')).not.toBeVisible();
  await expect(page.locator('h2')).toBeVisible(); // the prompt question renders as an h2

  await page.click('button:has-text("Write this")');

  const editable = page.locator('.milkdown-editor [contenteditable="true"]').first();
  await expect(editable).toBeVisible({ timeout: 10000 });
  await editable.click();
  await page.keyboard.type('Some real writing for this prompt.');

  await page.click('button:has-text("Save")');
  await expect(page.locator('.error-banner')).not.toBeVisible();

  // Confirm the piece actually landed in the (mocked) content repo with a
  // prompt number recorded, not just that the UI looked happy.
  const files = Object.entries(mock.repos['deweydex/writing-content']).filter(([p]) => p.startsWith('content/'));
  expect(files).toHaveLength(1);
  expect(files[0][1].content).toMatch(/prompt: (24|121)/);
});

test('shows a visible error, not a blank deck, when the prompt deck is malformed', async ({ page }) => {
  installGithubMock(page, {
    contentRepo: { 'faq-chart.jsonl': { content: 'not valid json', sha: 'deck-sha' } },
  });
  await seedToken(page);
  await page.click('text=Start a session');
  await expect(page.locator('.error-banner')).toBeVisible();
});
