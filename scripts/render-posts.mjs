// Runs after vite build + assemble-dist.mjs. Reads posts/*.md (committed to
// this repo by the app's Publish action — see src/lib/pieces.js), renders
// each to a standalone HTML page, and emits dist/posts.json for the public
// site's realtime filter bar. Both renderers (this one and the editor) are
// meant to agree on the markdown flavor — see writing-app-plan.md's
// "round-trip fidelity" section and DECISIONS.md for where that's been
// checked.
import { mkdir, readdir, readFile, writeFile, cp } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { parseFrontmatter } from '../src/lib/frontmatter.js';
import { createMarkdownRenderer, buildSeeAlsoLinks, renderPostPage, renderContentPage, buildPostsIndex } from './renderMarkdown.mjs';

const root = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.join(root, '..');
const postsDir = path.join(repoRoot, 'posts');
const distDir = path.join(repoRoot, 'dist');
const siteContentDir = path.join(repoRoot, 'site-content');

// Free-markdown site prose Josh edits from the app's Settings screen (see
// src/lib/siteContent.js) — both optional, so a repo without either yet
// just renders without an intro block / without a /contact/ page, rather
// than failing the build.
async function renderSiteContent(render) {
  const homeIntroPath = path.join(siteContentDir, 'home-intro.md');
  if (existsSync(homeIntroPath)) {
    const intro = await readFile(homeIntroPath, 'utf-8');
    const indexPath = path.join(distDir, 'index.html');
    const html = await readFile(indexPath, 'utf-8');
    await writeFile(indexPath, html.replace('<!-- HOME_INTRO -->', `<div id="intro">${render(intro)}</div>`));
  }

  const contactPath = path.join(siteContentDir, 'contact.md');
  if (existsSync(contactPath)) {
    const contact = await readFile(contactPath, 'utf-8');
    const outDir = path.join(distDir, 'contact');
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, 'index.html'), renderContentPage({ title: 'Contact', bodyHtml: render(contact) }));
  }
}

// Same self-hosted-fonts principle as KaTeX below, for the body fonts
// site/post.css imports (see DECISIONS.md, Phase 5). Only the weight CSS
// files post.css actually @imports are copied, plus only the specific font
// files they reference — not each package's full files/ directory, which
// also carries cyrillic/greek/vietnamese subsets and every other weight
// (~7.5MB combined) this site never uses.
const FONT_PACKAGES = {
  'source-serif-4': ['400.css', '400-italic.css', '700.css'],
  inter: ['400.css', '400-italic.css', '700.css'],
};

async function copyFonts(distDir, repoRoot) {
  for (const [pkg, weightFiles] of Object.entries(FONT_PACKAGES)) {
    const pkgDir = path.join(repoRoot, 'node_modules', '@fontsource', pkg);
    const outDir = path.join(distDir, 'assets', 'fonts', pkg);
    await mkdir(outDir, { recursive: true });

    const referencedFiles = new Set();
    for (const weightFile of weightFiles) {
      const css = await readFile(path.join(pkgDir, weightFile), 'utf-8');
      await writeFile(path.join(outDir, weightFile), css);
      for (const m of css.matchAll(/url\(\.\/files\/([^)]+)\)/g)) referencedFiles.add(m[1]);
    }

    await mkdir(path.join(outDir, 'files'), { recursive: true });
    for (const file of referencedFiles) {
      await cp(path.join(pkgDir, 'files', file), path.join(outDir, 'files', file));
    }
  }
}

async function loadPosts() {
  if (!existsSync(postsDir)) return [];
  const files = (await readdir(postsDir)).filter((f) => f.endsWith('.md'));
  const posts = [];
  for (const file of files) {
    const raw = await readFile(path.join(postsDir, file), 'utf-8');
    const { data, body } = parseFrontmatter(raw);
    posts.push({
      slug: data.slug || file.replace(/\.md$/, ''),
      title: data.title || '(untitled)',
      date: data.date || '',
      tags: data.tags || [],
      category: data.category || '',
      prompt: data.prompt ?? null,
      seeAlso: data.seeAlso || [],
      body,
    });
  }
  return posts;
}

async function main() {
  const posts = await loadPosts();
  console.log(`Rendering ${posts.length} published post(s)...`);

  const publishedByPrompt = new Map();
  for (const p of posts) {
    if (p.prompt != null) publishedByPrompt.set(Number(p.prompt), { slug: p.slug, title: p.title });
  }

  const render = await createMarkdownRenderer();

  // Self-host KaTeX's CSS + fonts rather than fetching from a CDN, same
  // principle as the editor side (see Phase 2 DECISIONS.md).
  const katexDir = path.join(repoRoot, 'node_modules', 'katex', 'dist');
  await mkdir(path.join(distDir, 'assets', 'katex'), { recursive: true });
  await cp(path.join(katexDir, 'katex.min.css'), path.join(distDir, 'assets', 'katex', 'katex.min.css'));
  await cp(path.join(katexDir, 'fonts'), path.join(distDir, 'assets', 'katex', 'fonts'), { recursive: true });

  await copyFonts(distDir, repoRoot);

  for (const post of posts) {
    const bodyHtml = render(post.body);
    const seeAlsoLinks = buildSeeAlsoLinks(post.seeAlso, publishedByPrompt);
    const html = renderPostPage({ ...post, seeAlsoLinks, bodyHtml });
    const outDir = path.join(distDir, post.slug);
    await mkdir(outDir, { recursive: true });
    await writeFile(path.join(outDir, 'index.html'), html);
  }

  const index = posts.map((p) => ({
    ...p,
    seeAlsoLinks: buildSeeAlsoLinks(p.seeAlso, publishedByPrompt),
  }));
  await writeFile(path.join(distDir, 'posts.json'), JSON.stringify(buildPostsIndex(index), null, 2));

  await renderSiteContent(render);

  console.log(`Wrote ${posts.length} page(s) and posts.json.`);
}

await main();
