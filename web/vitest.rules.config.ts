import { defineConfig } from 'vitest/config';

// Tests des règles Firestore : nécessitent l'émulateur (npm run test:rules).
export default defineConfig({
  test: { include: ['rules-tests/**/*.test.ts'], environment: 'node', globals: true, testTimeout: 30000 },
});
