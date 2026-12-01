import { defineConfig } from 'vitest/config';

// API tests against the dedicated _test database (constitution §V). Files run serially because
// they share one database that is truncated at the start of each file.
export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['test/api/**/*.api.spec.ts'],
    setupFiles: ['./test/api/support/env.setup.ts'],
    globalSetup: ['./test/api/support/global-setup.ts'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
