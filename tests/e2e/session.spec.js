import { test, expect } from '@playwright/test';
import { installGithubMock, seedToken } from './githubMock.js';

const CSV = [
  '#,Category,Question / Topic,Keywords / Tags,References to Other Questions,Explanation of Connections,References to Outside Works / Authors',
  '24,Assessment,On grading curves,grading,#121,See 121.,',
  '121,Math Confidence,Why does math make me anxious?,anxiety,#24,See 24.,',
].join('\n');

test('a session deals a prompt, writes, and saves a piece with the prompt recorded', async ({ page }) => {
  const mock = installGithubMock(page, { contentRepo: { 'faq-chart.csv': { content: CSV, sha: 'csv-sha' } } });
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

test('shows a visible error, not a blank deck, when the prompt CSV is malformed', async ({ page }) => {
  installGithubMock(page, {
    contentRepo: { 'faq-chart.csv': { content: 'not,the,right,headers', sha: 'csv-sha' } },
  });
  await seedToken(page);
  await page.click('text=Start a session');
  await expect(page.locator('.error-banner')).toBeVisible();
});
