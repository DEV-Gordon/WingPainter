import { makeNoise, mulberry, type Noise, type Random } from './random';

/** Which colour of the camouflage (0 to 3) a point in space takes. */
export type PatternFn = (x: number, y: number, z: number) => number;

interface Pattern {
  readonly colors: readonly string[];
  readonly make: (n: Noise, random: Random) => PatternFn;
}

/** Remainder that is never negative. */
const wrap = (v: number, size: number) => ((v % size) + size) % size;

const definitions = {
  Solid: { colors: ['#8b9294'], make: () => () => 0 },
  'Two-tone': {
    colors: ['#b09e78', '#5c6e4e'],
    make: (n, random) => {
      const o = random() * 90;
      const w = 4.6 + random() * 1.6;
      const k = random() < 0.5 ? -0.35 : 0.35;
      return (x, y, z) => Math.floor((x + z * k + o + 2.6 * n(x * 0.3 + o, y * 0.3, z * 0.3)) / w) & 1;
    },
  },
  Blotches: {
    colors: ['#b09e78', '#5c6e4e', '#4a4236'],
    make: (n, random) => {
      const o = random() * 90;
      return (x, y, z) => (n(x * 0.42 + o, y * 0.42, z * 0.42) > 0.13 ? 2 : n(x * 0.38, y * 0.38 + o, z * 0.38) > 0.06 ? 1 : 0);
    },
  },
  Woodland: {
    colors: ['#a3966f', '#56683f', '#5b4636', '#23261f'],
    make: (n, random) => {
      const o = random() * 90;
      return (x, y, z) => {
        const a = x + 0.55 * n(x * 1.3, y * 1.3, z * 1.3 + o);
        const b = z + 0.55 * n(x * 1.3 + o, y * 1.3, z * 1.3);
        if (n(a * 0.62, y * 0.9, b * 1.15 + o) > 0.24) return 3;
        if (n(a * 0.55 + o, y * 0.7, b * 0.85) > 0.13) return 2;
        return n(a * 0.5, y * 0.7 + o, b * 0.8) > -0.03 ? 1 : 0;
      };
    },
  },
  Stripes: {
    colors: ['#b09e78', '#5c6e4e', '#4a4236'],
    make: (n, random) => {
      const o = random() * 90;
      const k = (random() < 0.5 ? -1 : 1) * (0.35 + random() * 0.5);
      return (x, y, z) => {
        const v = wrap(x + Math.abs(z) * k + y * 0.5 + o + 0.7 * n(x * 0.5, y * 0.5, z * 0.5 + o), 3.1);
        return v < 0.95 ? 1 : v > 1.7 && v < 2.3 ? 2 : 0;
      };
    },
  },
  Tiger: {
    colors: ['#b79a5e', '#3a3428'],
    make: (n, random) => {
      const o = random() * 90;
      return (x, y, z) => {
        const w = 0.9 * n(x * 0.5, y * 0.6, z * 0.5 + o);
        return n(x * 1.9 + w * 2.2 + o, y * 0.5, z * 0.42 + w) > 0.12 ? 1 : 0;
      };
    },
  },
  /** Straight-edged cells around scattered points. */
  Splinter: {
    colors: ['#8d9a86', '#53614f', '#39423b'],
    make: (n, random) => {
      const c = 1.55;
      const o = Math.floor(random() * 200);
      return (x, y, z) => {
        x = x / c + z * 0.18;
        z = z / c - x * 0.12;
        y = y / (c * 1.4);
        const X = Math.floor(x);
        const Y = Math.floor(y);
        const Z = Math.floor(z);
        let best = 1e9;
        let id = 0;
        for (let i = -1; i < 2; i++)
          for (let j = -1; j < 2; j++)
            for (let k = -1; k < 2; k++) {
              const a = X + i + o;
              const b = Y + j;
              const d = Z + k;
              const dx = X + i + n.hash(a, b, d) / 255 - x;
              const dy = Y + j + n.hash(a + 57, b, d) / 255 - y;
              const dz = Z + k + n.hash(a, b, d + 91) / 255 - z;
              const q = dx * dx + dy * dy + dz * dz;
              if (q < best) {
                best = q;
                id = n.hash(a + 13, b + 7, d);
              }
            }
        return id % 3;
      };
    },
  },
  Digital: {
    colors: ['#9aa39c', '#6e7a75', '#4b5654', '#2f3836'],
    make: (n, random) => {
      const o = random() * 90;
      const q = 0.24;
      return (x, y, z) => {
        x = Math.floor(x / q) * q;
        y = Math.floor(y / q) * q;
        z = Math.floor(z / q) * q;
        const v = n(x * 0.55 + o, y * 0.55, z * 0.55) + 0.55 * n(x * 1.7, y * 1.7 + o, z * 1.7);
        return v > 0.3 ? 3 : v > 0.06 ? 2 : v > -0.2 ? 1 : 0;
      };
    },
  },
  Speckle: {
    colors: ['#8a8f63', '#4f6240', '#5a4433', '#22251f'],
    make: (n, random) => {
      const o = random() * 90;
      return (x, y, z) => {
        const c = 0.35 * n(x * 0.5 + o, y * 0.5, z * 0.5);
        if (n(x * 2.6, y * 2.6, z * 2.6 + o) + c > 0.4) return 3;
        if (n(x * 2.1 + o, y * 2.1, z * 2.1) - c > 0.3) return 2;
        return n(x * 1.8, y * 1.8 + o, z * 1.8) + c > 0.08 ? 1 : 0;
      };
    },
  },
  Hexagon: {
    colors: ['#a7b0b5', '#7f8b92', '#59656d'],
    make: (n, random) => {
      const o = random() * 90;
      const s = 0.42;
      return (x, y, z) => {
        const u = x / s;
        const v = (z + (z < 0 ? -y : y) * 0.9) / s;
        const q = (u * 2) / 3;
        const t = -u / 3 + 0.57735 * v;
        let a = Math.round(q);
        let c = Math.round(t);
        const b = Math.round(-q - t);
        const da = Math.abs(a - q);
        const dc = Math.abs(c - t);
        const db = Math.abs(b + q + t);
        if (da > dc && da > db) a = -b - c;
        else if (dc > db) c = -a - b;
        const e = n(a * 0.23 + o, c * 0.23, 0.5) * 1.3 + (n.hash(a + 128, c + 128, 3) / 255 - 0.5) * 0.7;
        return e > 0.17 ? 2 : e > -0.15 ? 1 : 0;
      };
    },
  },
  Waves: {
    colors: ['#8fb0c0', '#5d8398', '#365568'],
    make: (n, random) => {
      const o = random() * 90;
      const f = 0.8 + random() * 0.5;
      return (x, y, z) => {
        const v = wrap(Math.abs(z) + y * 1.2 + 0.42 * Math.sin(x * f * 1.7 + o) + 0.6 * n(x * 0.4 + o, y * 0.4, z * 0.4) + o, 2.4);
        return v < 0.8 ? 0 : v < 1.6 ? 1 : 2;
      };
    },
  },
  Mottle: {
    colors: ['#93a0a3', '#4e5a52'],
    make: (n, random) => {
      const o = random() * 90;
      return (x, y, z) => (n(x * 1.35 + o, y * 1.35, z * 1.35) + 0.3 * n(x * 3.1, y * 3.1 + o, z * 3.1) > 0.2 ? 1 : 0);
    },
  },
} satisfies Record<string, Pattern>;

export type PatternName = keyof typeof definitions;
export const PATTERNS: Readonly<Record<PatternName, Pattern>> = definitions;
export const PATTERN_NAMES = Object.keys(definitions) as PatternName[];

/** The seed of a pattern nobody has changed yet. */
export const defaultSeed = (name: PatternName) => 100 + PATTERN_NAMES.indexOf(name) * 37;

export const patternFn = (name: PatternName, seed: number): PatternFn => {
  const random = mulberry((seed * 7919 + 17) | 0);
  const noise = makeNoise(random);
  return PATTERNS[name].make(noise, random);
};
