import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts so tests don't load the extension build plugin.
export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    hookTimeout: 120_000,
    testTimeout: 30_000,
  },
});
