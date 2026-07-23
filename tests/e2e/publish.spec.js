import { test, expect } from '@playwright/test';
import { installGithubMock, seedToken } from './githubMock.js';

const PIECE = `---
title: "On grading curves"
status: draft
prompt: 24
tags: [grading]
created: 2026-01-01T00:00:00Z
updated: 2026-01-01T00:00:00Z
---
Curving assumes a false thing about class size.
`;

const CSV = [
  '#,Category,Question / Topic,Keywords / Tags,References to Other Questions,Explanation of Connections,References to Outside Works / Authors',
  '24,Assessment,On grading curves,grading,,,',
].join('\n');

test('publish writes posts/<slug>.md to the public repo, then unpublish removes it', async ({ page }) => {
  const mock = installGithubMock(page, {
    contentRepo: {
      'content/on-grading-curves.md': { content: PIECE, sha: 'piece-sha' },
      'faq-chart.csv': { content: CSV, sha: 'csv-sha' },
    },
  });
  await seedToken(page);

  await page.click('.piece-row');
  await expect(page.locator('.milkdown-editor')).toContainText('Curving assumes');

  await page.click('button:has-text("Publish")');
  await expect(page.locator('.status-pill.published')).toBeVisible();
  await expect(page.getByText('/on-grading-curves/')).toBeVisible();

  const publicFile = mock.repos['deweydex/FAQ']['posts/on-grading-curves.md'];
  expect(publicFile).toBeTruthy();
  expect(publicFile.content).toContain('category: Assessment');
  expect(publicFile.content).toContain('Curving assumes a false thing');

  await page.click('button:has-text("Unpublish")');
  await expect(page.locator('.status-pill.draft')).toBeVisible();
  expect(mock.repos['deweydex/FAQ']['posts/on-grading-curves.md']).toBeUndefined();
});
