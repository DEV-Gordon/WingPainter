import type { MarkImage } from '@wingpainter/engine';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/** Cuts a square or a circle, fades the edge and adds the border. Changes the pixels it receives. */
export const finishEdge = (rgba: Uint8ClampedArray, width: number, height: number, { shape, softness = 0, border = 0, borderColor = '#f4f4f0' }: MarkImage): void => {
  const half = Math.min(width, height) / 2;
  const fade = Math.max(1.5, (softness / 100) * half);
  const wide = shape === 'Original' ? 0 : (border / 100) * half;
  const color = channels(borderColor);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const u = x + 0.5;
      const v = y + 0.5;
      const inside = shape === 'Circle' ? half - Math.hypot(u - width / 2, v - height / 2) : Math.min(u, v, width - u, height - v);
      if (inside < wide) rgba.set([...color, 255], i);
      const t = Math.max(0, Math.min(1, inside / fade));
      rgba[i + 3] *= t * t * (3 - 2 * t);
    }
};

/** The picture of an image: cut, flipped and with its edge. */
export const drawImage = (picture: CanvasImageSource & { readonly width: number; readonly height: number }, image: MarkImage): HTMLCanvasElement => {
  const cut = image.shape !== 'Original';
  const side = Math.min(picture.width, picture.height);
  const canvas = document.createElement('canvas');
  const width = (canvas.width = cut ? side : picture.width);
  const height = (canvas.height = cut ? side : picture.height);
  const x = canvas.getContext('2d', { willReadFrequently: true });
  if (!x) throw new Error('This browser cannot draw pictures.');
  if (image.flipped) {
    x.translate(width, 0);
    x.scale(-1, 1);
  }
  x.drawImage(picture, (width - picture.width) / 2, (height - picture.height) / 2);
  if (cut || image.softness) {
    const pixels = x.getImageData(0, 0, width, height);
    finishEdge(pixels.data, width, height, image);
    x.putImageData(pixels, 0, 0);
  }
  return canvas;
};
