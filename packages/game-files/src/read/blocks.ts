/* The compressed textures of a `.dds`: BC1, BC3 and BC7. Every block is 4 × 4 pixels. Only the colours are read: the paint of an aircraft has no transparency. */

export type BlockFormat = 'BC1' | 'BC3' | 'BC7';

/** Bytes in a block. */
export const BLOCK: Readonly<Record<BlockFormat, number>> = { BC1: 8, BC3: 16, BC7: 16 };

const full = (value: number, bits: number) => ((value << (8 - bits)) | (value >> (2 * bits - 8))) & 255;

/** The colour half of BC1 and BC3. Only BC1 has blocks of three colours and black. */
const decodeColours = (from: Uint8Array, at: number, out: Uint8ClampedArray, to: number, row: number, three: boolean): void => {
  const a = from[at] | (from[at + 1] << 8);
  const b = from[at + 2] | (from[at + 3] << 8);
  const p = [full(a >> 11, 5), full((a >> 5) & 63, 6), full(a & 31, 5)];
  const q = [full(b >> 11, 5), full((b >> 5) & 63, 6), full(b & 31, 5)];
  const four = !three || a > b;
  const colours = [p, q, p.map((v, c) => Math.round(four ? (2 * v + q[c]) / 3 : (v + q[c]) / 2)), p.map((v, c) => (four ? Math.round((v + 2 * q[c]) / 3) : 0))];
  for (let i = 0; i < 16; i++) {
    const colour = colours[(from[at + 4 + (i >> 2)] >> ((i & 3) * 2)) & 3];
    const o = to + (i >> 2) * row + (i & 3) * 4;
    for (let c = 0; c < 3; c++) out[o + c] = colour[c];
    out[o + 3] = 255;
  }
};

/* ---- BC7 ---- */

interface Mode {
  readonly subsets: number;
  readonly partition: number;
  readonly rotation: number;
  readonly selector: number;
  readonly colour: number;
  readonly alpha: number;
  /** One more bit for each end, for both ends of a subset, or none. */
  readonly parity: 'each' | 'shared' | '';
  readonly index: number;
  readonly second: number;
}
const mode = (subsets: number, partition: number, rotation: number, selector: number, colour: number, alpha: number, parity: Mode['parity'], index: number, second = 0): Mode => ({ subsets, partition, rotation, selector, colour, alpha, parity, index, second });
const MODES: readonly Mode[] = [
  mode(3, 4, 0, 0, 4, 0, 'each', 3),
  mode(2, 6, 0, 0, 6, 0, 'shared', 3),
  mode(3, 6, 0, 0, 5, 0, '', 2),
  mode(2, 6, 0, 0, 7, 0, 'each', 2),
  mode(1, 0, 2, 1, 5, 6, '', 2, 3),
  mode(1, 0, 2, 0, 7, 8, '', 2, 2),
  mode(1, 0, 0, 0, 7, 7, 'each', 4),
  mode(2, 6, 0, 0, 5, 5, 'each', 2),
];
const WEIGHTS: Readonly<Record<number, readonly number[]>> = { 2: [0, 21, 43, 64], 3: [0, 9, 18, 27, 37, 46, 55, 64], 4: [0, 4, 9, 13, 17, 21, 26, 30, 34, 38, 43, 47, 51, 55, 60, 64] };

/** Which subset each pixel is in: one bit for each, or two. They come from what a graphics driver draws for each shape. */
const PARTS2: readonly number[] = [52428, 34952, 61166, 60616, 51328, 65260, 65224, 60544, 51200, 65516, 65152, 59392, 65512, 65280, 65520, 61440, 63248, 142, 28928, 2254, 140, 29456, 12544, 36046, 2188, 12560, 26214, 13932, 6120, 4080, 29070, 14748, 43690, 61680, 23130, 13260, 15420, 21930, 38550, 42330, 29646, 5064, 12876, 15324, 27030, 49980, 39270, 1632, 626, 1252, 20032, 10016, 51510, 37740, 14790, 25500, 37686, 40134, 33150, 59160, 52464, 4044, 30532, 60962];
const PARTS3: readonly number[] = [2858963024, 1784303680, 1515864576, 1414570152, 2779054080, 2694860880, 1431675040, 1515868240, 2857697280, 2857719040, 2863289600, 2425393296, 2492765332, 2762253476, 2846200912, 705315408, 2777960512, 172118100, 2779096320, 1436590240, 2829603924, 1785348160, 2762231808, 437912832, 5285028, 2862977168, 342452500, 1768494080, 2693105056, 2860651540, 1352967248, 1784283648, 2846195712, 1351655592, 2829094992, 606348324, 11162880, 613566756, 608801316, 1352993360, 1342874960, 2863285316, 1717960704, 2778768800, 1352683680, 1764256040, 1152035396, 1717986816, 2856600644, 1420317864, 2508232064, 2526451200, 2824098984, 2157286784, 2853442580, 2526412800, 2863272980, 2689618080, 2695210400, 2516582400, 1082146944, 2846402984, 2863311428, 709513812];
/** The pixels whose index has one bit less. */
const ANCHOR2: readonly number[] = [15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 2, 8, 2, 2, 8, 8, 15, 2, 8, 2, 2, 8, 8, 2, 2, 15, 15, 6, 8, 2, 8, 15, 15, 2, 8, 2, 2, 2, 15, 15, 6, 6, 2, 6, 8, 15, 15, 2, 2, 15, 15, 15, 15, 15, 2, 2, 15];
const ANCHOR3: readonly (readonly number[])[] = [[3, 3, 8, 3, 8, 3, 3, 8, 8, 8, 6, 6, 6, 5, 3, 3, 3, 3, 8, 3, 3, 3, 6, 8, 3, 8, 6, 6, 8, 5, 10, 8, 8, 3, 3, 5, 6, 8, 8, 10, 6, 3, 8, 5, 3, 6, 6, 8, 3, 3, 5, 5, 5, 8, 5, 10, 5, 10, 8, 13, 3, 12, 3, 3], [15, 8, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 8, 15, 8, 15, 15, 15, 8, 15, 10, 5, 15, 8, 10, 15, 15, 15, 15, 15, 15, 15, 10, 10, 10, 9, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 8]];

/** Reads the bits of a block, the lowest first. */
class Bits {
  at = 0;
  from = 0;
  constructor(readonly bytes: Uint8Array) {}
  read(count: number): number {
    let value = 0;
    for (let i = 0; i < count; i++, this.at++) value |= ((this.bytes[this.from + (this.at >> 3)] >> (this.at & 7)) & 1) << i;
    return value;
  }
}

const ends = new Uint8Array(6 * 4);
const first = new Uint8Array(16);
const other = new Uint8Array(16);

const readIndices = (bits: Bits, size: number, into: Uint8Array, anchors: readonly number[]): void => {
  for (let i = 0; i < 16; i++) into[i] = bits.read(anchors.includes(i) ? size - 1 : size);
};

const decode7 = (bits: Bits, out: Uint8ClampedArray, to: number, row: number): void => {
  let kind = 0;
  while (kind < 8 && !bits.read(1)) kind++;
  if (kind === 8) {
    /* Not a mode: the format says black. */
    for (let i = 0; i < 16; i++) out.set([0, 0, 0, 255], to + (i >> 2) * row + (i & 3) * 4);
    return;
  }
  const { subsets, partition, rotation, selector, colour, alpha, parity, index, second } = MODES[kind];
  const shape = bits.read(partition);
  const turned = bits.read(rotation);
  const swapped = bits.read(selector);
  const count = subsets * 2;
  for (let c = 0; c < 3; c++) for (let e = 0; e < count; e++) ends[e * 4 + c] = bits.read(colour);
  for (let e = 0; e < count; e++) ends[e * 4 + 3] = alpha ? bits.read(alpha) : 255;
  let [wide, deep] = [colour, alpha];
  if (parity) {
    const extra = Array.from({ length: parity === 'each' ? count : subsets }, () => bits.read(1));
    for (let e = 0; e < count; e++) {
      const bit = extra[parity === 'each' ? e : e >> 1];
      for (let c = 0; c < (alpha ? 4 : 3); c++) ends[e * 4 + c] = (ends[e * 4 + c] << 1) | bit;
    }
    wide++;
    deep = alpha && deep + 1;
  }
  for (let e = 0; e < count; e++) {
    for (let c = 0; c < 3; c++) ends[e * 4 + c] = full(ends[e * 4 + c], wide);
    if (alpha) ends[e * 4 + 3] = full(ends[e * 4 + 3], deep);
  }
  const anchors = subsets === 1 ? [0] : subsets === 2 ? [0, ANCHOR2[shape]] : [0, ANCHOR3[0][shape], ANCHOR3[1][shape]];
  readIndices(bits, index, first, anchors);
  if (second) readIndices(bits, second, other, [0]);
  const [colourAt, colourWeights, alphaAt, alphaWeights] = !second ? [first, WEIGHTS[index], first, WEIGHTS[index]] : swapped ? [other, WEIGHTS[second], first, WEIGHTS[index]] : [first, WEIGHTS[index], other, WEIGHTS[second]];
  for (let i = 0; i < 16; i++) {
    const subset = subsets === 1 ? 0 : subsets === 2 ? (PARTS2[shape] >> i) & 1 : (PARTS3[shape] >>> (i * 2)) & 3;
    const e = subset * 8;
    const w = colourWeights[colourAt[i]];
    const v = alphaWeights[alphaAt[i]];
    const o = to + (i >> 2) * row + (i & 3) * 4;
    for (let c = 0; c < 3; c++) out[o + c] = (ends[e + c] * (64 - w) + ends[e + 4 + c] * w + 32) >> 6;
    /* One of the colours may have travelled as the transparency. */
    if (turned) out[o + turned - 1] = (ends[e + 3] * (64 - v) + ends[e + 7] * v + 32) >> 6;
    out[o + 3] = 255;
  }
};

/** Turns rows of blocks into RGBA without transparency. `from` holds only those blocks. */
export const decodeBlocks = (format: BlockFormat, from: Uint8Array, width: number): Uint8ClampedArray<ArrayBuffer> => {
  const size = BLOCK[format];
  const across = width / 4;
  const down = Math.floor(from.length / size / across);
  const out = new Uint8ClampedArray(width * down * 4 * 4);
  const row = width * 4;
  const bits = new Bits(from);
  for (let y = 0; y < down; y++)
    for (let x = 0; x < across; x++) {
      const at = (y * across + x) * size;
      const to = y * 4 * row + x * 16;
      if (format === 'BC7') {
        bits.from = at;
        bits.at = 0;
        decode7(bits, out, to, row);
      } else decodeColours(from, at + size - 8, out, to, row, format === 'BC1');
    }
  return out;
};
