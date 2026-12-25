/** Finds the points close to a place. */
export class Near {
  readonly #from: Int32Array;
  readonly #list: Int32Array;
  readonly #mask: number;

  /** `which` says which of the points count. Good for searches of up to `cell` metres. */
  constructor(
    private readonly points: Float32Array,
    which: Int32Array,
    private readonly cell: number,
  ) {
    const size = 1 << Math.ceil(Math.log2(which.length + 16));
    this.#mask = size - 1;
    this.#from = new Int32Array(size + 1);
    const slots = which.map((i) => this.#slot(Math.floor(points[i * 3] / cell), Math.floor(points[i * 3 + 1] / cell), Math.floor(points[i * 3 + 2] / cell)));
    for (const slot of slots) this.#from[slot + 1]++;
    for (let i = 0; i < size; i++) this.#from[i + 1] += this.#from[i];
    const next = this.#from.slice();
    this.#list = new Int32Array(which.length);
    which.forEach((i, k) => (this.#list[next[slots[k]]++] = i));
  }

  #slot(x: number, y: number, z: number): number {
    return (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & this.#mask;
  }

  /** Every point within `reach`, with the square of its distance. One may come twice. */
  each(x: number, y: number, z: number, reach: number, found: (point: number, square: number) => void): void {
    const { points, cell } = this;
    const most = reach * reach;
    for (let i = Math.floor((x - reach) / cell); i <= Math.floor((x + reach) / cell); i++)
      for (let j = Math.floor((y - reach) / cell); j <= Math.floor((y + reach) / cell); j++)
        for (let k = Math.floor((z - reach) / cell); k <= Math.floor((z + reach) / cell); k++) {
          const slot = this.#slot(i, j, k);
          for (let n = this.#from[slot]; n < this.#from[slot + 1]; n++) {
            const p = this.#list[n];
            const square = (points[p * 3] - x) ** 2 + (points[p * 3 + 1] - y) ** 2 + (points[p * 3 + 2] - z) ** 2;
            if (square <= most) found(p, square);
          }
        }
  }

  /** The closest one that `fits`, or -1. */
  closest(x: number, y: number, z: number, reach: number, fits?: (point: number) => boolean): number {
    let best = -1;
    let least = Infinity;
    this.each(x, y, z, reach, (point, square) => {
      if (square < least && (!fits || fits(point))) {
        least = square;
        best = point;
      }
    });
    return best;
  }
}

export const indicesOf = (count: number, fits: (i: number) => boolean): Int32Array => {
  const list = new Int32Array(count);
  let n = 0;
  for (let i = 0; i < count; i++) if (fits(i)) list[n++] = i;
  return list.slice(0, n);
};

export const dot = (a: Float32Array, i: number, b: Float32Array, j: number): number => a[i * 3] * b[j * 3] + a[i * 3 + 1] * b[j * 3 + 1] + a[i * 3 + 2] * b[j * 3 + 2];
