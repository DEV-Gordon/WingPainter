import type { Artwork, Platform, Project, Stroke } from '../../src';

/**
 * An invented aircraft: a tube, a flat wing and a fin. It lets most tests run without any file measured on the game.
 * Its map is encoded like a real one.
 */
export const RANGE = 10;
export const SIDE = 512;
export const STEP = 0.02;

export const toyPlatform: Platform = {
  id: 'toy',
  entry: 'Toy',
  name: 'Toy',
  side: 'East',
  range: RANGE,
  step: { texture: STEP, sheet: STEP, hero: STEP, view: STEP },
  edge: { low: -0.7, span: 0.012, half: 1.2, curve: [0, 1.5, 1.3, 7] },
  zones: {},
  shift: { Nose: [0, 0], tailNumber: 0, tailImage: 0 },
  jet: [{ x: -2.2, y: 0, z: 0, r: 0.4 }],
  gun: { x: 2.2, y: -0.5, z: 0, up: false },
  wear: {
    span: [1, 5],
    hinge: [[1, -1.2], [5, -1.3]],
    slat: [[1, 1], [5, 0.6]],
    wingY: 0.1,
    body: { x: [2, 1, 0], y: [-0.4, 0.3], z: 0.55 },
    pod: { x: [-0.5, -1.5], y: [-0.3, 0.2], z: 0.55 },
    oil: [-1.5, 1, 0.1, 0.4, -0.6],
    keel: [-1, 1, 0.2, -0.6],
    drips: [[-2, 2]],
    mud: { y: -0.3, nose: 2, main: 0.5, z: 0.4 },
    boots: [0.7, 1.6, -1, 1],
  },
  start: { scheme: 'Tactical', text: '07', face: 'Condensed', outline: 0, ink: '#ffffff', edge: '#000000' },
  variants: [{ id: 'toy', name: 'Toy', file: 'toy', country: 'Nowhere', rank: 6, status: 'to test', normal: null, textures: [{ map: 'sheet', from: 'toy_c*' }] }],
};

export interface Texel {
  p: [number, number, number];
  ny: number;
  nz: number;
  part: number;
  flags?: number;
}

/** What the sheet shows at column u and row v: tube above, wing from both sides in the middle, fin and extras below. */
export const texelAt = (u: number, v: number): Texel | 'fixed' | null => {
  const x = (u - SIDE / 2) * STEP * 0.98;
  if (v < 200) {
    const a = (v / 200) * Math.PI * 2;
    return { p: [x, Math.cos(a) * 0.6, Math.sin(a) * 0.6], ny: Math.cos(a), nz: Math.sin(a), part: 0 };
  }
  if (v < 210) return null;
  if (v < 390) {
    const top = u < 256;
    const across = (v - 300) * 0.06;
    if (Math.abs(across) < 0.6) return null;
    return { p: [((u % 256) - 128) * STEP, top ? 0.15 : 0.05, across], ny: top ? 1 : -1, nz: 0, part: 1, flags: top ? 0 : 8 };
  }
  if (u < 256) return { p: [-3 - (u % 128) * STEP, 0.6 + (v - 390) * STEP, u < 128 ? 0.05 : -0.05], ny: 0, nz: u < 128 ? 1 : -1, part: 2 };
  if (u < 380) return 'fixed';
  return u < 440 ? { p: [0.3, -0.4, 0.2], ny: -1, nz: 0, part: 0, flags: 4 } : null;
};

export const toyMap = (): Uint8ClampedArray<ArrayBuffer> => {
  const size = SIDE * SIDE * 4;
  const rgba = new Uint8ClampedArray(size * 3).fill(255);
  const nibble = (n: number) => Math.round((n + 1) * 7.5);
  for (let i = 0; i < SIDE * SIDE; i++) {
    const texel = texelAt(i % SIDE, Math.floor(i / SIDE));
    const high = i * 4;
    const low = high + size;
    const aux = low + size;
    if (!texel) {
      rgba[aux + 2] = 0;
      continue;
    }
    rgba[aux] = 150 + (i % 50);
    if (texel === 'fixed') continue;
    const code = texel.p.map((v) => Math.round(((v + RANGE) / (2 * RANGE)) * 4095));
    for (let c = 0; c < 3; c++) {
      rgba[high + c] = code[c] >> 4;
      rgba[low + c] = (code[c] & 15) << 4;
    }
    rgba[low] |= texel.flags ?? 0;
    rgba[low + 2] |= texel.part;
    rgba[aux + 1] = (nibble(texel.ny) << 4) | nibble(texel.nz);
  }
  return rgba;
};

/** A picture with transparent holes, soft edges and nothing symmetrical. */
export const toyArt = (width = 90, height = 60): Artwork => {
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) rgba.set([(x * 255) / width, (y * 255) / height, (x * 7) & 255, x % 17 < 4 ? 0 : 120 + ((x + y) % 135)], (y * width + x) * 4);
  return { width, height, rgba, sizeInPixels: height };
};

const path = [-1.5, 0.15, 2, 1, 0, 1, 0, 0.15, 2.4, 1, 0, 0, 1.4, 0.15, 1.6, 1, 0, 0, 0, 0.6, 0, 1, 0, 1];
export const toyStrokes: readonly Stroke[] = [
  { tool: 'brush', color: '#d3222a', radius: 0.2, softness: 0.3, strength: 1, bothSides: true, path },
  { tool: 'fill', color: '#f5c400', area: 'Tail', strength: 0.6 },
  { tool: 'airbrush', color: '#1144cc', radius: 0.5, softness: 0, strength: 0.45, bothSides: false, path },
  { tool: 'brush', color: '#eeeeee', tip: 'Chips', tipSeed: 7, radius: 0.3, softness: 0.1, strength: 0.8, bothSides: true, path: [-1, 0, 0.6, 0, 1, 1, 1, 0.1, 0.6, 0, 1, 0] },
  { tool: 'eraser', radius: 0.12, softness: 0.5, strength: 0.7, bothSides: true, path },
  { tool: 'fill', color: '#20c040', area: 'Wings', strength: 0.3 },
];

export const toyProject = (): Project => ({
  format: 'wingpainter',
  version: 2,
  id: '00000000-0000-4000-8000-000000000001',
  platform: 'toy',
  name: 'Toy',
  layers: [
    { kind: 'weathering', id: 'w', lines: 70, soot: 80, fading: 40, dirt: 60, seed: 310 },
    {
      kind: 'marks',
      id: 'm',
      opacity: 80,
      items: [
        {
          id: 'image',
          opacity: 90,
          places: [
            { id: 'a', name: 'a', axis: 'top', x: 0, y: 0.15, z: 2.5, size: 1.4, rotation: 20, bothSides: true, mirrored: true },
            { id: 'b', name: 'b', axis: 'bottom', x: 0, y: 0.05, z: -2.5, size: 0.6, rotation: 0, bothSides: false, mirrored: false },
          ],
        },
      ],
    },
    { kind: 'numbers', id: 'n', text: '07', font: 'Condensed', ink: '#ffffff', edge: '#000000', outline: 0, places: [{ id: 'c', name: 'c', axis: 'side', x: 1, y: 0, z: 0.6, size: 0.5, rotation: -8, bothSides: true, mirrored: false }] },
    { kind: 'paint', id: 'p1', name: 'Paint 1', opacity: 85, strokes: toyStrokes },
    { kind: 'camouflage', id: 'c', opacity: 90, pattern: 'Woodland', seeds: { Woodland: 1482 }, colors: { Woodland: ['#b39e78', '#66724f', '#54483a', '#111111'] }, size: 60, area: 'Whole aircraft', coversUnderside: false },
    { kind: 'base', id: 'b', color: '#b09e78', underside: { on: true, color: '#8fb0be', edge: 'Ragged', height: 60, depth: 40, length: 80, softness: 30, seed: 12 } },
  ],
});

/** A relief file with joints every so often, like the ones the game writes. */
export const toyTga = (side: number, { bits = 32, height = side, flat = false, type = 2, topDown = false } = {}): ArrayBuffer => {
  const bytes = new Uint8Array(18 + side * height * (bits / 8));
  bytes.set([0, 0, type, 0, 0, 0, 0, 0, 0, 0, 0, 0, side & 255, side >> 8, height & 255, height >> 8, bits, topDown ? 40 : 8]);
  if (bits === 32)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < side; x++) {
        const joint = x % 97 < 3 || y % 131 < 3;
        bytes.set([128, joint ? 90 + (x % 60) : 128, flat ? 100 : joint ? 60 : 170 + ((x >> 6) & 15), joint ? 180 : 128], 18 + (y * side + x) * 4);
      }
  return bytes.buffer;
};

export const samePicture = (a: Uint8ClampedArray, b: Uint8ClampedArray): boolean => Buffer.compare(new Uint8Array(a), new Uint8Array(b)) === 0;
