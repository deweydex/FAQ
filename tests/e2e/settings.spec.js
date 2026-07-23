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
