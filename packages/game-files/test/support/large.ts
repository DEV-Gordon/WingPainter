import { decodeMap, decodeStrip, emptySheet, exportSheet, placeRows, stripBands, type PositionMap, type Recipe } from '@wingpainter/engine';
import type { Aircraft } from '../../src/index';

export const LARGE = 4096;
const ROWS = 512;
/** What a map says of a texel that shows no skin. */
const UNSURE = 2;

/** The strips of the large map of a texture, one at a time, with the row of the sheet that each one is in charge of. */
export function* largeMaps({ large, measures }: Aircraft, texture = 0): Generator<{ readonly map: PositionMap; readonly firstRow: number; readonly rows: number }, void, void> {
  let firstRow = 0;
  for (const { rgba, width, height } of large(texture, LARGE, ROWS)) {
    const options = { metresPerTexel: measures.step.sheet / 2, range: measures.range, hasPanelLines: texture === 0 };
    yield { map: decodeStrip(rgba, width, height, Math.max(0, firstRow - 1), options), firstRow, rows: ROWS };
    firstRow += ROWS;
  }
}

export const paintLarge = (aircraft: Aircraft, recipe: Recipe, texture = 0): Uint8Array<ArrayBuffer> => {
  const tga = emptySheet(LARGE);
  for (const { map, firstRow, rows } of largeMaps(aircraft, texture)) {
    const bands = stripBands(map, recipe, firstRow, rows);
    let step = bands.next();
    while (!step.done) step = bands.next();
    placeRows(tga, LARGE, firstRow, step.value);
  }
  return tga;
};

export const paintUsual = ({ maps, measures }: Aircraft, recipe: Recipe, texture = 0): Uint8Array<ArrayBuffer> => {
  const { rgba, width, height } = maps[texture].sheet;
  return exportSheet(decodeMap(rgba, width, height, { metresPerTexel: measures.step.sheet, range: measures.range, hasPanelLines: texture === 0 }), recipe);
};

/** Of a level of colour, from 0 to 255: from here on, an eye sees it. */
const VISIBLE = 24;

/** The texels of the usual sheet that differ visibly from the large one, halved, and how many texels show skin. What is far from any skin is filler that is never seen. */
export const compare = ({ maps, measures }: Aircraft, large: Uint8Array, usual: Uint8Array, texture = 0) => {
  const side = LARGE / 2;
  const { rgba, width, height } = maps[texture].sheet;
  const { below, texel } = decodeMap(rgba, width, height, { metresPerTexel: measures.step.sheet, range: measures.range });
  const differ: number[] = [];
  let skin = 0;
  for (let k = 0; k < texel.length; k++) {
    if (below[k] === UNSURE) continue;
    skin++;
    /* The file goes from bottom to top. */
    const i = (side - 1 - Math.floor(texel[k] / side)) * side + (texel[k] % side);
    const at = 18 + (Math.floor(i / side) * 2 * LARGE + (i % side) * 2) * 4;
    for (let c = 0; c < 3; c++) {
      const mean = (large[at + c] + large[at + 4 + c] + large[at + LARGE * 4 + c] + large[at + LARGE * 4 + 4 + c]) / 4;
      if (Math.abs(mean - usual[18 + i * 4 + c]) <= VISIBLE) continue;
      differ.push(i);
      break;
    }
  }
  return { differ, skin };
};
