import { test, expect } from '@playwright/test';
import { installGithubMock, seedToken } from './githubMock.js';

const DRAFT = {
  content: `---\ntitle: On why I don't grade on a curve\nstatus: draft\ntags: [grading, fairness]\ncreated: 2026-01-01T00:00:00Z\nupdated: 2026-01-01T00:00:00Z\n---\nCurving grades assumes a false thing.\n`,
  sha: 'sha-draft',
};
const PUBLISHED = {
  content: `---\ntitle: What does fairness mean\nstatus: published\ntags: [fairness]\ncreated: 2026-01-02T00:00:00Z\nupdated: 2026-01-02T00:00:00Z\n---\nAlready out in the world.\n`,
  sha: 'sha-published',
};

test.describe('Settings theming', () => {
  test('changing theme and font updates the shared CSS custom properties', async ({ page }) => {
    installGithubMock(page);
    await seedToken(page);

    await page.click('button:has-text("Settings")');
    await expect(page.locator('h1')).toHaveText('Settings');

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    await page.selectOption('#settings-theme', 'dark');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.selectOption('#settings-font', 'mono');
    const fontFamily = await page.evaluate(() =>
      getComputedStyle(document.documentElement).getPropertyValue('--font-family')
    );
    expect(fontFamily).toContain('monospace');

    // Persists across a reload, not just held in component state.
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('turning off spellcheck is reflected on the editor the next time it opens', async ({ page }) => {
    installGithubMock(page, { contentRepo: { [`content/draft.md`]: DRAFT } });
    await seedToken(page);

    await page.click('button:has-text("Settings")');
    await page.click('#settings-spellcheck');
    await page.click('button:has-text("← Back")');

    await page.click('.piece-row');
    const editable = page.locator('.milkdown-editor [contenteditable="true"]').first();
    await expect(editable).toBeVisible({ timeout: 10000 });
    await expect(editable).toHaveAttribute('spellcheck', 'false');
  });
});

test.describe('Home search and filter', () => {
  test('search narrows the list and the status filter isolates drafts/published', async ({ page }) => {
    installGithubMock(page, {
      contentRepo: { 'content/draft.md': DRAFT, 'content/published.md': PUBLISHED },
    });
    await seedToken(page);

    await expect(page.locator('.piece-row')).toHaveCount(2);

    await page.fill('#piece-search', 'fairness');
    await expect(page.locator('.piece-row')).toHaveCount(2); // both are tagged "fairness"

    await page.fill('#piece-search', 'curve');
    await expect(page.locator('.piece-row')).toHaveCount(1);
    await expect(page.locator('.piece-row')).toContainText("On why I don't grade on a curve");

    await page.fill('#piece-search', '');
    await page.click('button:has-text("Published")');
    await expect(page.locator('.piece-row')).toHaveCount(1);
    await expect(page.locator('.piece-row')).toContainText('What does fairness mean');

    await page.click('button:has-text("Draft")');
    await expect(page.locator('.piece-row')).toHaveCount(1);
    await expect(page.locator('.piece-row')).toContainText("On why I don't grade on a curve");
  });
});

test.describe('Writing-syntax help and piece history', () => {
  test('the (i) icon opens and closes a syntax reference panel', async ({ page }) => {
    installGithubMock(page, { contentRepo: { 'content/draft.md': DRAFT } });
    await seedToken(page);

    await page.click('.piece-row');
    await expect(page.locator('.milkdown-editor [contenteditable="true"]').first()).toBeVisible({ timeout: 10000 });

    await page.click('.help-icon');
    await expect(page.getByText('Writing syntax')).toBeVisible();
    await expect(page.getByText('Math, inline')).toBeVisible();

    await page.locator('.help-panel button:has-text("Close")').click();
    await expect(page.getByText('Writing syntax')).not.toBeVisible();
  });

  test('History opens a panel reading commits for this piece', async ({ page }) => {
    installGithubMock(page, { contentRepo: { 'content/draft.md': DRAFT } });
    await seedToken(page);

    await page.click('.piece-row');
    await expect(page.locator('.milkdown-editor [contenteditable="true"]').first()).toBeVisible({ timeout: 10000 });

    await page.click('button:has-text("History")');
    await expect(page.locator('.help-panel h2')).toHaveText('History');
    // The mock has no /commits endpoint, so this exercises the empty state
    // rather than throwing — a real repo returns actual commits here.
    await expect(page.getByText('No commits yet.')).toBeVisible();
  });
});

test.describe('Tag chip editor', () => {
  test('Enter commits a tag chip; Escape cancels without adding one', async ({ page }) => {
    const untagged = {
      content: `---\ntitle: Untagged draft\nstatus: draft\ntags: []\ncreated: 2026-01-03T00:00:00Z\nupdated: 2026-01-03T00:00:00Z\n---\nBody.\n`,
      sha: 'sha-untagged',
    };
    installGithubMock(page, { contentRepo: { 'content/untagged.md': untagged } });
    await seedToken(page);

    await page.click('.piece-row');
    await expect(page.locator('.milkdown-editor [contenteditable="true"]').first()).toBeVisible({ timeout: 10000 });

    // Cancelling must not leave the text committed as a chip — removing the
    // tag <input> (on Escape) fires a native blur, which used to still run
    // the stale add-on-blur handler and commit the cancelled text anyway.
    await page.click('.tag-add-pill');
    await page.fill('.tag-input', 'should-not-be-added');
    await page.keyboard.press('Escape');
    await expect(page.locator('.tag-chip')).toHaveCount(0);

    await page.click('.tag-add-pill');
    await page.fill('.tag-input', 'grading');
    await page.keyboard.press('Enter');
    await expect(page.locator('.tag-chip')).toHaveCount(1);
    await expect(page.locator('.tag-chip')).toContainText('grading');

    await page.locator('.tag-remove').click();
    await expect(page.locator('.tag-chip')).toHaveCount(0);
  });

  test('suggests tags already used elsewhere, excluding ones already on this piece', async ({ page }) => {
    const untagged = {
      content: `---\ntitle: Untagged draft\nstatus: draft\ntags: []\ncreated: 2026-01-03T00:00:00Z\nupdated: 2026-01-03T00:00:00Z\n---\nBody.\n`,
      sha: 'sha-untagged',
    };
    installGithubMock(page, {
      contentRepo: {
        'content/draft.md': DRAFT, // tags: grading, fairness
        'content/untagged.md': untagged,
      },
    });
    await seedToken(page);

    // The untagged piece should be offered every tag used elsewhere.
    await page.locator('.piece-row', { hasText: 'Untagged draft' }).click();
    await expect(page.locator('.milkdown-editor [contenteditable="true"]').first()).toBeVisible({ timeout: 10000 });
    const untaggedOptions = await page
      .locator('#edit-tags-suggestions option')
      .evaluateAll((els) => els.map((e) => e.value).sort());
    expect(untaggedOptions).toEqual(['fairness', 'grading']);

    await page.click('button:has-text("← Back")');

    // The piece that already has both tags has nothing left to suggest.
    await page.locator('.piece-row', { hasText: "On why I don't grade on a curve" }).click();
    await expect(page.locator('.milkdown-editor [contenteditable="true"]').first()).toBeVisible({ timeout: 10000 });
    const draftOptions = await page.locator('#edit-tags-suggestions option').count();
    expect(draftOptions).toBe(0);
  });
});
