import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

// Each run gets a fresh, empty data folder.
const dataDir = mkdtempSync(join(tmpdir(), 'load-e2e-'));

export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['**/*.e2e-spec.ts'],
    env: { DATA_DIR: dataDir, WEB_DIR: dataDir, JWT_SECRET: 'test-secret' },
    testTimeout: 30_000,
  },
});
