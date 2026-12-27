import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // The physics tests fly thousands of jumps. A busy computer must not make them fail.
    testTimeout: 20_000,
    maxWorkers: '50%',
  },
});
