import { defineConfig } from 'vitest/config';

// Unit tests only: pure domain rules beside the code (*.spec.ts). API tests live in test/api.
export default defineConfig({
  test: {
    globals: true,
    root: './',
    include: ['src/**/*.spec.ts'],
  },
});
