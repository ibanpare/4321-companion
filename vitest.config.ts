import { defineConfig } from 'vitest/config';

// Vitest runs unit + integration tests. Playwright owns tests/e2e/ — exclude
// it here so vitest doesn't try to run Playwright specs in jsdom.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    exclude: ['node_modules/**', 'dist/**', 'tests/e2e/**'],
  },
});
