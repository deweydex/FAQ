import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { createMarkdownRenderer, buildSeeAlsoLinks, buildPostsIndex, renderPostPage, renderContentPage, siteNav } from './renderMarkdown.mjs';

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

  // GitHub Pages project sites (deweydex.github.io/FAQ/) serve under a
  // repo-name subpath, not the domain root — a domain-root-absolute
  // reference like href="/post.css" resolves to deweydex.github.io/post.css
  // and 404s. Every post page lives one directory deep (/<slug>/), so its
  // references must be relative ("../post.css"), never root-absolute. This
  // regression-tests a real bug found by checking the live deployed site,
  // not by local dev/E2E serving (which serves dist/ at localhost's own
  // root, masking exactly this class of bug) — see DECISIONS.md.
  it('never references site assets or links with a domain-root-absolute path', () => {
    const html = renderPostPage({
      title: 'A piece',
      date: '2026-01-01T00:00:00Z',
      category: 'Cat',
      tags: ['a'],
      seeAlsoLinks: [{ number: 1, slug: 'other-piece', title: 'Other' }],
      bodyHtml: '<p>body</p>',
    });
    expect(html).not.toMatch(/(?:href|src)="\/(?!\/)/);
    expect(html).toContain('href="../"');
    expect(html).toContain('src="../theme.js"');
    expect(html).toContain('href="../post.css"');
    expect(html).toContain('href="../assets/katex/katex.min.css"');
    expect(html).toContain('href="../other-piece/"');
  });
});

describe('site/index.html', () => {
  it('never references its own assets or posts.json with a domain-root-absolute path', () => {
    const root = path.dirname(fileURLToPath(import.meta.url));
    const html = readFileSync(path.join(root, '..', 'site', 'index.html'), 'utf-8');
    expect(html).not.toMatch(/(?:href|src)="\/(?!\/)/);
    expect(html).not.toMatch(/fetch\('\/(?!\/)/);
    expect(html).toContain("fetch('./posts.json')");
  });

  it('has the site-nav home link and the HOME_INTRO placeholder render-posts.mjs replaces', () => {
    const root = path.dirname(fileURLToPath(import.meta.url));
    const html = readFileSync(path.join(root, '..', 'site', 'index.html'), 'utf-8');
    expect(html).toContain('<header class="site-nav"><a href="./">');
    expect(html).toContain('<!-- HOME_INTRO -->');
  });
});

describe('siteNav', () => {
  it('links home relatively, never with a domain-root-absolute path', () => {
    expect(siteNav('../')).toBe('<header class="site-nav"><a href="../">Josh\'s FAQ</a></header>');
    expect(siteNav('')).toContain('href="./"');
  });
});

describe('renderContentPage', () => {
  it('renders a simple page with the site nav and no domain-root-absolute paths', () => {
    const html = renderContentPage({ title: 'Contact', bodyHtml: '<p>Reach me at <a href="mailto:x@y.com">x@y.com</a></p>' });
    expect(html).not.toMatch(/(?:href|src)="\/(?!\/)/);
    expect(html).toContain('<title>Contact</title>');
    expect(html).toContain('src="../theme.js"');
    expect(html).toContain('href="../post.css"');
    expect(html).toContain("Josh's FAQ");
    expect(html).toContain('mailto:x@y.com');
  });

  it('escapes the title to avoid breaking out of HTML', () => {
    const html = renderContentPage({ title: '<script>alert(1)</script>', bodyHtml: '<p>body</p>' });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
