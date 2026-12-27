import type { Material } from '../read/materials';
import type { Model, Part } from '../read/model';
import { areasOfParts, findFin, isOnFin, sideView, surfacesOfParts } from './areas';
import { draftOf, type Measures } from './draft';
import { findMuzzles, findNozzles } from './engines';
import { glbOf, type MeshPart } from './mesh';
import { indicesOf, Near } from './near';
import { findOpenings, type Opening } from './openings';
import { canvasOf, draw } from './raster';
import { lookAround, samplesOf, skyOf } from './sky';
import { drawSheet, drawStrips, halfOf, OUTLINES, outlinesOf, type Strip } from './sheet';
import { isGear, isLoad, sortParts } from './sort';
import { areaOf, boxOf, crossOf, normalsOf, SHEET, soupOf } from './soup';

/** How light each thing without paint is drawn. */
const DUCT = 0.72;
const STOWED = 0.45;
const METAL = 0.34;
const BLADE = 0.3;
const GLASS = 0.13;
const WHEEL = 0.17;
const WELL = 0.62;
/** The blades of a propeller reach further than this from their axis, in metres. Those of a fan in an intake do not. */
const PROPELLER = 1;

/** Parts that keep their paint although much of them is hidden. */
const OUTSIDE = /^(wing|flap|slat|aileron|flaperon|elevon|elevator|rudder|stab|airbrake|fuse|gear|wheel|nozzle|hatch|pylon|tail)/;
/** A point that sees less than this share of the sky is inside. */
const SEEN = 0.015;
/** More points than these add time and nothing else. */
const POINTS = 160_000;

export interface Picture {
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

/** Everything the editor needs of one shape. */
export interface Aircraft {
  readonly measures: Measures;
  /** The textures of the game that the skin replaces, ending in `*`. */
  readonly textures: readonly string[];
  readonly relief: string;
  /** For each texture: its map, the same at half its size, and the outlines of its pieces. */
  readonly maps: readonly { readonly sheet: Picture; readonly texture: Picture; readonly outlines: Picture }[];
  /** The large map of a texture, in strips of so many rows. */
  readonly large: (texture: number, side: number, rows: number) => Generator<Strip, void, void>;
  /** The mesh of the viewer, a `.glb`. */
  readonly shape: Uint8Array<ArrayBuffer>;
}

const joinCorners = (parts: readonly Pick<Part, 'corners'>[]): Float32Array => {
  const all = new Float32Array(parts.reduce((sum, { corners }) => sum + corners.length, 0));
  let at = 0;
  for (const { corners } of parts) {
    all.set(corners, at);
    at += corners.length;
  }
  return all;
};

/** Measures an aircraft: which skin is painted, what each part is, and where marks and dirt go. `onProgress` gets a number from 0 to 1. Without `maps`, only the large ones can be asked for. */
export const measureAircraft = (model: Model, materials: readonly Material[], onProgress: (done: number) => void = () => {}, { maps: wanted = true } = {}): Aircraft => {
  const sorted = sortParts(model, materials);
  const skinParts = sorted.skin.flat();
  const soup = soupOf(skinParts);
  const { count, corners, names, part } = soup;
  const texture = new Uint8Array(count);
  const load = new Uint8Array(count);
  let at = 0;
  sorted.skin.forEach((parts, n) => {
    for (const p of parts) {
      const size = p.corners.length / 9;
      texture.fill(n, at, at + size);
      load.fill(isLoad(p) ? 1 : 0, at, at + size);
      at += size;
    }
  });
  const gear = Uint8Array.from(part, (p) => (isGear(names[p]) ? 1 : 0));
  const solid = joinCorners(sorted.solid);
  const { low, high } = boxOf(solid);
  const span = Math.max(...low.map(Math.abs), ...high.map(Math.abs));
  const normals = normalsOf(corners);
  onProgress(0.05);

  /* What each point of the skin sees. */
  const step = Math.max(0.04, Math.sqrt(areaOf(corners) / POINTS));
  const samples = samplesOf(soup, step);
  const { point, triangle, first, even } = samples;
  const sky = skyOf(lookAround(solid, point, samples.normal, (done) => onProgress(0.05 + 0.45 * done)));
  onProgress(0.5);
  const seen = new Uint8Array(count);
  for (let k = 0; k < samples.count; k++) if (sky.open[k] > SEEN) seen[triangle[k]] = 1;

  /* A lens or a badge can wear the whole sheet, squeezed. It would cover the skin that belongs there. */
  const texel = texelOf(corners, soup.sheet, seen);
  const squeezed = Uint8Array.from({ length: count }, (_, t) => {
    const texels = texelsOf(soup.sheet, t);
    return texels > SHEET * 10 && texels * texel * texel > 15 * Math.hypot(...crossOf(corners, t * 9)) ? 1 : 0;
  });
  for (let t = 0; t < count; t++) if (squeezed[t]) seen[t] = 0;

  /* What has no paint, by its part. The moving ramps in the intakes of an F-15 are called nozzles too. */
  const nozzles = findNozzles(sorted.flames, model.origins, solid);
  const isByEngine = (t: number) => nozzles.some(({ x }) => Math.abs(corners[t * 9] - x) < 2.5);
  const propellers = new Set(
    skinParts.filter(({ name, corners: its }) => {
      const origin = model.origins.get(name);
      return /^prop/i.test(name) && origin && its.some((y, i) => i % 3 === 1 && Math.hypot(y - origin[1], its[i + 1] - origin[2]) > PROPELLER);
    }).map(({ name }) => name.toLowerCase()),
  );
  const shade = new Float32Array(count);
  for (let t = 0; t < count; t++) {
    const name = names[part[t]];
    if (gear[t] && !seen[t]) shade[t] = name.startsWith('wheel') ? WHEEL : WELL;
    else if (name.startsWith('nozzle') && isByEngine(t)) shade[t] = METAL;
  }
  /* The holes, by its points. */
  const inHole = new Float32Array(samples.count);
  const free = Uint8Array.from(triangle, (t) => (shade[t] || load[t] ? 0 : 1));
  const isBehindNozzle = ({ high: end, low: start }: Opening) => nozzles.some((n) => end[0] < n.x + 0.3 || (start[0] < n.x + 0.6 && inYZ({ low: start, high: end }, n, 0)));
  const pipes = findOpenings(samples, sky, sky.behind, free, { way: 0.75, width: 0.28 }, step, (hole) => nozzles.some((n) => hole.low[0] < n.x + 1.5 && hole.high[0] > n.x - 0.5 && inYZ(hole, n, 0.25)));
  for (let k = 0; k < samples.count; k++) if (pipes.inside[k]) inHole[k] = METAL;
  const stillFree = free.map((v, k) => (inHole[k] ? 0 : v));
  let intakes = findOpenings(samples, sky, sky.ahead, stillFree, { way: 0.75, width: 0.28 }, step, (hole) => !isBehindNozzle(hole));
  if (!intakes.list.length) intakes = findOpenings(samples, sky, sky.ahead, stillFree, { way: 0.6, width: 0.24 }, step, (hole) => !isBehindNozzle(hole));
  for (let k = 0; k < samples.count; k++) if (intakes.inside[k]) inHole[k] = DUCT;

  /* Sensors, fans and what is mostly inside when it is stowed. */
  const weigh = names.map(() => ({ all: 0, seen: 0 }));
  for (let t = 0; t < count; t++) {
    const area = Math.hypot(...crossOf(corners, t * 9));
    weigh[part[t]].all += area;
    if (seen[t]) weigh[part[t]].seen += area;
  }
  const openOf = new Float32Array(count);
  const down = new Uint8Array(count);
  for (let t = 0; t < count; t++) {
    let open = 0;
    let up = 0;
    let under = 0;
    const n = first[t + 1] - first[t];
    for (let k = first[t]; k < first[t + 1]; k++) {
      open += sky.open[k] / n;
      up += sky.above[k];
      under += sky.below[k];
    }
    openOf[t] = open;
    if (under > 2 * up && open > 0.02) down[t] = 1;
    const name = names[part[t]];
    if (name.startsWith('optic')) shade[t] = GLASS;
    else if (propellers.has(name)) shade[t] = BLADE;
    else if (OUTSIDE.test(name) || load[t]) continue;
    else if (name.startsWith('prop') && intakes.list.length) shade[t] = open < 0.3 ? BLADE : shade[t];
    else if (!shade[t] && !seen[t] && weigh[part[t]].seen < 0.5 * weigh[part[t]].all) shade[t] = STOWED;
  }
  /* A triangle with all its points in the hole is in the hole; the rest go point by point. */
  const mixed = new Uint8Array(count);
  for (let t = 0; t < count; t++) {
    let inside = 0;
    for (let k = first[t]; k < first[t + 1]; k++) if (inHole[k]) inside++;
    if (inside === first[t + 1] - first[t]) shade[t] = inHole[first[t]];
    else if (inside) mixed[t] = 1;
  }
  onProgress(0.6);

  /* Areas. */
  const areas = areasOfParts(soup, samples, seen);
  const surfaces = surfacesOfParts(names);
  const still = indicesOf(count, (t) => !gear[t] && !load[t]);
  const outer = new Float32Array(still.length * 9);
  still.forEach((t, i) => outer.set(corners.subarray(t * 9, t * 9 + 9), i * 9));
  const box = boxOf(outer);
  const pad = (list: readonly number[], by: number) => list.map((v) => v + by);
  const scale = 100 * Math.min(1, 12 / span);
  const views = ([1, -1] as const).map((sign) => sideView(outer, sign, pad(box.low, -0.05), pad(box.high, 0.05), scale));
  const partsLike = (name: RegExp) => joinCorners(skinParts.filter((p) => name.test(p.name.toLowerCase())));
  const rudder = partsLike(/^rudder/);
  for (const view of views) {
    const mine = Array.from({ length: rudder.length / 9 }, (_, t) => t).filter((t) => ((rudder[t * 9 + 2] + rudder[t * 9 + 5] + rudder[t * 9 + 8]) / 3) * view.sign > -0.2);
    const its = new Float32Array(mine.length * 9);
    mine.forEach((t, i) => its.set(rudder.subarray(t * 9, t * 9 + 9), i * 9));
    findFin(view, its);
  }
  const areaAt = (t: number, x: number, y: number, z: number, nz: number) => {
    const area = areas[part[t]];
    return area !== 1 && views.some((view) => isOnFin(view, x, y, z, nz)) ? 2 : area;
  };

  /* What is seen from right below. */
  const wide = Math.ceil(2 * span * scale) + 20;
  const under = canvasOf(wide, wide);
  const turned = new Float32Array(outer.length);
  for (let i = 0; i < outer.length; i += 3) {
    turned[i] = outer[i] * scale + wide / 2;
    turned[i + 1] = outer[i + 2] * scale + wide / 2;
    turned[i + 2] = -outer[i + 1];
  }
  draw(under, turned);
  const floor = floorOf(under.depth, wide);
  const isBottom = (x: number, y: number, z: number) => {
    const pixel = (v: number) => Math.min(wide - 1, Math.max(0, Math.floor(v * scale + wide / 2)));
    return -y > floor[pixel(z) * wide + pixel(x)] - 0.04;
  };

  const shadeAt = (t: number, x: number, y: number, z: number) => {
    if (!mixed[t]) return shade[t];
    let best = first[t];
    let least = Infinity;
    for (let k = first[t]; k < first[t + 1]; k++) {
      const square = (point[k * 3] - x) ** 2 + (point[k * 3 + 1] - y) ** 2 + (point[k * 3 + 2] - z) ** 2;
      if (square < least) {
        least = square;
        best = k;
      }
    }
    return inHole[best] || shade[t];
  };
  /* The two faces of a thin wall can share the sheet, as at the intakes of an F-15: the painted one is what people see. */
  const rank = Uint8Array.from(gear, (g, t) => (squeezed[t] ? 0 : 1 + (seen[t] ? 4 : 0) + (g || load[t] ? 0 : 2) + (shade[t] ? 0 : 1)));

  /* The measures, from the points spread evenly over what can be seen. */
  const shown = indicesOf(samples.count, (k) => even[k] === 1 && seen[triangle[k]] === 1 && !load[triangle[k]]);
  const take = (from: Float32Array) => {
    const to = new Float32Array(shown.length * 3);
    shown.forEach((k, i) => to.set(from.subarray(k * 3, k * 3 + 3), i * 3));
    return to;
  };
  const isShared = sharedTexels(soup.sheet, texture, sorted.textures.length, (t) => seen[t] === 1 && !load[t], corners);
  const skinNear = new Near(point, shown, 0.15);
  const measures = draftOf({
    points: take(point),
    normals: take(samples.normal),
    areas: Uint8Array.from(shown, (k) => areaAt(triangle[k], point[k * 3], point[k * 3 + 1], point[k * 3 + 2], samples.normal[k * 3 + 2])),
    covered: Uint8Array.from(shown, (k) => (shade[triangle[k]] || inHole[k] || sky.open[k] <= 0.3 ? 1 : 0)),
    shared: Uint8Array.from(shown, (k) => (isShared(triangle[k]) ? 1 : 0)),
    intakes: intakes.list,
    nozzles,
    muzzles: findMuzzles(sorted.flashes, skinParts.filter(({ name }) => /^gun/i.test(name)), (x, y, z) => {
      const k = skinNear.closest(x, y, z, 0.3);
      return k < 0 ? 9 : Math.hypot(point[k * 3] - x, point[k * 3 + 1] - y, point[k * 3 + 2] - z);
    }),
    partsLike,
    glass: joinCorners(sorted.glass),
    right: views[0],
    nameOf: (t) => names[part[still[t]]],
    span,
    texel,
  });
  onProgress(0.7);

  const skin = { corners, normals, sheet: soup.sheet, texture, rank, seen, shadeAt, areaAt, surfaceOf: (t: number) => surfaces[part[t]], isBottom, looksDown: down };
  const maps = (wanted ? sorted.textures : []).map((_, n) => {
    const map = drawSheet(skin, n, measures.range);
    onProgress(0.7 + (0.25 * (n + 1)) / sorted.textures.length);
    return {
      sheet: { rgba: map.rgba, width: SHEET, height: SHEET * 3 },
      texture: { rgba: halfOf(map), width: SHEET / 2, height: (SHEET / 2) * 3 },
      outlines: { rgba: outlinesOf(map), width: OUTLINES, height: OUTLINES },
    };
  });

  /* What the viewer shows: the visible skin, and the ducts as far as they can be seen. */
  const shape: MeshPart[] = sorted.textures.map((_, n) => {
    const mine = indicesOf(count, (t) => texture[t] === n && !squeezed[t] && !load[t] && !gear[t] && (seen[t] === 1 || openOf[t] > 0.004));
    const pick = (from: Float32Array, width: number, by = 1) => {
      const to = new Float32Array(mine.length * width);
      mine.forEach((t, i) => {
        for (let c = 0; c < width; c++) to[i * width + c] = from[t * width + c] * by;
      });
      return to;
    };
    return { name: n ? `paint-${n + 1}` : 'paint', corners: pick(corners, 9), normals: pick(normals, 9), sheet: pick(soup.sheet, 6, 1 / SHEET) };
  });
  const rest = [
    ['glass', sorted.glass],
    ['dark', sorted.dark.filter(({ name, material }) => !isGear(name.toLowerCase()) && !/interior|cockpit|seat|bay|inside/.test(materials[material]?.texture ?? ''))],
  ] as const;
  const lenses = indicesOf(count, (t) => squeezed[t] === 1 && !load[t] && !gear[t]);
  const lens = new Float32Array(lenses.length * 9);
  lenses.forEach((t, i) => lens.set(corners.subarray(t * 9, t * 9 + 9), i * 9));
  for (const [name, parts] of rest) {
    const c = joinCorners(name === 'dark' ? [...parts, { corners: lens }] : parts);
    if (c.length) shape.push({ name, corners: c, normals: normalsOf(c), sheet: new Float32Array((c.length / 3) * 2) });
  }
  const result = { measures, textures: sorted.textures, relief: sorted.relief, maps, large: (n: number, side: number, rows: number) => drawStrips(skin, n, measures.range, side, rows), shape: glbOf(shape) };
  onProgress(1);
  return result;
};

const inYZ = ({ low, high }: Pick<Opening, 'low' | 'high'>, n: { readonly y: number; readonly z: number }, slack: number): boolean =>
  n.y > low[1] - slack && n.y < high[1] + slack && n.z > low[2] - slack && n.z < high[2] + slack;

/** The lowest skin at each place, without the thin gaps between parts. */
const floorOf = (depth: Float32Array, wide: number): Float32Array => {
  /* Along the rows and then along the columns: the largest or the smallest of the 3 × 3 around each one. */
  const along = (from: Float32Array, to: Float32Array, next: number, sign: 1 | -1) => {
    for (let i = wide; i < from.length - wide; i++) {
      const [a, b, c] = [from[i - next] * sign, from[i] * sign, from[i + next] * sign];
      to[i] = (a > b ? (a > c ? a : c) : b > c ? b : c) * sign;
    }
  };
  const pass = (from: Float32Array, sign: 1 | -1) => {
    const half = from.slice();
    const to = from.slice();
    along(from, half, 1, sign);
    along(half, to, wide, sign);
    return to;
  };
  const closed = pass(pass(depth, 1), -1);
  const thin = pass(depth, -1);
  return closed.map((v, i) => Math.min(v, thin[i]));
};

/** Which triangles wear texels that the other side wears too. */
const sharedTexels = (sheet: Float32Array, texture: Uint8Array, textures: number, counts: (triangle: number) => boolean, corners: Float32Array): ((triangle: number) => boolean) => {
  const side = SHEET / 4;
  const flat = new Float32Array(corners.length);
  const across = (t: number) => (corners[t * 9 + 2] + corners[t * 9 + 5] + corners[t * 9 + 8]) / 3;
  for (let t = 0; t < texture.length; t++)
    for (let k = 0; k < 3; k++) for (let c = 0; c < 2; c++) flat[t * 9 + k * 3 + c] = sheet[t * 6 + k * 2 + c] / 4;
  const worn = Array.from({ length: textures }, (_, n) => {
    const sides = [1, -1].map((sign) => {
      const canvas = canvasOf(side, side);
      draw(canvas, flat, (t) => texture[t] === n && counts(t) && across(t) * sign > 0.05);
      return canvas.triangle;
    });
    return sides[0].map((t, i) => (t >= 0 && sides[1][i] >= 0 ? 1 : 0));
  });
  return (t) => {
    const x = Math.floor((sheet[t * 6] + sheet[t * 6 + 2] + sheet[t * 6 + 4]) / 12);
    const y = Math.floor((sheet[t * 6 + 1] + sheet[t * 6 + 3] + sheet[t * 6 + 5]) / 12);
    return worn[texture[t]][y * side + x] === 1;
  };
};

/** Metres that one texel covers, on average. */
const texelOf = (corners: Float32Array, sheet: Float32Array, seen: Uint8Array): number => {
  let skin = 0;
  let texels = 0;
  for (let t = 0; t < seen.length; t++) {
    if (!seen[t]) continue;
    skin += Math.hypot(...crossOf(corners, t * 9)) / 2;
    texels += texelsOf(sheet, t);
  }
  return Math.sqrt(skin / Math.max(texels, 1));
};

const texelsOf = (sheet: Float32Array, t: number): number => {
  const o = t * 6;
  return Math.abs((sheet[o + 2] - sheet[o]) * (sheet[o + 5] - sheet[o + 1]) - (sheet[o + 3] - sheet[o + 1]) * (sheet[o + 4] - sheet[o])) / 2;
};
