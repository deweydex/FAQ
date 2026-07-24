import { config } from '../config.js';
import { getFile, createFile, updateFile } from './github.js';

const REPO = `${config.GITHUB_OWNER}/${config.PUBLIC_REPO}`;

// The public-site prose Josh asked to be able to edit in-app: a free-
// markdown intro at the top of the public index, and a free-markdown
// contact page. Lives in the public repo (it's public content, not
// private like pieces/the prompt deck), rendered at build time by
// scripts/render-posts.mjs alongside posts/ — see DECISIONS.md. Both
// files are optional: a fresh clone with neither yet just renders without
// them (no intro block, no /contact/ page) rather than erroring.
export const SITE_CONTENT_PATHS = {
  homeIntro: 'site-content/home-intro.md',
  contact: 'site-content/contact.md',
};

/** @returns {Promise<{body: string, sha: string|null}>} sha is null when
 * the file doesn't exist yet — the first Save creates it. */
export async function getSiteContent(key) {
  const file = await getFile(REPO, SITE_CONTENT_PATHS[key]);
  return file ? { body: file.content, sha: file.sha } : { body: '', sha: null };
}

/** @returns {Promise<string>} the new sha, for the next save's conflict check. */
export async function saveSiteContent(key, body, sha) {
  const path = SITE_CONTENT_PATHS[key];
  const message = `site content: update ${key}`;
  if (sha) {
    const result = await updateFile(REPO, path, body, message, sha);
    return result.content.sha;
  }
  const result = await createFile(REPO, path, body, message);
  return result.content.sha;
}
