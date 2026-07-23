// A minimal static file server for dist/ — used by the Playwright E2E
// suite (playwright.config.js) and handy for a manual local check of a
// production build. Not `serve` or similar: this only ever needs to serve
// static files with the right content-type, which is small enough to not
// need a dependency (same call as the hand-rolled CSV parser and
// frontmatter parser elsewhere in this repo).
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const port = Number(process.env.PORT) || 4173;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.svg': 'image/svg+xml',
};

async function resolveFile(urlPath) {
  const clean = urlPath.split('?')[0];
  const candidates = clean.endsWith('/')
    ? [path.join(root, clean, 'index.html')]
    : [path.join(root, clean), path.join(root, clean, 'index.html')];
  for (const candidate of candidates) {
    try {
      const st = await stat(candidate);
      if (st.isFile()) return candidate;
    } catch {
      // try the next candidate
    }
  }
  return null;
}

const server = createServer(async (req, res) => {
  const file = await resolveFile(decodeURIComponent(req.url));
  if (!file) {
    res.writeHead(404);
    res.end('Not found');
    return;
  }
  const body = await readFile(file);
  res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
  res.end(body);
});

server.listen(port, () => {
  console.log(`Serving dist/ at http://localhost:${port}`);
});
