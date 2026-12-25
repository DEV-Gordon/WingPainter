import { BLOCK, decodeBlocks, type BlockFormat } from './blocks';

/* The skins of `UserSkins`: a `.blk` that says which texture each file replaces, and the files. None of it is to be trusted. */

/** Bytes that are read when they are needed, such as a file. */
export interface Source {
  readonly size: number;
  read(from: number, to: number): Promise<Uint8Array<ArrayBuffer>>;
}

export type SheetProblem = 'unknown format' | 'not square' | 'wrong size' | 'cut short';
const MESSAGES: Readonly<Record<SheetProblem, string>> = {
  'unknown format': 'It is in a format that cannot be read here. Save it as a TGA of 24 or 32 bits, or as a DDS in BC1, BC3 or BC7.',
  'not square': 'It is not square, and the sheet of an aircraft is.',
  'wrong size': 'Its side has to be 256, 512, 1024, 2048, 4096 or 8192 pixels.',
  'cut short': 'The file is damaged or not complete.',
};
export class SheetError extends Error {
  override readonly name = 'SheetError';
  constructor(readonly problem: SheetProblem) {
    super(MESSAGES[problem]);
  }
}

/** Four bytes for each pixel of 8192 × 8192, and some more. */
export const MOST_BYTES = 280_000_000;
const SMALLEST = 256;
const LARGEST = 8192;

export interface Replacement {
  /** Name of the texture of the game, with its `*`. */
  readonly from: string;
  /** Name of the file in the folder. */
  readonly to: string;
}

/** What a `.blk` replaces. */
export const readBlk = (text: string): Replacement[] => {
  const plain = text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '');
  return [...plain.matchAll(/replace_tex\s*\{([^{}]*)\}/gi)].flatMap(([, body]) => {
    const value = (name: string) => new RegExp(`(?:^|[\\s;])${name}\\s*:\\s*t\\s*=\\s*(?:"([^"\\n]*)"|([^\\s;"]+))`, 'i').exec(body)?.slice(1).find(Boolean) ?? '';
    const [from, to] = [value('from'), value('to')];
    return from && to ? [{ from, to }] : [];
  });
};

/** A sheet of colours, read by rows from the top. */
export interface Sheet {
  readonly side: number;
  /** RGBA, without transparency. */
  rows(first: number, count: number): Promise<Uint8ClampedArray<ArrayBuffer>>;
}

const sideOf = (width: number, height: number): number => {
  if (width !== height) throw new SheetError('not square');
  if (width < SMALLEST || width > LARGEST || width & (width - 1)) throw new SheetError('wrong size');
  return width;
};

/** Blue first in the file, `size` bytes for each pixel. */
const plainRow = (from: Uint8Array, at: number, size: number, out: Uint8ClampedArray, to: number, side: number, [r, g, b] = [2, 1, 0]) => {
  for (let x = 0; x < side; x++, at += size, to += 4) {
    out[to] = from[at + r];
    out[to + 1] = from[at + g];
    out[to + 2] = from[at + b];
    out[to + 3] = 255;
  }
};

/** Pixels one after another, as they are in the file. */
const plain = (source: Source, start: number, size: number, side: number, fromTop: boolean, order?: [number, number, number]): Sheet => {
  if (source.size < start + side * side * size) throw new SheetError('cut short');
  return {
    side,
    rows: async (first, count) => {
      const begins = fromTop ? first : side - first - count;
      const bytes = await source.read(start + begins * side * size, start + (begins + count) * side * size);
      if (bytes.length < count * side * size) throw new SheetError('cut short');
      const out = new Uint8ClampedArray(count * side * 4);
      for (let y = 0; y < count; y++) plainRow(bytes, (fromTop ? y : count - 1 - y) * side * size, size, out, y * side * 4, side, order);
      return out;
    },
  };
};

/** Undoes the packing of a `.tga`: runs of the same pixel, and pixels as they are. */
const unpacked = (packed: Uint8Array, count: number, size: number): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(count * size);
  let at = 0;
  let to = 0;
  while (to < out.length) {
    if (at >= packed.length) throw new SheetError('cut short');
    const head = packed[at++];
    const long = ((head & 127) + 1) * size;
    const taken = head & 128 ? size : long;
    if (at + taken > packed.length || to + long > out.length) throw new SheetError('cut short');
    out.set(packed.subarray(at, at + taken), to);
    if (head & 128) for (let i = size; i < long; i += size) out.copyWithin(to + i, to, to + size);
    at += taken;
    to += long;
  }
  return out;
};

const openTga = async (source: Source, h: Uint8Array): Promise<Sheet> => {
  const [kind, bits] = [h[2], h[16]];
  if (h[1] || (kind !== 2 && kind !== 10) || (bits !== 24 && bits !== 32) || h[17] & 16) throw new SheetError('unknown format');
  const side = sideOf(h[12] | (h[13] << 8), h[14] | (h[15] << 8));
  const size = bits / 8;
  const start = 18 + h[0];
  const fromTop = (h[17] & 32) !== 0;
  if (kind === 2) return plain(source, start, size, side, fromTop);
  const all = unpacked(await source.read(start, source.size), side * side, size);
  return plain({ size: all.length, read: async (from, to) => all.subarray(from, to) }, 0, size, side, fromTop);
};

/** The names that a `.dds` gives to its formats, by letters or by number. */
const LETTERS: Readonly<Record<string, BlockFormat>> = { DXT1: 'BC1', DXT4: 'BC3', DXT5: 'BC3' };
const NUMBERS: Readonly<Record<number, BlockFormat>> = { 71: 'BC1', 72: 'BC1', 77: 'BC3', 78: 'BC3', 98: 'BC7', 99: 'BC7' };

const openDds = (source: Source, h: Uint8Array): Sheet => {
  if (h.length < 128) throw new SheetError('cut short');
  const view = new DataView(h.buffer, h.byteOffset, h.byteLength);
  const side = sideOf(view.getUint32(16, true), view.getUint32(12, true));
  const letters = String.fromCharCode(...h.subarray(84, 88));
  const extended = letters === 'DX10';
  if (extended && h.length < 148) throw new SheetError('cut short');
  const start = extended ? 148 : 128;
  const number = extended ? view.getUint32(128, true) : 0;
  const format = extended ? NUMBERS[number] : LETTERS[letters];
  if (!format) {
    const red = view.getUint32(92, true);
    if (number === 87 || number === 91 || (!extended && view.getUint32(80, true) & 64 && view.getUint32(88, true) === 32 && red === 0xff0000)) return plain(source, start, 4, side, true);
    if (number === 28 || number === 29 || (!extended && view.getUint32(80, true) & 64 && view.getUint32(88, true) === 32 && red === 0xff)) return plain(source, start, 4, side, true, [0, 1, 2]);
    throw new SheetError('unknown format');
  }
  const row = (side / 4) * BLOCK[format];
  if (source.size < start + row * (side / 4)) throw new SheetError('cut short');
  return {
    side,
    rows: async (first, count) => {
      const [top, bottom] = [Math.floor(first / 4), Math.ceil((first + count) / 4)];
      const bytes = await source.read(start + top * row, start + bottom * row);
      if (bytes.length < (bottom - top) * row) throw new SheetError('cut short');
      const from = (first - top * 4) * side * 4;
      return decodeBlocks(format, bytes, side).slice(from, from + count * side * 4);
    },
  };
};

/** Opens a `.tga` or a `.dds`, by what it holds and not by its name. Fails with a `SheetError`. */
export const openSheet = async (source: Source): Promise<Sheet> => {
  if (source.size > MOST_BYTES) throw new SheetError('wrong size');
  if (source.size < 18) throw new SheetError('cut short');
  const head = await source.read(0, Math.min(148, source.size));
  return String.fromCharCode(...head.subarray(0, 4)) === 'DDS ' ? openDds(source, head) : openTga(source, head);
};

/** Rows of a sheet at another size. At its own, no pixel is touched. */
export const rowsAt = async (sheet: Sheet, side: number, first: number, count: number): Promise<Uint8ClampedArray<ArrayBuffer>> => {
  if (side === sheet.side) return sheet.rows(first, count);
  const out = new Uint8ClampedArray(count * side * 4);
  if (side < sheet.side) {
    const times = sheet.side / side;
    const share = 1 / (times * times);
    /* A bit at a time: the whole of a large one takes hundreds of megabytes. */
    const AT_ONCE = Math.max(1, Math.floor(256 / times));
    for (let y = 0; y < count; y += AT_ONCE) {
      const some = Math.min(AT_ONCE, count - y);
      const from = await sheet.rows((first + y) * times, some * times);
      for (let j = 0; j < some; j++)
        for (let x = 0; x < side; x++) {
          let [r, g, b] = [0, 0, 0];
          for (let v = 0; v < times; v++)
            for (let u = 0, i = ((j * times + v) * sheet.side + x * times) * 4; u < times; u++, i += 4) {
              r += from[i];
              g += from[i + 1];
              b += from[i + 2];
            }
          const o = ((y + j) * side + x) * 4;
          out[o] = r * share;
          out[o + 1] = g * share;
          out[o + 2] = b * share;
          out[o + 3] = 255;
        }
    }
    return out;
  }
  const scale = sheet.side / side;
  const near = (v: number) => Math.max(0, Math.min(sheet.side - 1, v));
  const at = (v: number) => (v + 0.5) * scale - 0.5;
  const top = near(Math.floor(at(first)));
  const from = await sheet.rows(top, near(Math.floor(at(first + count - 1)) + 1) - top + 1);
  for (let y = 0; y < count; y++) {
    const v = at(first + y);
    const [a, b] = [near(Math.floor(v)) - top, near(Math.floor(v) + 1) - top].map((row) => row * sheet.side);
    const fv = v - Math.floor(v);
    for (let x = 0; x < side; x++) {
      const u = at(x);
      const [l, r] = [near(Math.floor(u)), near(Math.floor(u) + 1)];
      const fu = u - Math.floor(u);
      const o = (y * side + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = (from[(a + l) * 4 + c] * (1 - fu) + from[(a + r) * 4 + c] * fu) * (1 - fv) + (from[(b + l) * 4 + c] * (1 - fu) + from[(b + r) * 4 + c] * fu) * fv;
      out[o + 3] = 255;
    }
  }
  return out;
};

/** A small picture of a sheet, from a few of its rows. */
export const smallPicture = async (sheet: Sheet, side: number): Promise<Uint8ClampedArray<ArrayBuffer>> => {
  const out = new Uint8ClampedArray(side * side * 4);
  const step = sheet.side / side;
  for (let y = 0; y < side; y++) {
    const row = await sheet.rows(Math.floor((y + 0.5) * step), 1);
    for (let x = 0; x < side; x++) out.set(row.subarray(Math.floor((x + 0.5) * step) * 4, Math.floor((x + 0.5) * step) * 4 + 4), (y * side + x) * 4);
  }
  return out;
};
