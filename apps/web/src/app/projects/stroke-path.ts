import type { Touch } from '../viewer/viewer';

/** Points closer than this, in metres, or than this part of the radius, add nothing. */
const CLOSEST = 0.008;
const CLOSE = 0.12;
/** How much farther than it looks a point may be from the one before. Beyond it, it is on another part. */
const STEEP = 5;
const GAP = 0.12;

/** To the millimetre. */
const short = (v: number) => Math.round(v * 1000) / 1000;
const between = (a: Touch, b: Touch) => Math.hypot(...a.point.map((v, i) => v - b.point[i]));

/** Joins the points of the skin that a pointer goes through, and cuts the line where it jumps to another part. */
export class StrokePath {
  readonly numbers: number[] = [];
  /** The last point, and the last one that is in the path. */
  #last: Touch | null = null;
  #kept: Touch | null = null;

  constructor(private readonly radius: number) {}

  /** `pixels` is how far on the screen it is from the one before. Null is outside the aircraft. */
  add(touch: Touch | null, pixels: number): void {
    const last = this.#last;
    this.#last = touch;
    if (!touch) return;
    const joins = last && between(last, touch) <= pixels * Math.max(last.metresPerPixel, touch.metresPerPixel) * STEEP + GAP;
    if (joins && this.#kept && between(this.#kept, touch) < Math.max(CLOSEST, this.radius * CLOSE)) return;
    this.#kept = touch;
    this.numbers.push(...touch.point.map(short), short(touch.normal[1]), short(touch.normal[2]), joins ? 0 : 1);
  }
}
