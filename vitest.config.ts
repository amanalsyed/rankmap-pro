import { defineConfig } from 'vitest/config';

// Separate from vite.config.ts so tests don't load the extension build plugin.
export default defineConfig({
  test: {
    hookTimeout: 120_000,
    projects: [
      { extends: true, test: { name: 'unit', include: ['tests/unit/**/*.test.ts'] } },
      { extends: true, test: { name: 'backend', include: ['tests/backend/**/*.test.ts'], testTimeout: 30_000 } },
      { extends: true, test: { name: 'website', include: ['tests/website/**/*.test.ts'], testTimeout: 60_000 } },
      {
        extends: true,
        test: {
          name: 'e2e',
          include: ['tests/e2e/**/*.test.ts'],
          globalSetup: 'tests/e2e/global-setup.ts',
          testTimeout: 60_000,
          maxWorkers: 3, // each file runs its own browser and database
          minWorkers: 1,
        },
      },
    ],
  },
});
