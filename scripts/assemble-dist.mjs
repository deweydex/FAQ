// Runs after `vite build`. Vite already wrote the built app into dist/app/
// (see build.outDir in vite.config.js). This copies the public-root
// placeholder from site/ into dist/, so a single `dist/` directory serves
// both the future public site (at /) and the app (at /app).
import { cp } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.join(root, '..', 'site');
const distDir = path.join(root, '..', 'dist');

await cp(siteDir, distDir, { recursive: true });
console.log('Copied site/ placeholder into dist/');
