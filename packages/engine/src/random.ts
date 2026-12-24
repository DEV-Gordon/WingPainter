/** Random numbers that are the same everywhere for the same seed (mulberry32). */
export type Random = () => number;

export const mulberry = (seed: number): Random => {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Smooth noise in space, about -1 to 1, with a hash of whole coordinates (0 to 255). */
export interface Noise {
  (x: number, y: number, z: number): number;
  hash(x: number, y: number, z: number): number;
}

const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
const mix = (t: number, a: number, b: number) => a + t * (b - a);
const slope = (hash: number, x: number, y: number, z: number) => {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return (h & 1 ? -u : u) + (h & 2 ? -v : v);
};

export const makeNoise = (random: Random): Noise => {
  const shuffled = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const p = new Uint8Array(512);
  for (let i = 0; i < 512; i++) p[i] = shuffled[i & 255];

  const noise = (x: number, y: number, z: number) => {
    let X = Math.floor(x);
    let Y = Math.floor(y);
    let Z = Math.floor(z);
    x -= X;
    y -= Y;
    z -= Z;
    X &= 255;
    Y &= 255;
    Z &= 255;
    const u = fade(x);
    const v = fade(y);
    const w = fade(z);
    const A = p[X] + Y;
    const B = p[X + 1] + Y;
    const a = p[A] + Z;
    const b = p[A + 1] + Z;
    const c = p[B] + Z;
    const d = p[B + 1] + Z;
    return mix(
      w,
      mix(v, mix(u, slope(p[a], x, y, z), slope(p[c], x - 1, y, z)), mix(u, slope(p[b], x, y - 1, z), slope(p[d], x - 1, y - 1, z))),
      mix(
        v,
        mix(u, slope(p[a + 1], x, y, z - 1), slope(p[c + 1], x - 1, y, z - 1)),
        mix(u, slope(p[b + 1], x, y - 1, z - 1), slope(p[d + 1], x - 1, y - 1, z - 1)),
      ),
    );
  };
  return Object.assign(noise, { hash: (x: number, y: number, z: number) => p[p[p[x & 255] + (y & 255)] + (z & 255)] });
};
