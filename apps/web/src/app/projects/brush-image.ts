import { BRUSH_SIDE } from '@wingpainter/engine';

/** Without transparency, how far from its border the drawing has to stand out, of 255. */
const STANDS_OUT = 24;
/** Of the strongest, what is taken for nothing: the noise of a photo or of a JPG. */
const FAINT = 0.12;
const NEARLY_ALL = 0.88;
/** What a point has to cover to be part of the drawing, when its empty border is cut away. */
const SEEN = 0.1;
/** Looks at the image for each point of the drawing, each way. */
const LOOKS = 4;
/** Empty points around the drawing. */
const MARGIN = 1;

/** What each point of an image covers, from 0 to 1. Null if it has a single tone. */
const coverage = (rgba: Uint8ClampedArray, width: number, height: number): Float32Array | null => {
  const count = width * height;
  const cover = new Float32Array(count);
  let clear = 0;
  for (let i = 0; i < count; i++) if (rgba[i * 4 + 3] < 128) clear++;
  /* A few soft corners are not a drawing. */
  if (clear > count / 200) return cover.map((_, i) => rgba[i * 4 + 3] / 255);
  const light = cover.map((_, i) => 0.299 * rgba[i * 4] + 0.587 * rgba[i * 4 + 1] + 0.114 * rgba[i * 4 + 2]);
  const edge: number[] = [];
  for (let x = 0; x < width; x++) edge.push(light[x], light[count - width + x]);
  for (let y = 0; y < height; y++) edge.push(light[y * width], light[y * width + width - 1]);
  const border = edge.sort((a, b) => a - b)[edge.length >> 1];
  const far = light.map((v) => Math.abs(v - border));
  const most = far.reduce((a, b) => Math.max(a, b), 0);
  if (most < STANDS_OUT) return null;
  return far.map((v) => Math.min(1, Math.max(0, (v / most - FAINT) / (NEARLY_ALL - FAINT))));
};

/** The drawing of a tip, from an image: `BRUSH_SIDE` rows of what each point covers. Null if the image would leave nothing. */
export const coverFrom = (rgba: Uint8ClampedArray, width: number, height: number): Uint8Array | null => {
  const cover = coverage(rgba, width, height);
  if (!cover) return null;
  let [left, top, right, bottom] = [width, height, -1, -1];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (cover[y * width + x] < SEEN) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = y;
    }
  if (right < 0) return null;
  const [wide, high] = [right - left + 1, bottom - top + 1];
  /* Pixels of the image in each point of the drawing. */
  const scale = Math.max(wide, high) / (BRUSH_SIDE - 2 * MARGIN);
  const read = (x: number, y: number) => {
    if (x < left - 0.5 || y < top - 0.5 || x > right + 0.5 || y > bottom + 0.5) return 0;
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const at = (i: number, j: number) => cover[Math.min(bottom, Math.max(top, j)) * width + Math.min(right, Math.max(left, i))];
    return (at(x0, y0) * (1 - x + x0) + at(x0 + 1, y0) * (x - x0)) * (1 - y + y0) + (at(x0, y0 + 1) * (1 - x + x0) + at(x0 + 1, y0 + 1) * (x - x0)) * (y - y0);
  };
  const drawing = new Uint8Array(BRUSH_SIDE * BRUSH_SIDE);
  for (let j = 0; j < BRUSH_SIDE; j++)
    for (let i = 0; i < BRUSH_SIDE; i++) {
      let sum = 0;
      for (let n = 0; n < LOOKS * LOOKS; n++) {
        const [u, v] = [i + ((n % LOOKS) + 0.5) / LOOKS, j + (Math.floor(n / LOOKS) + 0.5) / LOOKS];
        sum += read(left + (wide - 1) / 2 + (u - BRUSH_SIDE / 2) * scale, top + (high - 1) / 2 + (v - BRUSH_SIDE / 2) * scale);
      }
      drawing[j * BRUSH_SIDE + i] = Math.round((sum / (LOOKS * LOOKS)) * 255);
    }
  return drawing;
};
