import { config } from '../config.js';
import { getFile, createFile, updateFile, deleteFile } from './github.js';
import { stringifyFrontmatter } from './frontmatter.js';
import { fetchPromptDeck } from './promptDeck.js';
import { savePiece, slugFromPath, nowIso } from './pieces.js';

// Phase 4: the public-repo half of publishing. Private pieces stay the sole
// source of truth (per the plan); this only ever writes a rendered-ready
// copy into posts/ in the public repo, and records where it went in the
// private piece's own frontmatter.
const PUBLIC_REPO = `${config.GITHUB_OWNER}/${config.PUBLIC_REPO}`;
const POSTS_DIR = 'posts';

function publicPathFor(slug) {
  return `${POSTS_DIR}/${slug}.md`;
}

/**
 * Looks up a prompt's category and see-also numbers from the deck, for
 * posts.json's build-time render (see scripts/renderMarkdown.mjs) — the
 * public repo's own build has no access to the private deck, so this has
 * to be captured into the public copy's frontmatter at publish time, not
 * derived later. A deck hiccup shouldn't block publishing the words
 * themselves, so failures here are swallowed, not surfaced.
 */
async function lookupPromptMeta(promptNumber) {
  if (promptNumber == null) return {};
  try {
    const deck = await fetchPromptDeck();
    const entry = deck.find((p) => p.number === promptNumber);
    return entry ? { category: entry.category, seeAlso: entry.seeAlso } : {};
  } catch {
    return {};
  }
}

/**
 * Publishes a piece: writes/overwrites its copy in the public repo's
 * posts/, then flips the private piece to status: published and records
 * published_path. The slug is frozen at first publish (plan: "Published
 * URLs never move") — re-publishing after a title change overwrites the
 * same public path rather than renaming it.
 */
export async function publishPiece(piece) {
  const publishedSlug = piece.data.published_path || slugFromPath(piece.path);
  const publicPath = publicPathFor(publishedSlug);
  const { category, seeAlso } = await lookupPromptMeta(piece.data.prompt);

  const publicData = {
    title: piece.data.title,
    date: nowIso(),
    slug: publishedSlug,
    tags: piece.data.tags || [],
    ...(piece.data.prompt != null ? { prompt: piece.data.prompt } : {}),
    ...(category ? { category } : {}),
    ...(seeAlso && seeAlso.length ? { seeAlso } : {}),
  };
  const content = stringifyFrontmatter(publicData, piece.body);
  const message = `publish: ${piece.data.title}`;

  const existing = await getFile(PUBLIC_REPO, publicPath);
  if (existing) {
    await updateFile(PUBLIC_REPO, publicPath, content, message, existing.sha);
  } else {
    await createFile(PUBLIC_REPO, publicPath, content, message);
  }

  return savePiece(
    piece.path,
    piece.sha,
    { ...piece.data, status: 'published', published_path: publishedSlug },
    piece.body,
    message
  );
}

/** Deletes the public copy and flips the private piece back to draft.
 * published_path is left in place — a later re-publish reuses the same
 * slug rather than minting a new one, same "URLs never move" guarantee. */
export async function unpublishPiece(piece) {
  const publishedSlug = piece.data.published_path || slugFromPath(piece.path);
  const publicPath = publicPathFor(publishedSlug);
  const message = `unpublish: ${piece.data.title}`;

  const existing = await getFile(PUBLIC_REPO, publicPath);
  if (existing) {
    await deleteFile(PUBLIC_REPO, publicPath, existing.sha, message);
  }

  return savePiece(piece.path, piece.sha, { ...piece.data, status: 'draft' }, piece.body, message);
}
