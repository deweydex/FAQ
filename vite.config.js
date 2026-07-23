import { defineConfig } from 'vite';
import preact from '@preact/preset-vite';

// Base is relative rather than an absolute '/app/' path. GitHub Pages project
// sites serve at /<repo-name>/, and the repo name is still a placeholder
// (see src/config.js), so a relative base keeps the build portable without
// hardcoding a path we'd have to remember to fix later. See DECISIONS.md.
export default defineConfig({
  plugins: [preact()],
  base: './',
  build: {
    outDir: 'dist/app',
    emptyOutDir: true,
  },
  test: {
    // tests/e2e/ is Playwright's suite (playwright.config.js), which vitest
    // would otherwise also try to collect — the two runners' `test()`
    // globals conflict if both look at the same files.
    exclude: ['**/node_modules/**', '**/dist/**', '**/.git/**', 'tests/e2e/**'],
  },
});
