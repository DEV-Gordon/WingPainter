import { rgb } from './maths';
import type { PositionMap } from './map';
import type { SkinLayer } from './project';

/* A skin that is already painted. It is the only thing that is read by texel, and not by point. */

/** A sheet, or some rows of it, as wide as the map it goes on. RGBA from top to bottom, without transparency. */
export interface SheetPicture {
  readonly width: number;
  readonly firstRow: number;
  readonly rgba: Uint8ClampedArray;
}

/** Changes a colour, from 0 to 255 in each channel. */
export type Adjust = (rgb: Float64Array) => void;

const within = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
const greyOf = (r: number, g: number, b: number) => 0.3 * r + 0.59 * g + 0.11 * b;

/** Null if nothing changes: then every colour comes out exactly as it was. */
export const adjustOf = ({ brightness, contrast, saturation, tint }: Pick<SkinLayer, 'brightness' | 'contrast' | 'saturation' | 'tint'>): Adjust | null => {
  if (!brightness && !contrast && !saturation && !tint.amount) return null;
  const light = brightness / 100;
  const steep = contrast < 0 ? 1 + contrast / 100 : 1 + contrast / 50;
  /* The colours of a picture are whole numbers: these two are worked out once for each. */
  const table = Float64Array.from({ length: 256 }, (_, v) => within(((light < 0 ? v * (1 + light) : v + (255 - v) * light) - 128) * steep + 128));
  const lively = 1 + saturation / 100;
  const amount = tint.amount / 100;
  const ink = rgb(tint.color);
  /* A tint keeps how light each point is. */
  const weight = 1 / Math.max(40, greyOf(ink[0], ink[1], ink[2]));
  const mixes = saturation !== 0 || amount > 0;
  return (px) => {
    const r = table[px[0]];
    const g = table[px[1]];
    const b = table[px[2]];
    if (!mixes) {
      px[0] = r;
      px[1] = g;
      px[2] = b;
      return;
    }
    const grey = greyOf(r, g, b);
    const full = grey * weight;
    const [x, y, z] = [within(grey + (r - grey) * lively), within(grey + (g - grey) * lively), within(grey + (b - grey) * lively)];
    px[0] = x + (within(ink[0] * full) - x) * amount;
    px[1] = y + (within(ink[1] * full) - y) * amount;
    px[2] = z + (within(ink[2] * full) - z) * amount;
  };
};

/** Reads a picture where a map has its texels. */
export const pictureReader = (map: PositionMap, { width, firstRow, rgba }: SheetPicture, adjust: Adjust | null): ((texel: number, out: Float64Array) => boolean) => {
  if (width !== map.width) throw new RangeError('The picture of the skin does not match the map.');
  const from = (map.firstRow - firstRow) * width;
  return (texel, out) => {
    const i = (from + texel) * 4;
    if (i < 0 || i >= rgba.length) return false;
    out[0] = rgba[i];
    out[1] = rgba[i + 1];
    out[2] = rgba[i + 2];
    adjust?.(out);
    return true;
  };
};
