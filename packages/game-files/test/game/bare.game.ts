import { describe, expect, test } from 'vitest';
import { aircraft, isInstalled, openGame } from './installed';

describe.skipIf(!isInstalled)('Only the shape', () => {
  test('AC-019-6 A fighter, an attacker and a bomber, each in under a second', () => {
    const game = openGame();
    /* The first one also pays for warming up. */
    for (const model of ['mig_21_bis', 'f_16c_block_50', 'av_8b_na', 'b_52h']) {
      const start = performance.now();
      const { length } = game.shapeOf(model);
      const took = performance.now() - start;
      console.log(`${model}: ${took.toFixed()} ms, ${(length / 1e6).toFixed(1)} MB`);
      expect(took).toBeLessThan(1000);
    }
  });

  test('AC-019-6 Every aircraft of the catalogue has one', () => {
    const game = openGame();
    const wrong = [...new Set(aircraft.map(({ model }) => model))].filter((model) => {
      try {
        return game.shapeOf(model).length < 100_000;
      } catch {
        return true;
      }
    });
    expect(wrong).toEqual([]);
  });
});
