import { test, expect } from '@playwright/test';
import { installGithubMock, seedToken } from './githubMock.js';

test.describe('Home + Editor (Phase 1-2 golden path)', () => {
  test('create, edit, save, duplicate, and delete a piece', async ({ page }) => {
    installGithubMock(page);
    page.on('dialog', (d) => d.accept());
    await seedToken(page);

    await expect(page.getByText('No pieces yet')).toBeVisible();

    await page.fill('#new-title', 'On why I don\'t grade on a curve');
    await page.click('button:has-text("Create")');

    // The editor is dynamic-imported (LazyEditor) — wait for the real
    // editor, not the "Loading editor…" placeholder.
    const editable = page.locator('.milkdown-editor [contenteditable="true"]').first();
    await expect(editable).toBeVisible({ timeout: 10000 });

    await editable.click();
    await page.keyboard.type('Curving grades assumes a false thing.');
    await page.click('button[type="submit"]:has-text("Save")');
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();

    await page.click('button:has-text("← Back")');
    await expect(page.locator('.piece-row', { hasText: "On why I don't grade on a curve" })).toBeVisible();
    await expect(page.locator('.status-pill.draft')).toBeVisible();

    // Reopen and confirm the body actually persisted, not just the UI state
    // — this is the regression test for MilkdownEditor's onReady/getMarkdown
    // fix: Save fires immediately after typing, with no artificial delay.
    await page.click('.piece-row');
    await expect(editable).toBeVisible({ timeout: 10000 });
    await expect(page.locator('.milkdown-editor')).toContainText('Curving grades assumes a false thing.');

    await page.click('button:has-text("Duplicate draft")');
    await expect(page.getByText('Saved', { exact: true })).toBeVisible();
    await page.click('button:has-text("← Back")');
    await expect(page.locator('.piece-row', { hasText: "On why I don't grade on a curve" })).toHaveCount(2);

    await page.locator('.piece-row').first().click();
    await page.click('button:has-text("Delete")'); // handleDelete navigates back to Home on its own
    await expect(page.locator('.piece-row', { hasText: "On why I don't grade on a curve" })).toHaveCount(1);
  });

  test('shows a visible error, not a blank screen, when the content repo is unreachable', async ({ page }) => {
    await page.route('https://api.github.com/**', (route) =>
      route.fulfill({ status: 500, body: JSON.stringify({ message: 'server error' }) })
    );
    await seedToken(page);
    await expect(page.locator('.error-banner')).toBeVisible();
  });
});
