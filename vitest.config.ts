import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/{unit,property,conformance}/**/*.test.ts'], environment: 'node', maxWorkers: 4 },
});
