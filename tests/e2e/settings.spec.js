import { test, expect } from '@playwright/test';
import { installGithubMock, seedToken } from './githubMock.js';

test('Settings shows the live app/public URLs, repo links, and forgets the token', async ({ page }) => {
  installGithubMock(page);
  await seedToken(page);

  await page.click('button:has-text("Settings")');
  await expect(page.locator('h1')).toHaveText('Settings');

  // The app URL should be this page's own URL, not a guess from config.
  await expect(page.getByRole('link', { name: /\/app\/$/ })).toBeVisible();
  // The public site URL is one directory up from /app/.
  await expect(page.locator('a[href$="/"][href*="localhost"]').first()).toBeVisible();

  await expect(page.getByRole('link', { name: 'deweydex/writing-content' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'deweydex/FAQ' })).toBeVisible();

  await page.click('button:has-text("Forget token")');
  // Forgetting the token drops back to the token-entry screen.
  await expect(page.locator('#token-input')).toBeVisible();
});

test('Site content: editing the home intro writes to the public repo', async ({ page }) => {
  const mock = installGithubMock(page);
  await seedToken(page);

  await page.click('button:has-text("Settings")');
  await page.click('button:has-text("Edit site content")');
  await expect(page.locator('h1')).toHaveText('Site content');

  const editable = page.locator('.milkdown-editor [contenteditable="true"]').first();
  await expect(editable).toBeVisible({ timeout: 10000 });
  await editable.click();
  await page.keyboard.type('A friendly intro for the class.');
  await page.click('button:has-text("Save")');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  const introFile = mock.repos['deweydex/FAQ']['site-content/home-intro.md'];
  expect(introFile).toBeTruthy();
  expect(introFile.content).toContain('A friendly intro for the class.');

  // Switching sections loads the other file independently.
  await page.click('button:has-text("Contact page")');
  await expect(editable).toBeVisible({ timeout: 10000 });
  await editable.click();
  await page.keyboard.type('Email me any time.');
  await page.click('button:has-text("Save")');
  await expect(page.getByText('Saved', { exact: true })).toBeVisible();

  const contactFile = mock.repos['deweydex/FAQ']['site-content/contact.md'];
  expect(contactFile).toBeTruthy();
  expect(contactFile.content).toContain('Email me any time.');
  // The home intro from the other section wasn't touched by this save.
  expect(mock.repos['deweydex/FAQ']['site-content/home-intro.md'].content).toContain('A friendly intro');
});
