import { availableParallelism } from 'node:os';
import { defineConfig } from 'vitest/config';

/* Tests with the real aircraft of an installed game: `WAR_THUNDER="…/War Thunder" npm run test:game`. They only read it. */
const shares = Math.max(1, Math.min(8, availableParallelism() - 2));

export default defineConfig({
  test: {
    maxWorkers: shares,
    projects: Array.from({ length: shares }, (_, i) => ({
      test: { name: `share ${i + 1}`, include: i ? ['packages/game-files/test/game/every.game.ts'] : ['packages/game-files/test/game/*.game.ts'], env: { SHARE: `${i}/${shares}` }, testTimeout: 3_600_000, hookTimeout: 120_000 },
    })),
  },
});
