import { decodeMap, outlineOf } from '@wingpainter/engine';
import { describe, expect, test } from 'vitest';
import { aircraft, isInstalled, openGame } from './installed';

/** AC-013-9: what the game calls each one. */
const STEERING = [['Rudder', /^rudder/], ['Elevators', /^elevator/], ['Ailerons', /^(aileron(?!_interceptor)|flaperon|elevon)/], ['Flaps', /^flap(?!eron)/]] as const;

/** The only ones of the catalogue with propellers. */
const PROPELLERS = ['tu_95m', 'tu_4', 'washington_b1'];

describe.skipIf(!isInstalled)('Every aircraft of the installed game', () => {
  test('AC-012-5 AC-012-12 AC-013-9 AC-033-2 All are read, and all but the ones with propellers have a nozzle', () => {
    const [share, shares] = (process.env['SHARE'] ?? '0/1').split('/').map(Number);
    const models = [...new Set(aircraft.map(({ model }) => model))];
    expect(aircraft).toHaveLength(537);
    const measure = openGame();
    const wrong: string[] = [];
    models.forEach((model, i) => {
      if (i % shares !== share) return;
      try {
        const { measures, maps } = measure(model);
        if (!maps.length) wrong.push(`${model}: no map`);
        if (!measures.jet.length !== PROPELLERS.includes(model)) wrong.push(`${model}: ${measures.jet.length} nozzles`);
        const outline = outlineOf(maps.map(({ texture }) => decodeMap(texture.rgba, texture.width, texture.height, { metresPerTexel: measures.step.texture, range: measures.range })));
        if (!outline?.wing || !outline.fin || outline.wing.lead.length < 8) wrong.push(`${model}: no outline of its wing or its fin`);
        const parts = measure.partsOf(model);
        for (const [surface, name] of STEERING) if (!outline?.surfaces[surface] && parts.some((part) => name.test(part))) wrong.push(`${model}: ${surface} are not on its map`);
        if (/null/.test(JSON.stringify(measures))) wrong.push(`${model}: a measure is not a number`);
      } catch (error) {
        wrong.push(`${model}: ${String(error)}`);
      }
    });
    expect(wrong).toEqual([]);
  });
});
