import type { Lettering } from '@wingpainter/engine';

/** Lettering for numbers and text. Highway, Eastern, Poster and Slab also write in Cyrillic. */
const FONTS: Readonly<Record<string, string>> = {
  Condensed: "800 @ 'WP Condensed'",
  Slim: "700 @ 'WP Condensed'",
  Stencil: "400 @ 'WP Stencil'",
  Field: "700 @ 'WP Stardos'",
  Angular: "700 @ 'WP Chakra'",
  Cockpit: '700 @ B612',
  Marker: "400 @ 'WP Marker'",
  Script: "400 @ 'WP Yellowtail'",
  Highway: "800 @ 'WP Overpass'",
  Eastern: "400 @ 'WP Russo'",
  Poster: "700 @ 'WP Oswald'",
  Slab: "800 @ 'WP Slab'",
};
export const FONT_NAMES: readonly string[] = Object.keys(FONTS);
export const fontOf = (name: string, pixels: number) => `${(FONTS[name] ?? FONTS['Condensed']).replace('@', `${pixels}px`)}, 'Arial Narrow', sans-serif`;

/** Loads what a text needs of a font: Cyrillic comes in a file of its own, and only when it is asked for. */
export const loadFont = (font: string, text: string): Promise<unknown> => document.fonts.load(fontOf(font, 40), text || '0');

/** Draws one or more lines, centred. The font must be loaded. `digit` is the height of a digit, in pixels. */
export const drawLettering = (text: string, style: Lettering): { canvas: HTMLCanvasElement; digit: number } => {
  const canvas = document.createElement('canvas');
  const x = canvas.getContext('2d', { willReadFrequently: true });
  if (!x) throw new Error('This browser cannot draw text.');
  const lines = (text || ' ').split('\n').slice(0, 6).map((line) => line || ' ');
  const widest = (pixels: number) => {
    x.font = fontOf(style.font, pixels);
    return Math.max(20, ...lines.map((line) => x.measureText(line).width));
  };
  let pixels = 200;
  let width = widest(pixels);
  if (width > 1900) {
    pixels = Math.max(24, Math.floor((pixels * 1900) / width));
    width = widest(pixels);
  }
  const cap = x.measureText('0').actualBoundingBoxAscent;
  const all = lines.map((line) => x.measureText(line));
  const above = Math.max(cap, ...all.map((m) => m.actualBoundingBoxAscent));
  const below = Math.max(0, ...all.map((m) => m.actualBoundingBoxDescent));
  const gap = Math.max(x.measureText('0HЖ').actualBoundingBoxAscent * 1.32, above + below + pixels * 0.06);
  const outline = style.outline * 0.002 * pixels;
  const padding = Math.ceil(outline / 2 + 14);

  canvas.width = Math.ceil(width + padding * 2);
  canvas.height = Math.ceil(above + below + gap * (lines.length - 1) + padding * 2);
  /* A new size clears every setting. */
  x.font = fontOf(style.font, pixels);
  x.textAlign = 'center';
  x.lineJoin = 'round';
  x.fillStyle = style.ink;
  x.strokeStyle = style.edge;
  x.lineWidth = outline;
  const each = (draw: (line: string, left: number, top: number) => void) => lines.forEach((line, i) => draw(line, canvas.width / 2, padding + above + gap * i));
  if (outline) each((line, left, top) => x.strokeText(line, left, top));
  each((line, left, top) => x.fillText(line, left, top));
  return { canvas, digit: cap };
};
