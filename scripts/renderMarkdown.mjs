// Build-time-only markdown rendering for the public site: markdown-it (GFM
// tables/strikethrough are core; task lists need the plugin below) + KaTeX
// (via markdown-it-texmath, matching the plan's $...$/$$...$$ delimiters)
// + Shiki for code highlighting. Runs once per build in Node — the public
// site itself ships none of this as JavaScript.
import MarkdownIt from 'markdown-it';
import texmath from 'markdown-it-texmath';
import taskLists from 'markdown-it-task-lists';
import katex from 'katex';
import { createHighlighter } from 'shiki';

const SHIKI_THEME = 'github-light';
const SHIKI_LANGS = ['javascript', 'typescript', 'python', 'bash', 'json', 'html', 'css', 'markdown', 'jsx', 'tsx'];

// The persistent "always get home easily" link Josh asked for, upper-left
// on every page. A plain constant, not configurable from site-content —
// it's the site's own identity, not editable prose.
const SITE_NAME = "Josh's FAQ";

/** @param {string} relativeRoot '' for the index itself, '../' for anything one directory deep. */
export function siteNav(relativeRoot) {
  return `<header class="site-nav"><a href="${relativeRoot || './'}">${SITE_NAME}</a></header>`;
}

/**
 * Creates a renderer with its Shiki highlighter already loaded (Shiki's
 * highlighter creation is async; codeToHtml itself is synchronous once the
 * requested languages are loaded — that's what lets it plug into
 * markdown-it's synchronous `fence` renderer below without a two-pass hack).
 * @returns {Promise<(body: string) => string>}
 */
export async function createMarkdownRenderer() {
  const highlighter = await createHighlighter({ themes: [SHIKI_THEME], langs: SHIKI_LANGS });
  const loadedLangs = new Set(highlighter.getLoadedLanguages());

  const md = new MarkdownIt({ html: false, linkify: true })
    .use(texmath, { engine: katex, delimiters: 'dollars' })
    .use(taskLists, { enabled: true, label: true });

  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const lang = (token.info || '').trim().split(/\s+/)[0] || 'text';
    const safeLang = loadedLangs.has(lang) ? lang : 'text';
    return highlighter.codeToHtml(token.content, { lang: safeLang, theme: SHIKI_THEME });
  };

  return (body) => md.render(body);
}

/**
 * Resolves a post's see-also prompt numbers to links, but only for prompts
 * that correspond to another *published* post — per the plan, these are
 * "links between published pieces," not links to drafts or unpublished
 * prompts. Unresolvable numbers are dropped rather than rendered as dead
 * links.
 * @param {number[]} seeAlso
 * @param {Map<number, {slug: string, title: string}>} publishedByPrompt
 */
export function buildSeeAlsoLinks(seeAlso, publishedByPrompt) {
  return (seeAlso || [])
    .map((n) => Number(n))
    .filter((n) => !Number.isNaN(n))
    .map((n) => {
      const match = publishedByPrompt.get(n);
      return match ? { number: n, slug: match.slug, title: match.title } : null;
    })
    .filter(Boolean);
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Renders one post's full standalone HTML page. */
export function renderPostPage({ title, date, category, tags, seeAlsoLinks, bodyHtml }) {
  const dateLabel = date ? new Date(date).toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }) : '';
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <script src="../theme.js"></script>
    <link rel="stylesheet" href="../assets/katex/katex.min.css" />
    <link rel="stylesheet" href="../post.css" />
  </head>
  <body>
    ${siteNav('../')}
    <article>
      <p class="meta">
        ${dateLabel}${category ? ` &middot; ${escapeHtml(category)}` : ''}
      </p>
      <h1>${escapeHtml(title)}</h1>
      ${bodyHtml}
      ${
        tags && tags.length
          ? `<p class="tags">${tags.map((t) => `<span class="tag">${escapeHtml(t)}</span>`).join(' ')}</p>`
          : ''
      }
      ${
        seeAlsoLinks && seeAlsoLinks.length
          ? `<p class="see-also">See also: ${seeAlsoLinks
              .map((l) => `<a href="../${l.slug}/">${escapeHtml(l.title)}</a>`)
              .join(', ')}</p>`
          : ''
      }
    </article>
  </body>
</html>
`;
}

/** Renders a simple standalone page (currently just /contact/) — same head
 * boilerplate as a post page (theme, KaTeX, post.css) minus the post-
 * specific meta/tags/see-also, since it's free markdown, not a piece. */
export function renderContentPage({ title, bodyHtml }) {
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${escapeHtml(title)}</title>
    <script src="../theme.js"></script>
    <link rel="stylesheet" href="../assets/katex/katex.min.css" />
    <link rel="stylesheet" href="../post.css" />
  </head>
  <body>
    ${siteNav('../')}
    <article>
      <h1>${escapeHtml(title)}</h1>
      ${bodyHtml}
    </article>
  </body>
</html>
`;
}

/** Builds the posts.json index: title, date, slug, tags, category, prompt
 * number, and resolved see-also links — sorted newest first. */
export function buildPostsIndex(posts) {
  return [...posts]
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''))
    .map((p) => ({
      title: p.title,
      date: p.date,
      slug: p.slug,
      tags: p.tags || [],
      category: p.category || '',
      prompt: p.prompt ?? null,
      seeAlso: p.seeAlsoLinks || [],
    }));
}
