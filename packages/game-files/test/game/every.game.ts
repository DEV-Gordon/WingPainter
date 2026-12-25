import { describe, expect, test } from 'vitest';
import { aircraft, isInstalled, openGame } from './installed';

/** The only ones of the catalogue with propellers. */
const PROPELLERS = ['tu_95m'];

describe.skipIf(!isInstalled)('Every aircraft of the installed game', () => {
  test('AC-012-5 AC-012-12 All are read, and all but the ones with propellers have a nozzle', () => {
    const [share, shares] = (process.env['SHARE'] ?? '0/1').split('/').map(Number);
    const models = [...new Set(aircraft.map(({ model }) => model))];
    expect(aircraft).toHaveLength(405);
    const measure = openGame();
    const wrong: string[] = [];
    models.forEach((model, i) => {
      if (i % shares !== share) return;
      try {
        const { measures, maps } = measure(model);
        if (!maps.length) wrong.push(`${model}: no map`);
        if (!measures.jet.length !== PROPELLERS.includes(model)) wrong.push(`${model}: ${measures.jet.length} nozzles`);
        if (/null/.test(JSON.stringify(measures))) wrong.push(`${model}: a measure is not a number`);
      } catch (error) {
        wrong.push(`${model}: ${String(error)}`);
      }
    });
    expect(wrong).toEqual([]);
  });
});
