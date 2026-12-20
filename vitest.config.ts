import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'edge-runtime',
    // CI runners are small and run the test files in parallel, so a test that
    // takes milliseconds locally can be starved past the 5s default (#796).
    testTimeout: process.env.CI ? 30_000 : 5_000,
    include: ['convex/**/*.test.ts', 'lib/**/*.test.ts'],
    server: { deps: { inline: ['convex-test'] } },
  },
});
