import { describe, expect, it } from 'vitest';
import { ANGLES, FIRST, fitting, fourViews, readChoices, slugOf, wayOf } from '../src/app/picture/layout';
import { packWebm } from '../src/app/picture/webm';

describe('the layout of a picture', () => {
  it.each([
    ['long', { length: 60, height: 8, span: 20 }],
    ['wide', { length: 15, height: 4, span: 60 }],
    ['tall', { length: 10, height: 30, span: 10 }],
  ])('AC-015-2 AC-015-7 the four views of a %s aircraft fit, with one scale', (_, aircraft) => {
    for (const [width, height] of [[1920, 1080], [1080, 1080], [3840, 2160]]) {
      const { metresPerPixel, cells } = fourViews(width, height, aircraft);
      for (const { view, x, y, width: w, height: h } of cells) {
        expect(aircraft.length / metresPerPixel).toBeLessThanOrEqual(w);
        expect((view === 'Top' || view === 'Below' ? aircraft.span : aircraft.height) / metresPerPixel).toBeLessThanOrEqual(h);
        expect(x + w).toBeLessThanOrEqual(width);
        expect(y + h).toBeLessThanOrEqual(height);
      }
    }
  });

  it('AC-015-8 a long name gets smaller letters, and a short one no larger', () => {
    expect(fitting(36, 900, (pixels) => pixels * 40)).toBeCloseTo(22.5);
    expect(fitting(36, 900, (pixels) => pixels * 3)).toBe(36);
  });

  it('gives every angle a file name of its own', () => {
    const names = ANGLES.flatMap((angle) => [slugOf({ angle, side: 'Left' }), slugOf({ angle, side: 'Right' })]);
    expect(new Set(names).size).toBe(10);
    expect(names.every((name) => /^[a-z_]+$/.test(name))).toBe(true);
    expect(wayOf({ angle: 'Three quarters', side: 'Left' }).from[2]).toBeLessThan(0);
  });

  it('takes the usual choice for whatever is missing or strange', () => {
    expect(readChoices(null)).toEqual(FIRST);
    expect(readChoices({ angle: 'Top', size: '1 × 1', color: 'red', label: 'yes' })).toEqual({ ...FIRST, angle: 'Top' });
  });
});

it('AC-015-11 the video says how long it is, and begins with a whole picture', () => {
  const file = packWebm('VP9', 1280, 720, 8000, [
    { bytes: Uint8Array.of(1, 2, 3), milliseconds: 0, whole: true },
    { bytes: Uint8Array.of(4), milliseconds: 33, whole: false },
    { bytes: Uint8Array.of(5), milliseconds: 1000, whole: true },
  ]);
  expect([...file.subarray(0, 4)]).toEqual([0x1a, 0x45, 0xdf, 0xa3]);
  const found = Buffer.from(file).toString('latin1');
  expect(found).toContain('V_VP9');
  const duration = Buffer.alloc(8);
  duration.writeDoubleBE(8000);
  expect(found).toContain(duration.toString('latin1'));
  /* One group for each whole picture. */
  expect(found.split('\x1f\x43\xb6\x75')).toHaveLength(3);
});
