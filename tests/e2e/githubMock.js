// A stateful, in-memory fake of the GitHub contents API used by the E2E
// suite. Real enough to run realistic multi-step flows (create a piece,
// see it listed, edit it, publish it, check the public repo, unpublish)
// against actual SHA-conflict semantics, rather than one-shot response
// sequences that only work for a single fixed script.
export function installGithubMock(page, { contentRepo = {}, publicRepo = {} } = {}) {
  const repos = {
    'deweydex/writing-content': { ...contentRepo },
    'deweydex/FAQ': { ...publicRepo },
  };
  let shaCounter = 1000;

  function toBase64(s) {
    return Buffer.from(s, 'utf-8').toString('base64');
  }
  function fromBase64(s) {
    return Buffer.from(s, 'base64').toString('utf-8');
  }

  const routePromise = page.route('https://api.github.com/**', async (route) => {
    const req = route.request();
    const method = req.method();
    const url = new URL(req.url());
    const pathname = url.pathname;

    const repoOnly = pathname.match(/^\/repos\/([^/]+)\/([^/]+)$/);
    if (repoOnly && method === 'GET') {
      const repoKey = `${repoOnly[1]}/${repoOnly[2]}`;
      if (!(repoKey in repos)) {
        return route.fulfill({ status: 404, body: JSON.stringify({ message: 'Not Found' }) });
      }
      return route.fulfill({ status: 200, body: JSON.stringify({ full_name: repoKey }) });
    }

    const contents = pathname.match(/^\/repos\/([^/]+)\/([^/]+)\/contents\/(.+)$/);
    if (!contents) {
      return route.fulfill({ status: 404, body: JSON.stringify({ message: 'unhandled by mock: ' + pathname }) });
    }

    const repoKey = `${contents[1]}/${contents[2]}`;
    const filePath = decodeURIComponent(contents[3]);
    const store = repos[repoKey] || (repos[repoKey] = {});

    if (method === 'GET') {
      const file = store[filePath];
      if (file) {
        return route.fulfill({
          status: 200,
          body: JSON.stringify({ path: filePath, sha: file.sha, content: toBase64(file.content) }),
        });
      }
      const prefix = filePath.endsWith('/') ? filePath : `${filePath}/`;
      const entries = Object.keys(store)
        .filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
        .map((p) => ({ name: p.slice(prefix.length), path: p, type: 'file', sha: store[p].sha }));
      if (entries.length > 0) return route.fulfill({ status: 200, body: JSON.stringify(entries) });
      return route.fulfill({ status: 404, body: JSON.stringify({ message: 'Not Found' }) });
    }

    if (method === 'PUT') {
      const body = JSON.parse(req.postData() || '{}');
      const existing = store[filePath];
      if (existing && body.sha && body.sha !== existing.sha) {
        return route.fulfill({ status: 409, body: JSON.stringify({ message: 'sha mismatch' }) });
      }
      if (existing && !body.sha) {
        return route.fulfill({ status: 422, body: JSON.stringify({ message: 'already exists' }) });
      }
      const sha = `sha-${shaCounter++}`;
      store[filePath] = { content: fromBase64(body.content), sha };
      return route.fulfill({ status: existing ? 200 : 201, body: JSON.stringify({ content: { sha } }) });
    }

    if (method === 'DELETE') {
      const body = JSON.parse(req.postData() || '{}');
      const existing = store[filePath];
      if (!existing) return route.fulfill({ status: 404, body: JSON.stringify({ message: 'Not Found' }) });
      if (body.sha !== existing.sha) {
        return route.fulfill({ status: 409, body: JSON.stringify({ message: 'sha mismatch' }) });
      }
      delete store[filePath];
      return route.fulfill({ status: 200, body: JSON.stringify({}) });
    }

    return route.fulfill({ status: 404, body: JSON.stringify({ message: 'unhandled method' }) });
  });

  // The test itself runs in the same Node process as this route handler
  // (Playwright intercepts at the driver level, not across a process
  // boundary), so handing back the live store lets tests assert on repo
  // state directly (e.g. "did posts/<slug>.md actually get written?")
  // instead of only inferring it from the UI.
  return { ready: routePromise, repos };
}

/** Seeds localStorage with a token before the app's first load, matching
 * how storage.js keys things — bypasses needing a real token/PAT. */
export async function seedToken(page) {
  await page.goto('/app/');
  await page.evaluate(() => localStorage.setItem('wa_token', 'fake-token-for-e2e'));
  await page.reload();
}
