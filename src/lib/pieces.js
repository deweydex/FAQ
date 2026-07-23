import { config } from '../config.js';
import { listDir, getFile, createFile, updateFile, deleteFile } from './github.js';
import { parseFrontmatter, stringifyFrontmatter } from './frontmatter.js';
import { slugify, uniqueSlug } from './slug.js';

const REPO = `${config.GITHUB_OWNER}/${config.CONTENT_REPO}`;
const DIR = config.CONTENT_DIR;

export function nowIso() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function pathFor(slug) {
  return `${DIR}/${slug}.md`;
}

/** The slug is just the piece's filename, minus content/ and .md — this is
 * also the slug frozen at first publish (see publish.js's slug permanence). */
export function slugFromPath(path) {
  return path.slice(DIR.length + 1).replace(/\.md$/, '');
}

/**
 * Lists every piece in the content repo with enough frontmatter to render
 * the home screen. This is one list call plus one read per file — fine at
 * the scale of a single-user corpus, called out in DECISIONS.md as a spot
 * to revisit (e.g. a generated index) if the list ever gets slow.
 */
export async function listPieces() {
  const entries = await listDir(REPO, DIR);
  const mdFiles = entries.filter((e) => e.type === 'file' && e.name.endsWith('.md'));

  const pieces = await Promise.all(
    mdFiles.map(async (entry) => {
      const file = await getFile(REPO, entry.path);
      const { data } = parseFrontmatter(file.content);
      return {
        path: entry.path,
        sha: file.sha,
        slug: entry.name.replace(/\.md$/, ''),
        title: data.title ?? '(untitled)',
        status: data.status ?? 'draft',
        tags: data.tags ?? [],
        prompt: data.prompt,
        created: data.created,
        updated: data.updated,
      };
    })
  );

  pieces.sort((a, b) => (b.updated || '').localeCompare(a.updated || ''));
  return pieces;
}

/** Reads one piece's full data and body for the editor. */
export async function loadPiece(path) {
  const file = await getFile(REPO, path);
  if (!file) return null;
  const { data, body } = parseFrontmatter(file.content);
  return { path, sha: file.sha, data, body };
}

/**
 * Creates a new draft piece from a title, returning its path/sha/data/body
 * so the editor can open straight into it. Pass `promptNumber` when the
 * piece starts from a session prompt (Phase 3) — it's recorded in
 * frontmatter per the plan's schema, and used to derive answered/unanswered
 * prompt tracking (see session.js's computeAnsweredNumbers) rather than
 * tracking that separately.
 */
export async function createPiece(title, { promptNumber } = {}) {
  const entries = await listDir(REPO, DIR);
  const existingSlugs = entries
    .filter((e) => e.type === 'file' && e.name.endsWith('.md'))
    .map((e) => e.name.replace(/\.md$/, ''));

  const slug = uniqueSlug(slugify(title), existingSlugs);
  const path = pathFor(slug);
  const timestamp = nowIso();
  const data = {
    title: title || '(untitled)',
    status: 'draft',
    ...(promptNumber != null ? { prompt: promptNumber } : {}),
    tags: [],
    created: timestamp,
    updated: timestamp,
  };
  const content = stringifyFrontmatter(data, '');
  const message =
    promptNumber != null
      ? `draft: ${title || '(untitled)'} (session, prompt #${promptNumber})`
      : `draft: new piece "${title || '(untitled)'}"`;
  const result = await createFile(REPO, path, content, message);
  return { path, sha: result.content.sha, data, body: '' };
}

/**
 * Saves an edit to an existing piece. Bumps `updated`, re-serializes
 * frontmatter + body, and commits. Throws ConflictError (from github.js) if
 * the sha is stale — the caller is expected to handle that, not this
 * function, since resolving a conflict is a UI decision.
 */
export async function savePiece(path, sha, data, body, commitMessage) {
  const nextData = { ...data, updated: nowIso() };
  const content = stringifyFrontmatter(nextData, body);
  const message = commitMessage || `draft: update ${nextData.title}`;
  const result = await updateFile(REPO, path, content, message, sha);
  return { path, sha: result.content.sha, data: nextData, body };
}

export async function deletePiece(path, sha, title) {
  await deleteFile(REPO, path, sha, `delete: ${title}`);
}

/**
 * Duplicates a piece: same title/tags/body, a fresh slug (the plan's "-2"
 * suffix convention, reused via uniqueSlug), status forced to draft, and new
 * created/updated timestamps — it's a new file in git, not a copy of history.
 */
export async function duplicatePiece(path, data, body) {
  const entries = await listDir(REPO, DIR);
  const existingSlugs = entries
    .filter((e) => e.type === 'file' && e.name.endsWith('.md'))
    .map((e) => e.name.replace(/\.md$/, ''));

  const slug = uniqueSlug(slugFromPath(path), existingSlugs);
  const newPath = pathFor(slug);
  const timestamp = nowIso();
  const nextData = { ...data, status: 'draft', created: timestamp, updated: timestamp };
  const content = stringifyFrontmatter(nextData, body);
  const result = await createFile(REPO, newPath, content, `draft: duplicate "${data.title}"`);
  return { path: newPath, sha: result.content.sha, data: nextData, body };
}
