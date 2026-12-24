import { readFileSync } from 'node:fs';
import { Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { decodeMap } from '../../../packages/engine/src';
import { mapFile, missing, pathOf, platformFile, readPicture, readPlatform } from '../../../packages/engine/test/support/files';
import { pickSkin, readShape } from '../src/app/viewer/shape';

const open = (id: string) => {
  const file = readFileSync(pathOf(`own-models/${id}.glb`));
  return readShape(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
};
/** Looks at the aircraft from its right or its left side. */
const from = (side: 1 | -1, x: number, y: number) => new Raycaster(new Vector3(x, y, side * 30), new Vector3(0, 0, -side));

describe('a click on the aircraft', () => {
  it('gives the point, the normal and the texel, or nothing outside it', async () => {
    const shape = await open('su-25');
    const pick = pickSkin(shape, from(1, 5, -0.3))!;
    expect(pick.point[0]).toBeCloseTo(5);
    expect(pick.point[2]).toBeGreaterThan(0.2);
    expect(pick.normal[2]).toBeGreaterThan(0.7);
    expect(Math.hypot(...pick.normal)).toBeCloseTo(1);
    expect(pick.texture).toBe(0);
    expect(pickSkin(shape, from(1, 5, 8))).toBeNull();
  });
  it('does not go through the glass', async () => {
    const shape = await open('su-25');
    const down = (x: number) => new Raycaster(new Vector3(x, 20, 0.15), new Vector3(0, -1, 0));
    const over = Array.from({ length: 20 }, (_, i) => pickSkin(shape, down(2.8 + i * 0.1)));
    expect(over).toContain(null);
  });
});

describe('AC-002-2 left and right are not swapped', () => {
  for (const id of ['su-25', 'fa-18a', 'f-35a', 'f-84f'])
    it.skipIf(missing(platformFile(id), mapFile(id)))(`${id}: the texel under x = 5 on each side is x = 5 on that side in the map`, async () => {
      const shape = await open(id);
      const { rgba, width, height } = await readPicture(mapFile(id));
      const map = decodeMap(rgba, width, height, { metresPerTexel: 0.008, range: readPlatform(id).range });
      let seen = 0;
      for (const side of [1, -1] as const)
        for (const x of [4.6, 4.8, 5, 5.2])
          for (const y of [-0.5, -0.3, -0.1, 0.1]) {
            const pick = pickSkin(shape, from(side, x, y));
            if (!pick) continue;
            const k = map.pointAt[pick.texel[1] * width + pick.texel[0]];
            if (map.fixed[k]) continue;
            seen++;
            expect(Math.abs(map.position[k * 3] - x)).toBeLessThan(0.15);
            expect(Math.sign(map.position[k * 3 + 2])).toBe(side);
          }
      expect(seen).toBeGreaterThan(8);
    });
});
