import { defineConfig } from 'vitest/config';

// Run the in-memory PostgreSQL checks separately with `npm run test:db`.
export default defineConfig({
  test: {
    environment: 'node',
    testTimeout: 20000,
    include: ['tests/unit/**/*.test.js'],
  },
});
