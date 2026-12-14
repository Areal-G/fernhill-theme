import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Rendering a whole page takes about half a second, but it can pass 5 s when every core is busy.
    testTimeout: 20_000,
  },
});
