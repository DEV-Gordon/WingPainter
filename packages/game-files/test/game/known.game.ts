import { existsSync, readFileSync } from 'node:fs';
import type { Jet, Platform } from '@wingpainter/engine';
import sharp from 'sharp';
import { describe, expect, test } from 'vitest';
import { canvasOf, draw } from '../../src/measure/raster';
import type { Aircraft } from '../../src/index';
import { isInstalled, openGame } from './installed';

const platforms = new URL('../../../../public/platforms/', import.meta.url);
const KNOWN = [
  ['su-25', 'su_25'],
  ['fa-18a', 'fa_18a'],
  ['f-35a', 'f_35a'],
  ['f-84f', 'f_84f'],
] as const;
const SIDE = 2048;

/** The skin that can be seen, on the sheet: the triangles that the viewer gets. */
const visible = ({ shape }: Aircraft): Int32Array => {
  const view = new DataView(shape.buffer);
  const length = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(shape.subarray(20, 20 + length)));
  const [{ attributes, indices }] = json.meshes[0].primitives;
  const from = (accessor: number) => 28 + length + json.bufferViews[json.accessors[accessor].bufferView].byteOffset;
  const count = json.accessors[indices].count as number;
  const sheet = new Float32Array(shape.buffer, from(attributes.TEXCOORD_0), json.accessors[attributes.TEXCOORD_0].count * 2);
  const index = new Uint32Array(shape.buffer, from(indices), count);
  const flat = new Float32Array(count * 3);
  index.forEach((v, i) => flat.set([sheet[v * 2] * SIDE, sheet[v * 2 + 1] * SIDE], i * 3));
  const canvas = canvasOf(SIDE, SIDE);
  draw(canvas, flat);
  return canvas.triangle;
};

const tiles = (rgba: ArrayLike<number>, range: number) => {
  const low = SIDE * SIDE * 4;
  return {
    metres: (i: number, c: number) => ((rgba[i * 4 + c] * 16 + (rgba[low + i * 4 + c] >> 4)) / 4095) * 2 * range - range,
    fixed: (i: number) => rgba[i * 4] === 255,
    unsure: (i: number) => (rgba[low + i * 4] & 4) > 0,
    area: (i: number) => rgba[low + i * 4 + 2] & 3,
  };
};

describe.skipIf(!isInstalled || !existsSync(platforms))('The four aircraft measured before', () => {
  const measure = isInstalled ? openGame() : null;
  for (const [id, model] of KNOWN)
    test(`AC-012-4 AC-012-12 ${id} matches the map and the nozzles of today`, async () => {
      const platform = JSON.parse(readFileSync(new URL(`${id}/platform.json`, platforms), 'utf8')) as Platform;
      const found = measure!(model);
      const old = tiles(await sharp(new URL(`${id}/maps/${platform.variants[0].textures[0].map}.webp`, platforms).pathname, { limitInputPixels: false }).ensureAlpha().raw().toBuffer(), platform.range);
      const now = tiles(found.maps[0].sheet.rgba, found.measures.range);
      const skin = visible(found);
      let both = 0;
      let near = 0;
      let same = 0;
      skin.forEach((triangle, i) => {
        if (triangle < 0 || old.unsure(i) || now.unsure(i) || old.fixed(i) || now.fixed(i)) return;
        both++;
        if (Math.hypot(...[0, 1, 2].map((c) => old.metres(i, c) - now.metres(i, c))) <= 0.02) near++;
        if (old.area(i) === now.area(i)) same++;
      });
      console.log(id, both, near / both, same / both);
      expect(both).toBeGreaterThan(0.4 * SIDE * SIDE);
      expect(near / both).toBeGreaterThan(0.99);
      expect(same / both).toBeGreaterThan(0.99);

      const nozzles = [platform.jet].flat() as Jet[];
      expect(found.measures.jet).toHaveLength(nozzles.length);
      for (const { x, y, z } of nozzles) expect(Math.min(...found.measures.jet.map((n) => Math.max(Math.abs(n.x - x), Math.abs(n.y - y), Math.abs(n.z - z))))).toBeLessThan(0.15);
    });
});
