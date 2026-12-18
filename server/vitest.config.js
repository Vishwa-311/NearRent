import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    // Values the app needs at import time; tests never touch the real database.
    env: {
      NODE_ENV: 'test',
      JWT_SECRET: 'test-secret-at-least-32-characters-long',
      MONGO_URI: 'mongodb://set-by-tests',
    },
    setupFiles: ['./tests/setup.js'],
    // Each file starts its own in-memory MongoDB; run files one at a time to keep it simple.
    fileParallelism: false,
    hookTimeout: 120000, // first run downloads the MongoDB binary
  },
});
