import { insideText } from './glyphs';
import { rgb, type Rgb } from './maths';
import { BODY, SURFACES, TAIL, WING, type PositionMap } from './map';
import type { SpanLine } from './platform';
import type { DrawnShape, Lean, ShapeStroke, Sides, SignShape } from './project';

/* Exact shapes. Each one is a function of a point of the skin, so it is as sharp as the map it lands on. */

/** From where to where a shape may be, along each axis. */
type Box = readonly [low: readonly [number, number, number], high: readonly [number, number, number]];

/** Leaves in `out` what a shape puts on a point: its colour already multiplied by its coverage, and the coverage from 0 to 1. False if nothing. */
type Sample = (k: number, x: number, y: number, z: number, out: Float64Array) => boolean;

export interface PlacedShape {
  readonly boxes: readonly Box[];
  readonly sample: Sample;
}

const FAR = Infinity;
const ANYWHERE: Box = [[-FAR, -FAR, -FAR], [FAR, FAR, FAR]];

const onSide = (sides: Sides, z: number) => sides === 'Both' || (sides === 'Right' ? z >= 0 : z < 0);
/** `Right` is the box as it is, and `Left` its reflection. */
const boxesOf = (sides: Sides, [low, high]: Box): Box[] => [
  ...(sides === 'Left' ? [] : [[low, high] as const]),
  ...(sides === 'Right' ? [] : [[[low[0], low[1], -high[2]], [high[0], high[1], -low[2]]] as const]),
];

/** The value of a line at a station. It goes on straight past its ends. */
const lineAt = (line: SpanLine, at: number, out: { value: number; slope: number }) => {
  let i = 1;
  while (i < line.length - 1 && line[i][0] < at) i++;
  const [a, b] = [line[i - 1], line[i]];
  out.slope = (b[1] - a[1]) / (b[0] - a[0] || 1);
  out.value = a[1] + (at - a[0]) * out.slope;
};

/** How far from the middle a fin is at a height. */
const leanAt = ([y0, z0, y1, z1]: Lean, y: number) => z0 + ((y - y0) * (z1 - z0)) / (y1 - y0 || 1);
/** Skin of a tail farther than this from its fin belongs to something else, such as an elevator. */
const FIN_THICK = 0.3;

/** How much of a texel lies inside, for a point `d` metres inside the edge. A soft edge goes inwards. */
const edge = (d: number, step: number, soft = 0) => {
  const wide = Math.max(step, soft);
  const f = Math.max(0, Math.min(1, (d + step / 2) / wide));
  return soft > step ? f * f * (3 - 2 * f) : f;
};

/** Skin that faces the shape less than this is left alone, as with the marks. */
const FACES_SIDE = 0.12;
const FACES_UP = 0.45;

const at = { u: 0, v: 0 };
/**
 * Where a point of the skin falls on a shape, in metres from its middle, left in `at`. The one on the other side is its
 * reflection. Gives 1 on its own side, 2 on the other one, and 0 where the shape does not land.
 */
const lands = (q: DrawnShape | SignShape, x: number, y: number, z: number, ny: number, nz: number, turn: readonly [number, number]): 0 | 1 | 2 => {
  const centred = q.axis !== 'side' && Math.abs(q.z) < 0.3;
  const home = q.z < 0 ? -1 : 1;
  for (let i = 0; i < (q.bothSides && !centred ? 2 : 1); i++) {
    const zz = i ? -z : z;
    let du: number;
    let dv: number;
    if (q.axis === 'side') {
      if ((i ? -nz : nz) * home < FACES_SIDE || Math.abs(zz - q.z) > q.reach) continue;
      du = home * (x - q.x);
      dv = y - q.y;
    } else {
      const up = q.axis === 'top' ? 1 : -1;
      if (ny * up < FACES_UP || Math.abs(y - q.y) > q.reach) continue;
      du = up * (zz - q.z);
      dv = x - q.x;
    }
    const u = du * turn[0] - dv * turn[1];
    const v = du * turn[1] + dv * turn[0];
    if (Math.abs(u) > q.width / 2 + 0.1 || Math.abs(v) > q.height / 2 + 0.1) continue;
    at.u = u;
    at.v = v;
    return i ? 2 : 1;
  }
  return 0;
};

const turnOf = ({ rotation }: { readonly rotation: number }) => [Math.cos((rotation * Math.PI) / 180), Math.sin((rotation * Math.PI) / 180)] as const;

/** Whether a drawn shape or a sign covers a point of the skin, by the box around it: its own copy, the other one, or none. */
export const shapeAt = (shape: DrawnShape | SignShape, [x, y, z]: readonly [number, number, number], [, ny, nz]: readonly [number, number, number]): 'home' | 'copy' | null => {
  const found = lands(shape, x, y, z, ny, nz, turnOf(shape));
  return !found || Math.abs(at.u) > shape.width / 2 || Math.abs(at.v) > shape.height / 2 ? null : found === 1 ? 'home' : 'copy';
};

type Inside = (u: number, v: number) => number;

/** How far inside a polygon without dents, with its corners clockwise. */
const insidePolygon = (corners: readonly (readonly [number, number])[]): Inside => {
  const sides = corners.map(([x, y], i) => {
    const [a, b] = corners[(i + 1) % corners.length];
    const long = Math.hypot(a - x, b - y) || 1;
    return [x, y, (b - y) / long, -(a - x) / long] as const;
  });
  return (u, v) => {
    let least = FAR;
    for (const [x, y, nx, ny] of sides) least = Math.min(least, (u - x) * nx + (v - y) * ny);
    return least;
  };
};

const insideBox = (a: number, b: number, round = 0): Inside => (u, v) => {
  const x = Math.abs(u) - a + round;
  const y = Math.abs(v) - b + round;
  return round - Math.hypot(Math.max(0, x), Math.max(0, y)) - Math.min(0, Math.max(x, y));
};

const insideOf = ({ shape, width, height, corners = 6, round = 0 }: DrawnShape): Inside => {
  const a = width / 2;
  const b = height / 2;
  switch (shape) {
    case 'Rectangle':
      return insideBox(a, b, (round / 100) * Math.min(a, b));
    case 'Ellipse':
      return (u, v) => {
        const f = Math.hypot(u / a, v / b);
        return f < 1e-6 ? Math.min(a, b) : (f * (1 - f)) / Math.hypot(u / (a * a), v / (b * b));
      };
    case 'Triangle':
      return insidePolygon([[0, b], [a, -b], [-a, -b]]);
    case 'Polygon':
      return insidePolygon(Array.from({ length: corners }, (_, i) => [a * Math.sin((i * 2 * Math.PI) / corners), b * Math.cos((i * 2 * Math.PI) / corners)] as const));
  }
};

const mix = (out: Float64Array, color: Rgb, v: number) => {
  /* On top of what there is. */
  for (let c = 0; c < 3; c++) out[c] = out[c] * (1 - v) + color[c] * v;
  out[3] = out[3] * (1 - v) + v;
};

type Draw = (u: number, v: number, out: Float64Array) => void;

const drawnInk = (q: DrawnShape, step: number): Draw => {
  const inside = insideOf(q);
  const fill = q.color ? rgb(q.color) : null;
  const line = q.border ? { color: rgb(q.border.color), width: q.border.width } : null;
  const soft = ((q.softness ?? 0) / 100) * Math.min(q.width, q.height) * 0.5;
  return (u, v, out) => {
    const d = inside(u, v);
    const all = edge(d, step, soft);
    const inner = line ? Math.min(all, edge(d - line.width, step)) : all;
    const rim = all - inner;
    const body = fill ? inner : 0;
    for (let c = 0; c < 3; c++) out[c] = (fill ? fill[c] * body : 0) + (line ? line.color[c] * rim : 0);
    out[3] = body + rim;
  };
};

const signInk = (q: SignShape, step: number): Draw => {
  const color = rgb(q.color);
  const second = rgb(q.second);
  const [a, b] = [q.width / 2, q.height / 2];
  const text = (q.text ?? '').toUpperCase();
  switch (q.sign) {
    case 'Hazard stripes': {
      const box = insideBox(a, b);
      const wide = Math.min(a, b) * 0.8;
      return (u, v, out) => {
        const all = edge(box(u, v), step);
        /* Metres from the edge of the stripe, across it. */
        const s = (((u + v) * Math.SQRT1_2) / wide) % 2;
        const t = s < 0 ? s + 2 : s;
        const dark = edge(wide * (0.5 - Math.abs(t - 0.5)), step) + edge(wide * (t - 2), step);
        out[3] = all;
        for (let c = 0; c < 3; c++) out[c] = all * (color[c] + (second[c] - color[c]) * Math.min(1, dark));
      };
    }
    case 'Arrow': {
      const neck = a - Math.min(a * 1.2, b * 1.6);
      const head = insidePolygon([[neck, b], [a, 0], [neck, -b]]);
      return (u, v, out) => mix(out, color, edge(Math.max(head(u, v), Math.min(u + a, neck + step - u, b * 0.45 - Math.abs(v))), step));
    }
    case 'Rescue':
    case 'Ejection seat': {
      /* One points up and the other one down. The words go where it is wide. */
      const up = q.sign === 'Rescue' ? 1 : -1;
      const shape = insidePolygon([[0, b], [a, -b], [-a, -b]]);
      const words = q.sign === 'Rescue' ? ['RESCUE'] : ['EJECTION', 'SEAT'];
      const rim = Math.min(a, b) * 0.1;
      const tall = (up > 0 ? 0.24 : 0.2) * b;
      return (u, v, out) => {
        const d = shape(u, v * up);
        mix(out, second, edge(d, step));
        mix(out, color, edge(d - rim, step));
        words.forEach((word, i) => mix(out, second, edge(insideText(word, tall, u, v - (up > 0 ? -0.62 * b : (0.62 - i * 0.34) * b)), step)));
      };
    }
    case 'Walkway': {
      const line = Math.min(0.04, Math.min(a, b) * 0.3);
      const box = insideBox(a, b, line * 2);
      return (u, v, out) => {
        const d = box(u, v);
        mix(out, color, edge(Math.min(d, line - d), step));
      };
    }
    case 'Text':
      return (u, v, out) => mix(out, color, edge(insideText(text, q.height, u, v), step));
  }
};

const seated = (map: PositionMap, q: DrawnShape | SignShape): PlacedShape => {
  const turn = turnOf(q);
  const draw = q.shape === 'Sign' ? signInk(q, map.metresPerTexel) : drawnInk(q, map.metresPerTexel);
  /* Only what has letters is turned round on the other side, to be read. */
  const reads = q.shape === 'Sign' && (q.sign === 'Text' || q.sign === 'Rescue' || q.sign === 'Ejection seat');
  const far = Math.hypot(q.width, q.height) / 2 + 0.1;
  const [dy, dz] = q.axis === 'side' ? [far, q.reach] : [q.reach, far];
  return {
    boxes: boxesOf(q.bothSides ? 'Both' : 'Right', [[q.x - far, q.y - dy, q.z - dz], [q.x + far, q.y + dy, q.z + dz]]),
    sample: (k, x, y, z, out) => {
      const found = lands(q, x, y, z, map.normalY[k], map.normalZ[k], turn);
      if (!found) return false;
      out.fill(0);
      draw(reads && found === 2 ? -at.u : at.u, at.v, out);
      return out[3] > 0;
    },
  };
};

/** Whether a shape sits anywhere, instead of taking its place from the aircraft. */
export const isSeated = (q: ShapeStroke): q is DrawnShape | SignShape => 'axis' in q;

/** A shape ready to land on the points of a map. */
export const placeShape = (map: PositionMap, q: ShapeStroke): PlacedShape => {
  if (isSeated(q)) return seated(map, q);
  const step = map.metresPerTexel;
  const color = rgb(q.color);
  const one = (box: Box, cover: (k: number, x: number, y: number, z: number) => number): PlacedShape => ({
    boxes: boxesOf(q.sides, box),
    sample: (k, x, y, z, out) => {
      if (!onSide(q.sides, z)) return false;
      const v = cover(k, x, y, z);
      if (v <= 0) return false;
      for (let c = 0; c < 3; c++) out[c] = color[c] * v;
      out[3] = v;
      return true;
    },
  });
  const { part, normalY } = map;
  switch (q.shape) {
    case 'Wing tips': {
      const from = q.tip - q.width;
      return one([[-FAR, -FAR, from - step], [FAR, FAR, FAR]], (k, _x, _y, z) => (part[k] === WING ? edge(Math.abs(z) - from, step) : 0));
    }
    case 'Fin tip': {
      const from = q.tip - q.width;
      return one([[-FAR, from - step, -FAR], [FAR, FAR, FAR]], (k, _x, y, z) => (part[k] === TAIL && Math.abs(Math.abs(z) - leanAt(q.lean, y)) < FIN_THICK ? edge(y - from, step) : 0));
    }
    case 'Nose': {
      const from = q.tip - q.length;
      return one([[from - step, -FAR, -FAR], [FAR, FAR, FAR]], (k, x, _y, z) => {
        if (part[k] !== BODY || (q.topOnly && normalY[k] <= 0)) return 0;
        return edge(q.topOnly ? Math.min(x - from, q.width / 2 - Math.abs(z)) : x - from, step);
      });
    }
    case 'Band': {
      const second = rgb(q.second);
      const [c, s] = turnOf({ rotation: q.angle });
      const half = (q.count * q.width) / 2;
      const where = q.on === 'Wings' ? WING : BODY;
      const pad = half / Math.max(0.2, c) + 12 * Math.abs(s / Math.max(0.2, c)) + step;
      const box: Box = q.on === 'Wings' ? [[-FAR, -FAR, q.at - pad], [FAR, FAR, q.at + pad]] : [[q.at - pad, -FAR, -FAR], [q.at + pad, FAR, FAR]];
      return {
        boxes: boxesOf(q.sides, box),
        sample: (k, x, y, z, out) => {
          if (part[k] !== where || !onSide(q.sides, z)) return false;
          const d = q.on === 'Wings' ? (Math.abs(z) - q.at) * c + (x - q.middle) * s : (x - q.at) * c + (y - q.middle) * s;
          const all = edge(half - Math.abs(d), step);
          if (!all) return false;
          let other = 0;
          for (let i = 1; i < q.count; i += 2) other += edge(Math.min(d + half - i * q.width, (i + 1) * q.width - d - half), step);
          for (let e = 0; e < 3; e++) out[e] = all * (color[e] + (second[e] - color[e]) * other);
          out[3] = all;
          return true;
        },
      };
    }
    case 'Leading edges': {
      const line = { value: 0, slope: 0 };
      const behind = (edgeLine: SpanLine, along: number, x: number) => {
        lineAt(edgeLine, along, line);
        return edge(q.width - (line.value - x) / Math.hypot(1, line.slope), step);
      };
      return one(ANYWHERE, (k, x, y, z) => {
        if (part[k] === WING) return q.wings.length > 1 ? behind(q.wings, Math.abs(z), x) : 0;
        return part[k] === TAIL && q.fin.length > 1 && q.lean && Math.abs(Math.abs(z) - leanAt(q.lean, y)) < FIN_THICK ? behind(q.fin, y, x) : 0;
      });
    }
    case 'Control surface': {
      const code = SURFACES.indexOf(q.surface) + 1;
      return one(ANYWHERE, (k) => (map.surface[k] === code ? 1 : 0));
    }
  }
};
