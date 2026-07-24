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

test('"none of these" adds a new prompt to the deck and deals it, ready to write', async ({ page }) => {
  const mock = installGithubMock(page, { contentRepo: { 'faq-chart.jsonl': { content: DECK_JSONL, sha: 'deck-sha' } } });
  await seedToken(page);

  await page.click('text=Start a session');
  await expect(page.locator('h2')).toBeVisible();

  await page.click('button:has-text("None of these")');
  await page.fill('#prompt-form-category', 'New Category');
  await page.fill('#prompt-form-question', 'A brand new prompt to write about');
  await page.click('.conflict-panel button:has-text("Save")');

  // Wait for the form to close (its own "New prompt" heading is also an
  // h2, ambiguous with the prompt card's) before asserting on the card.
  await expect(page.locator('#prompt-form-question')).not.toBeVisible();

  // The new prompt becomes the current one, dealt like any other — numbered
  // one past the current max (121), not a naive count-based guess.
  await expect(page.locator('h2')).toHaveText('A brand new prompt to write about');
  await expect(page.getByText('#122 · New Category')).toBeVisible();

  const deckFile = mock.repos['deweydex/writing-content']['faq-chart.jsonl'];
  expect(deckFile.content).toContain('"number":122');
  expect(deckFile.content).toContain('A brand new prompt to write about');

  // "Write this" works exactly as it would for any dealt prompt.
  await page.click('button:has-text("Write this")');
  await expect(page.locator('.milkdown-editor [contenteditable="true"]').first()).toBeVisible({ timeout: 10000 });
});

test('editing the current prompt rewrites it in place in the deck', async ({ page }) => {
  const mock = installGithubMock(page, { contentRepo: { 'faq-chart.jsonl': { content: DECK_JSONL, sha: 'deck-sha' } } });
  await seedToken(page);

  await page.click('text=Start a session');
  // pickPrompt deals randomly, so don't assume which of the two this is —
  // capture it and derive the untouched one from the fixture instead.
  const originalQuestion = await page.locator('h2').textContent();
  const untouchedQuestion =
    originalQuestion === 'On grading curves' ? 'Why does math make me anxious?' : 'On grading curves';

  await page.click('button:has-text("Edit this prompt")');
  await page.fill('#prompt-form-question', 'Revised question text');
  await page.click('.conflict-panel button:has-text("Save")');

  // Wait for the form to close (its own "Edit prompt" heading is also an
  // h2, ambiguous with the prompt card's) before asserting on the card.
  await expect(page.locator('#prompt-form-question')).not.toBeVisible();
  await expect(page.locator('h2')).toHaveText('Revised question text');

  const deckFile = mock.repos['deweydex/writing-content']['faq-chart.jsonl'];
  const lines = deckFile.content.trim().split('\n').map((l) => JSON.parse(l));
  expect(lines).toHaveLength(2);
  expect(lines.some((p) => p.question === 'Revised question text')).toBe(true);
  expect(lines.some((p) => p.question === untouchedQuestion)).toBe(true); // the other prompt is untouched
});

test('shows a visible error, not a blank deck, when the prompt deck is malformed', async ({ page }) => {
  installGithubMock(page, {
    contentRepo: { 'faq-chart.jsonl': { content: 'not valid json', sha: 'deck-sha' } },
  });
  await seedToken(page);
  await page.click('text=Start a session');
  await expect(page.locator('.error-banner')).toBeVisible();
});
