import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

// API tests against the dedicated _test database (constitution §V). Files run serially because
// they share one database that is truncated between files.
export default defineConfig({
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    include: ['test/api/**/*.api.spec.ts'],
    fileParallelism: false,
    testTimeout: 20000,
  },
});
