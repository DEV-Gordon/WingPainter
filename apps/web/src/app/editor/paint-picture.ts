import { ChangeDetectionStrategy, Component, effect, type ElementRef, input, viewChild } from '@angular/core';
import type { FillStroke, PathStroke, Stroke } from '@wingpainter/engine';

const WIDTH = 88;
const HEIGHT = 64;
/** Room for the drawing, and the least it shows, in metres. */
const ROOM = [80, 56] as const;
const LEAST = 0.3;
/** It waits this long after the last change: a layer can hold thousands of strokes. */
const SETTLED = 120;

type Plain = PathStroke | FillStroke;
const flat = (strokes: readonly Stroke[]): Plain[] => strokes.flatMap((s) => (s.tool === 'group' ? flat(s.strokes) : [s]));

/** A small drawing of a paint layer, from the side or from above: from where most of it is seen. */
const draw = (x: CanvasRenderingContext2D, layer: readonly Stroke[]): void => {
  const strokes = flat(layer);
  let up = 0;
  let points = 0;
  for (const s of strokes)
    if (s.tool !== 'fill')
      for (let i = 0; i < s.path.length; i += 6) {
        points++;
        if (Math.abs(s.path[i + 3]) > 0.6) up++;
      }
  const v = up > points / 2 ? 2 : 1;
  let [left, right, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (const s of strokes)
    if (s.tool !== 'fill')
      for (let i = 0; i < s.path.length; i += 6) {
        left = Math.min(left, s.path[i] - s.radius);
        right = Math.max(right, s.path[i] + s.radius);
        low = Math.min(low, s.path[i + v] - s.radius);
        high = Math.max(high, s.path[i + v] + s.radius);
      }
  if (!points) left = right = low = high = 0;
  const scale = Math.min(ROOM[0] / Math.max(LEAST, right - left), ROOM[1] / Math.max(LEAST, high - low));
  const across = (a: number) => WIDTH / 2 + (a - (left + right) / 2) * scale;
  const down = (b: number) => HEIGHT / 2 - (b - (low + high) / 2) * scale;

  x.globalAlpha = 1;
  x.globalCompositeOperation = 'source-over';
  x.clearRect(0, 0, WIDTH, HEIGHT);
  x.lineCap = x.lineJoin = 'round';
  for (const s of strokes) {
    x.globalAlpha = Math.max(0.35, s.strength);
    x.globalCompositeOperation = s.tool === 'eraser' ? 'destination-out' : 'source-over';
    x.strokeStyle = x.fillStyle = s.color ?? '#000000';
    if (s.tool === 'fill') {
      x.fillRect(0, 0, WIDTH, HEIGHT);
      continue;
    }
    x.lineWidth = Math.max(1.5, s.radius * 2 * scale);
    x.beginPath();
    for (let i = 0; i < s.path.length; i += 6) {
      const [a, b] = [across(s.path[i]), down(s.path[i + v])];
      if (s.path[i + 5]) x.moveTo(a, b);
      x.lineTo(a + (s.path[i + 5] ? 0.01 : 0), b);
    }
    x.stroke();
  }
};

@Component({
  selector: 'wp-paint-picture',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #canvas width="${WIDTH}" height="${HEIGHT}" aria-hidden="true"></canvas>`,
  styles: ':host { display: block; background: var(--well); } canvas { display: block; width: 100%; height: 100%; }',
})
export class PaintPicture {
  readonly strokes = input.required<readonly Stroke[]>();
  protected readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect((onCleanup) => {
      const strokes = this.strokes();
      const x = this.canvas().nativeElement.getContext('2d');
      const waiting = setTimeout(() => x && draw(x, strokes), SETTLED);
      onCleanup(() => clearTimeout(waiting));
    });
  }
}
