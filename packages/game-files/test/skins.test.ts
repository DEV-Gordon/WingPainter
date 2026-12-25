import { describe, expect, it } from 'vitest';
import { openSheet, readBlk, rowsAt, SheetError, smallPicture, type SheetProblem, type Source } from '../src';
import { decodeBlocks } from '../src/read/blocks';
import { BC7_BLOCKS, BC7_COLOURS } from './support/bc7';

const SIDE = 256;
const from = (bytes: Uint8Array): Source => ({ size: bytes.length, read: async (a, b) => bytes.slice(a, b) });

/** Colours that differ everywhere, with runs of the same one, from top to bottom. */
const colourAt = (x: number, y: number) => (y % 5 ? [x, y, (x * 7 + y) & 255] : [9, y, 200]);
const wanted = (side = SIDE) => Uint8ClampedArray.from({ length: side * side * 4 }, (_, i) => [...colourAt((i >> 2) % side, Math.floor((i >> 2) / side)), 255][i & 3]);

const tga = ({ bits = 32, packed = false, fromTop = false, width = SIDE, height = SIDE } = {}): Uint8Array<ArrayBuffer> => {
  const size = bits / 8;
  const body: number[] = [];
  for (let n = 0; n < height; n++) {
    const row = Array.from({ length: width }, (_, x) => {
      const [r, g, b] = colourAt(x, fromTop ? n : height - 1 - n);
      return [b, g, r, 77].slice(0, size);
    });
    for (let x = 0; x < width; ) {
      let run = 1;
      while (packed && x + run < width && run < 128 && String(row[x + run]) === String(row[x])) run++;
      if (packed) body.push(run > 1 ? 127 + run : 0);
      body.push(...row[x]);
      x += run;
    }
  }
  return Uint8Array.from([0, 0, packed ? 10 : 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, width & 255, width >> 8, height & 255, height >> 8, bits, fromTop ? 40 : 8, ...body]);
};

const dds = (format: string | number, body: Uint8Array, side = SIDE): Uint8Array<ArrayBuffer> => {
  const start = typeof format === 'number' ? 148 : 128;
  const bytes = new Uint8Array(start + body.length);
  const view = new DataView(bytes.buffer);
  const write = (text: string, at: number) => [...text].forEach((c, i) => (bytes[at + i] = c.charCodeAt(0)));
  write('DDS ', 0);
  view.setUint32(12, side, true);
  view.setUint32(16, side, true);
  view.setUint32(80, 4, true);
  write(typeof format === 'number' ? 'DX10' : format, 84);
  if (typeof format === 'number') view.setUint32(128, format, true);
  bytes.set(body, start);
  return bytes;
};
const same = (a: Uint8Array | Uint8ClampedArray, b: Uint8Array | Uint8ClampedArray) => Buffer.compare(new Uint8Array(a), new Uint8Array(b)) === 0;
const problemOf = (bytes: Uint8Array) => openSheet(from(bytes)).then((sheet) => sheet.rows(0, sheet.side)).then(() => '', (error: unknown) => (error instanceof SheetError ? error.problem : String(error)));

describe('the .tga of a skin', () => {
  for (const bits of [24, 32]) for (const packed of [false, true]) for (const fromTop of [false, true])
    it(`AC-017-2 is read as it is: ${bits} bits, ${packed ? 'packed' : 'plain'}, from the ${fromTop ? 'top' : 'bottom'}`, async () => {
      const sheet = await openSheet(from(tga({ bits, packed, fromTop })));
      expect(sheet.side).toBe(SIDE);
      expect(same(await sheet.rows(0, SIDE), wanted())).toBe(true);
      expect(same(await sheet.rows(100, 7), wanted().subarray(100 * SIDE * 4, 107 * SIDE * 4))).toBe(true);
      expect(same(await rowsAt(sheet, SIDE, 30, 5), wanted().subarray(30 * SIDE * 4, 35 * SIDE * 4))).toBe(true);
    });

  it('goes to another size: each texel is the mean of its own, and strips agree with the whole', async () => {
    const sheet = await openSheet(from(tga()));
    const half = await rowsAt(sheet, 128, 0, 128);
    const all = wanted();
    for (const [x, y] of [[0, 0], [31, 90], [127, 127]]) {
      const four = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => all[((y * 2 + v) * SIDE + x * 2 + u) * 4 + 1]);
      expect(half[(y * 128 + x) * 4 + 1]).toBeCloseTo(four.reduce((a, b) => a + b) / 4, -0.5);
    }
    for (const side of [128, 512]) {
      const whole = await rowsAt(sheet, side, 0, side);
      expect(same(await rowsAt(sheet, side, 37, 20), whole.subarray(37 * side * 4, 57 * side * 4))).toBe(true);
      expect(whole.length).toBe(side * side * 4);
    }
    expect((await smallPicture(sheet, 16)).length).toBe(16 * 16 * 4);
  });
});

describe('the .dds of a skin', () => {
  it('BC7 comes out as graphics cards draw it, in every mode', () => {
    const out = decodeBlocks('BC7', new Uint8Array(Buffer.from(BC7_BLOCKS, 'base64')), 32);
    expect(same(out.filter((_, i) => i % 4 < 3), Buffer.from(BC7_COLOURS, 'base64'))).toBe(true);
  });

  it('BC1 and BC3 mix the two colours of each block', () => {
    /* Red and blue, and the four mixes in the first row. */
    const colours = [0x00, 0xf8, 0x1f, 0x00, 0b11100100, 0, 0, 0];
    const row = [255, 0, 0, 255, 0, 0, 255, 255, 170, 0, 85, 255, 85, 0, 170, 255];
    expect([...decodeBlocks('BC1', Uint8Array.from(colours), 4).subarray(0, 16)]).toEqual(row);
    expect([...decodeBlocks('BC3', Uint8Array.from([0, 0, 0, 0, 0, 0, 0, 0, ...colours]), 4).subarray(0, 16)]).toEqual(row);
    /* The other way around there are three, and black. */
    expect([...decodeBlocks('BC1', Uint8Array.from([0x1f, 0x00, 0x00, 0xf8, 0b11100100, 0, 0, 0]), 4).subarray(8, 16)]).toEqual([128, 0, 128, 255, 0, 0, 0, 255]);
  });

  it('is known by its letters or by its number, and gives any rows', async () => {
    const body = (bytes: number) => Uint8Array.from({ length: (SIDE * SIDE * bytes) / 16 }, (_, i) => (i * 31) & 255);
    for (const [format, bytes] of [['DXT1', 8], ['DXT5', 16], [71, 8], [77, 16], [98, 16], [99, 16]] as const) {
      const sheet = await openSheet(from(dds(format, body(bytes))));
      const whole = await sheet.rows(0, SIDE);
      expect(whole.length).toBe(SIDE * SIDE * 4);
      expect(same(await sheet.rows(5, 9), whole.subarray(5 * SIDE * 4, 14 * SIDE * 4))).toBe(true);
    }
  });
});

it('AC-017-5 says what is wrong with a file', async () => {
  const large = tga().slice(0, 100);
  const huge = tga().slice(0, 100);
  [large[12], large[13], large[14], large[15]] = [0, 32, 0, 32];
  [huge[12], huge[13], huge[14], huge[15]] = [0, 64, 0, 64];
  const cases: readonly (readonly [Uint8Array, SheetProblem])[] = [
    [new Uint8Array(4), 'cut short'],
    [tga().slice(0, -1), 'cut short'],
    [tga({ packed: true }).slice(0, 5000), 'cut short'],
    [large, 'cut short'],
    [huge, 'wrong size'],
    [tga({ width: 128 }), 'not square'],
    [tga({ width: 128, height: 128 }), 'wrong size'],
    [tga({ bits: 16 }), 'unknown format'],
    [Uint8Array.from({ length: 5000 }, (_, i) => (i * 37) & 255), 'unknown format'],
    [dds('ATI2', new Uint8Array(SIDE * SIDE)), 'unknown format'],
    [dds(95, new Uint8Array(SIDE * SIDE)), 'unknown format'],
    [dds('DXT1', new Uint8Array(50)), 'cut short'],
    [dds('DXT1', new Uint8Array(50)).slice(0, 100), 'cut short'],
  ];
  for (const [bytes, problem] of cases) expect(await problemOf(bytes)).toBe(problem);
  /* It is not even opened. */
  await expect(openSheet({ size: 300_000_000, read: () => Promise.reject(new Error('It was read.')) })).rejects.toMatchObject({ problem: 'wrong size' });
});

it('AC-017-4 the .blk says which texture each file replaces', () => {
  const text = 'name:t="user"\r\n\r\nreplace_tex{\r\n  from:t="tank_c*"\r\n  to:t="tank.tga"\r\n}\r\n// replace_tex{ from:t="old*" to:t="old.tga" }\r\nReplace_Tex { to:t = su_25.tga; from:t = "su_25_c*" }\r\nreplace_tex{ from:t="only*" }\nset_tex{ from:t="a*" to:t="b.tga" }';
  expect(readBlk(text)).toEqual([{ from: 'tank_c*', to: 'tank.tga' }, { from: 'su_25_c*', to: 'su_25.tga' }]);
  expect(readBlk('nothing')).toEqual([]);
  const started = performance.now();
  readBlk('replace_tex{'.repeat(80_000));
  /* The computers of GitHub are shared and slow. */
  expect(performance.now() - started).toBeLessThan(process.env['CI'] ? 4000 : 1000);
});
