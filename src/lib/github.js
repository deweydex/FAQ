import { getToken, setTokenExpiry } from './storage.js';

const API_BASE = 'https://api.github.com';

export class GitHubError extends Error {
  constructor(message, status, body) {
    super(message);
    this.name = 'GitHubError';
    this.status = status;
    this.body = body;
  }
}

// Thrown by updateFile when the sha we sent no longer matches the file on
// GitHub — someone else (or another device) wrote to it since we last read
// it. Carries the remote copy so the caller can show both versions instead
// of silently overwriting one.
export class ConflictError extends Error {
  constructor(remote) {
    super('The file changed on GitHub since it was last loaded here.');
    this.name = 'ConflictError';
    this.remote = remote;
  }
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  let binary = '';
  bytes.forEach((b) => {
    binary += String.fromCharCode(b);
  });
  return btoa(binary);
}

function base64ToUtf8(b64) {
  const binary = atob(b64.replace(/\n/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

async function request(path, options = {}) {
  const token = getToken();
  if (!token) {
    throw new GitHubError('No token stored. Paste a token on the entry screen first.', 401);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  });

  // Fine-grained PATs report their expiration on every response; capture it
  // once here so the settings screen can show it without a dedicated call.
  const expiry = res.headers.get('github-authentication-token-expiration');
  if (expiry) setTokenExpiry(expiry);

  return res;
}

/**
 * Fetches repo metadata. Used to validate a token against a repo directly —
 * unlike listDir, a 404 here is unambiguous (repo doesn't exist, or the
 * token can't see it), so it's the right call for the token entry screen.
 */
export async function getRepoInfo(repo) {
  const res = await request(`/repos/${repo}`);
  if (res.status === 404) {
    throw new GitHubError(`"${repo}" wasn't found, or this token can't see it.`, 404);
  }
  if (!res.ok) {
    throw new GitHubError(`Couldn't reach ${repo}.`, res.status, await res.text());
  }
  return res.json();
}

/**
 * Lists the entries of a directory in a repo. Returns [] if the directory
 * doesn't exist yet (e.g. a brand new content repo with no content/ dir) —
 * that's a normal, expected state, not an error.
 */
export async function listDir(repo, dirPath) {
  const res = await request(`/repos/${repo}/contents/${encodeURIComponent(dirPath)}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new GitHubError(`Failed to list ${dirPath}`, res.status, await res.text());
  const json = await res.json();
  return Array.isArray(json) ? json : [json];
}

/**
 * Reads one file. Returns null if it doesn't exist. Otherwise returns
 * { content, sha, path } with content already decoded from base64.
 */
export async function getFile(repo, filePath) {
  const res = await request(`/repos/${repo}/contents/${encodeURIComponent(filePath)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new GitHubError(`Failed to read ${filePath}`, res.status, await res.text());
  const json = await res.json();
  return {
    path: json.path,
    sha: json.sha,
    content: base64ToUtf8(json.content),
  };
}

/**
 * Creates a new file. Fails naturally (422) if something already exists at
 * that path, since no sha is supplied — the API itself is the collision
 * guard here, so the caller doesn't need to pre-check existence.
 */
export async function createFile(repo, filePath, content, message) {
  const res = await request(`/repos/${repo}/contents/${encodeURIComponent(filePath)}`, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      content: utf8ToBase64(content),
    }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    if (res.status === 422) {
      throw new GitHubError(`A file already exists at ${filePath}.`, res.status, body);
    }
    throw new GitHubError(`Failed to create ${filePath}`, res.status, body);
  }
  return res.json();
}

/**
 * Updates a file. Requires the sha the caller last read. If GitHub reports
 * a mismatch (the file moved on since), throws ConflictError carrying the
 * current remote copy rather than retrying with --force behavior.
 */
export async function updateFile(repo, filePath, content, message, sha) {
  const res = await request(`/repos/${repo}/contents/${encodeURIComponent(filePath)}`, {
    method: 'PUT',
    body: JSON.stringify({
      message,
      content: utf8ToBase64(content),
      sha,
    }),
  });

  if (res.status === 409 || res.status === 422) {
    const remote = await getFile(repo, filePath);
    throw new ConflictError(remote);
  }
  if (!res.ok) {
    throw new GitHubError(`Failed to update ${filePath}`, res.status, await res.text());
  }
  return res.json();
}

/**
 * Lists commits that touched a single file, newest first — this is the
 * per-piece history view from the plan's Phase 5 (git already gives us
 * version history for free; this is just surfacing it). Returns a plain
 * array of { sha, message, date, url }, trimmed to what the UI needs.
 */
export async function listCommits(repo, filePath, { perPage = 20 } = {}) {
  const res = await request(
    `/repos/${repo}/commits?path=${encodeURIComponent(filePath)}&per_page=${perPage}`
  );
  if (res.status === 404 || res.status === 409) return []; // empty repo, or path never committed
  if (!res.ok) throw new GitHubError(`Failed to list history for ${filePath}`, res.status, await res.text());
  const json = await res.json();
  return json.map((c) => ({
    sha: c.sha,
    message: c.commit.message,
    date: c.commit.author?.date || c.commit.committer?.date,
    url: c.html_url,
  }));
}

export async function deleteFile(repo, filePath, sha, message) {
  const res = await request(`/repos/${repo}/contents/${encodeURIComponent(filePath)}`, {
    method: 'DELETE',
    body: JSON.stringify({ message, sha }),
  });
  if (res.status === 409 || res.status === 422) {
    const remote = await getFile(repo, filePath);
    throw new ConflictError(remote);
  }
  if (!res.ok) {
    throw new GitHubError(`Failed to delete ${filePath}`, res.status, await res.text());
  }
  return true;
}
