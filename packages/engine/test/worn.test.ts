import { describe, expect, it } from 'vitest';
import { decodeMap, decodeStrip, exportSheet, paint, prepare, type Assets, type Layer, type PositionMap, type Project, type SkinLayer } from '../src';
import { stripBands } from '../src/sheet';
import { RANGE, samePicture, SIDE, STEP, toyArt, toyMap, toyPlatform, toyProject } from './support/toy';

const art = new Map([['image', toyArt()], ['n', toyArt(120, 70)]]);
const options = { metresPerTexel: STEP, range: RANGE };
const openMap = () => decodeMap(toyMap(), SIDE, SIDE * 3, options);
/** Every colour that there is, also pure black and pure white. */
const sheet = () => Uint8ClampedArray.from({ length: SIDE * SIDE * 4 }, (_, i) => [(i >> 2) & 255, (i >> 10) & 255, ((i >> 2) * 13 + (i >> 9)) & 255, 255][i & 3]);
const worn: SkinLayer = { kind: 'skin', id: 'skin', name: 'template_toy', picture: 'one', brightness: 0, contrast: 0, saturation: 0, tint: { color: '#208040', amount: 0 } };
const over = (layers: readonly Layer[], change: Partial<SkinLayer> = {}): Project => ({ ...toyProject(), layers: [...layers, { ...worn, ...change }, toyProject().layers.at(-1)!] });
const wearing = (map: PositionMap, rgba = sheet()): Assets => ({ art, pictures: new Map([[map, { width: SIDE, firstRow: 0, rgba }]]) });
const picture = (map: PositionMap, project: Project, assets: Assets) => {
  const out = new Uint8ClampedArray(SIDE * SIDE * 4);
  paint(map, prepare(project, toyPlatform, assets), out);
  return out;
};
const colours = (rgba: Uint8ClampedArray) => rgba.filter((_, i) => i % 4 < 3);

describe('a skin to start from', () => {
  it('AC-017-2 alone, every texel of the .tga is the one that came in', () => {
    const map = openMap();
    const project = over([]);
    const tga = exportSheet(map, prepare(project, toyPlatform, wearing(map)));
    const wanted = sheet();
    let different = 0;
    for (let y = 0; y < SIDE; y++)
      for (let x = 0; x < SIDE; x++) {
        const at = 18 + ((SIDE - 1 - y) * SIDE + x) * 4;
        const i = (y * SIDE + x) * 4;
        if (tga[at + 2] !== wanted[i] || tga[at + 1] !== wanted[i + 1] || tga[at] !== wanted[i + 2] || tga[at + 3] !== 255) different++;
      }
    expect(different).toBe(0);
    expect(samePicture(colours(picture(map, project, wearing(map))), colours(wanted))).toBe(true);
  });

  it('AC-017-2 the same in strips, as large sheets are painted', () => {
    const rgba = toyMap();
    const wanted = colours(sheet());
    for (const [firstRow, rows, mapRow, height] of [[0, 128, 0, 129], [128, 128, 127, 130], [384, 128, 383, 129]]) {
      const tiles = new Uint8ClampedArray(SIDE * height * 12);
      for (let tile = 0; tile < 3; tile++) tiles.set(rgba.subarray((tile * SIDE + mapRow) * SIDE * 4, (tile * SIDE + mapRow + height) * SIDE * 4), tile * height * SIDE * 4);
      const strip = decodeStrip(tiles, SIDE, height * 3, mapRow, options);
      const part = sheet().slice(mapRow * SIDE * 4, (mapRow + height) * SIDE * 4);
      const steps = stripBands(strip, prepare(over([]), toyPlatform, { art, pictures: new Map([[strip, { width: SIDE, firstRow: mapRow, rgba: part }]]) }), firstRow, rows);
      let step = steps.next();
      while (!step.done) step = steps.next();
      const file = step.value;
      const upright = new Uint8ClampedArray(rows * SIDE * 3);
      for (let y = 0; y < rows; y++) for (let x = 0; x < SIDE; x++) for (let c = 0; c < 3; c++) upright[(y * SIDE + x) * 3 + c] = file[((rows - 1 - y) * SIDE + x) * 4 + 2 - c];
      expect(samePicture(upright, wanted.subarray(firstRow * SIDE * 3, (firstRow + rows) * SIDE * 3))).toBe(true);
    }
  });

  it('AC-017-3 what is on top covers it as it covers a colour, and the rest stays as it was', () => {
    const map = openMap();
    const [marks, numbers, paints] = ['marks', 'numbers', 'paint'].map((kind) => toyProject().layers.find((l) => l.kind === kind)!);
    const project = over([marks, numbers, { ...paints, strokes: (paints as Extract<Layer, { kind: 'paint' }>).strokes.slice(0, 1) } as Layer]);
    const got = picture(map, project, wearing(map));
    /* Over black and over white, to know what each texel lets through. */
    const [black, white] = [0, 255].map((v) => picture(map, project, wearing(map, new Uint8ClampedArray(SIDE * SIDE * 4).fill(v))));
    const wanted = sheet();
    let [covered, clear] = [0, 0];
    for (let i = 0; i < got.length; i++) {
      if (i % 4 === 3) continue;
      const through = (white[i] - black[i]) / 255;
      if (through === 1) {
        clear++;
        expect(got[i]).toBe(wanted[i]);
      } else if (++covered) expect(Math.abs(got[i] - (black[i] + wanted[i] * through))).toBeLessThanOrEqual(1.5);
    }
    expect(covered).toBeGreaterThan(5000);
    expect(clear).toBeGreaterThan(covered);
  });

  it('AC-023-17 where the camouflage ends, the skin goes on, without the colour of the underside of the base', () => {
    const map = openMap();
    const camouflage = toyProject().layers.find((l): l is Extract<Layer, { kind: 'camouflage' }> => l.kind === 'camouflage')!;
    const project = over([{ ...camouflage, coversUnderside: false, area: 'Whole aircraft', opacity: 100 }]);
    const under = (color: string): Project => ({ ...project, layers: project.layers.map((l) => (l.kind === 'base' ? { ...l, underside: { ...l.underside, on: true, color } } : l)) });
    const [red, blue] = ['#ff0000', '#0000ff'].map((color) => picture(map, under(color), wearing(map)));
    expect(samePicture(red, blue)).toBe(true);
    /* And there is something of both. */
    const wanted = sheet();
    let [free, painted] = [0, 0];
    for (let k = 0; k < map.count; k++) {
      const i = map.texel[k] * 4;
      if (map.fixed[k]) continue;
      if ([0, 1, 2].every((c) => Math.abs(red[i + c] - wanted[i + c]) <= 1)) free++;
      else painted++;
    }
    expect(Math.min(free, painted)).toBeGreaterThan(5000);
    /* Without a picture for this map, the base is there as always. */
    expect(samePicture(picture(map, under('#ff0000'), { art }), picture(map, under('#0000ff'), { art }))).toBe(false);
  });

  it('covers wheels, intakes and what shows no aircraft; hidden or without its picture, the base shows', () => {
    const map = openMap();
    const bare = picture(map, over([], { hidden: true }), { art });
    expect(samePicture(picture(map, over([], { hidden: true }), wearing(map)), bare)).toBe(true);
    expect(samePicture(picture(map, over([]), { art }), bare)).toBe(true);
    const half = picture(map, over([], { opacity: 50 }), wearing(map));
    const wanted = sheet();
    for (let k = 0; k < map.count; k += 7) {
      const i = map.texel[k] * 4;
      for (let c = 0; c < 3; c++) expect(Math.abs(half[i + c] - (bare[i + c] + wanted[i + c]) / 2)).toBeLessThanOrEqual(1.5);
    }
  });

  it('its settings change the colours, each one its own way', () => {
    const map = openMap();
    const grey = new Uint8ClampedArray(SIDE * SIDE * 4).fill(100);
    const reddish = grey.map((v, i) => (i % 4 === 0 ? 180 : v));
    const first = (change: Partial<SkinLayer>, rgba = reddish) => [...picture(map, over([], change), wearing(map, rgba)).subarray(0, 3)];
    expect(first({ brightness: 100 })).toEqual([255, 255, 255]);
    expect(first({ brightness: -100 })).toEqual([0, 0, 0]);
    expect(first({ contrast: -100 })).toEqual([128, 128, 128]);
    const [r, g] = first({ contrast: 50 });
    expect(r).toBeGreaterThan(200);
    expect(g).toBeLessThan(90);
    expect(new Set(first({ saturation: -100 })).size).toBe(1);
    expect(first({ saturation: 60 })[0]).toBeGreaterThan(200);
    const green = first({ tint: { color: '#208040', amount: 100 } }, grey);
    expect(green[1]).toBeGreaterThan(green[0] * 3);
    expect(first({}, reddish)).toEqual([180, 100, 100]);
  });

  it('refuses a picture of another size', () => {
    const map = openMap();
    expect(() => picture(map, over([]), { art, pictures: new Map([[map, { width: 256, firstRow: 0, rgba: new Uint8ClampedArray(256 * 256 * 4) }]]) })).toThrow(RangeError);
  });
});
