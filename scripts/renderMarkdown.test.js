import { describe, it, expect } from 'vitest';
import { createMarkdownRenderer, buildSeeAlsoLinks, buildPostsIndex, renderPostPage } from './renderMarkdown.mjs';

describe('createMarkdownRenderer', () => {
  it('renders GFM tables and strikethrough (markdown-it core)', async () => {
    const render = await createMarkdownRenderer();
    const html = render('~~gone~~\n\n| A | B |\n|---|---|\n| 1 | 2 |\n');
    expect(html).toContain('<s>gone</s>');
    expect(html).toContain('<table>');
  });

  it('renders inline and display math via KaTeX', async () => {
    const render = await createMarkdownRenderer();
    const html = render('$E=mc^2$\n\n$$\\frac{1}{3}$$');
    expect(html).toContain('katex');
    expect(html).toContain('E=mc^2');
  });

  it('renders task lists as real checkboxes, not literal brackets', async () => {
    const render = await createMarkdownRenderer();
    const html = render('- [ ] todo\n- [x] done\n');
    expect(html).toContain('type="checkbox"');
    expect(html).not.toContain('[ ] todo');
  });

  it('highlights known languages and falls back gracefully for unknown ones', async () => {
    const render = await createMarkdownRenderer();
    const known = render('```js\nconst x = 1;\n```\n');
    expect(known).toContain('shiki');

    const unknown = render('```not-a-real-language\nwhatever\n```\n');
    expect(unknown).toContain('whatever');
  });
});

describe('buildSeeAlsoLinks', () => {
  const publishedByPrompt = new Map([
    [24, { slug: 'on-curves', title: 'On curves' }],
    [121, { slug: 'math-anxiety', title: 'Math anxiety' }],
  ]);

  it('resolves numbers to published posts', () => {
    expect(buildSeeAlsoLinks([24, 121], publishedByPrompt)).toEqual([
      { number: 24, slug: 'on-curves', title: 'On curves' },
      { number: 121, slug: 'math-anxiety', title: 'Math anxiety' },
    ]);
  });

  it('drops references to prompts that are not (yet) published', () => {
    expect(buildSeeAlsoLinks([24, 999], publishedByPrompt)).toEqual([
      { number: 24, slug: 'on-curves', title: 'On curves' },
    ]);
  });

  it('coerces string-shaped numbers (frontmatter round-trip) and handles empty input', () => {
    expect(buildSeeAlsoLinks(['24'], publishedByPrompt)).toEqual([
      { number: 24, slug: 'on-curves', title: 'On curves' },
    ]);
    expect(buildSeeAlsoLinks([], publishedByPrompt)).toEqual([]);
    expect(buildSeeAlsoLinks(undefined, publishedByPrompt)).toEqual([]);
  });
});

describe('buildPostsIndex', () => {
  it('sorts newest first and shapes the fields the public site needs', () => {
    const posts = [
      { title: 'Older', date: '2026-01-01T00:00:00Z', slug: 'older', tags: ['a'], category: 'X', prompt: 1, seeAlsoLinks: [] },
      { title: 'Newer', date: '2026-02-01T00:00:00Z', slug: 'newer', tags: [], category: 'Y', prompt: null, seeAlsoLinks: [] },
    ];
    const index = buildPostsIndex(posts);
    expect(index.map((p) => p.slug)).toEqual(['newer', 'older']);
    expect(index[1]).toEqual({
      title: 'Older',
      date: '2026-01-01T00:00:00Z',
      slug: 'older',
      tags: ['a'],
      category: 'X',
      prompt: 1,
      seeAlso: [],
    });
  });
});

describe('renderPostPage', () => {
  it('escapes title/category to avoid breaking out of HTML', () => {
    const html = renderPostPage({
      title: '<script>alert(1)</script>',
      date: '2026-01-01T00:00:00Z',
      category: 'A & B',
      tags: [],
      seeAlsoLinks: [],
      bodyHtml: '<p>body</p>',
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('A &amp; B');
  });
});
