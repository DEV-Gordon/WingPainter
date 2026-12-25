/** Which part a point belongs to, as the map stores it. */
export const BODY = 0;
export const WING = 1;
export const TAIL = 2;

export type AreaName = 'Whole aircraft' | 'Wings' | 'Fuselage' | 'Tail';
const AREA_PART: Readonly<Record<AreaName, number>> = { 'Whole aircraft': -1, Wings: WING, Fuselage: BODY, Tail: TAIL };
export const inArea = (area: AreaName, part: number) => AREA_PART[area] === -1 || AREA_PART[area] === part;

/** What moves to steer, in the order of the numbers of the map: 0 is anything else. */
export const SURFACES = ['Rudder', 'Elevators', 'Ailerons', 'Flaps'] as const;
export type SurfaceName = (typeof SURFACES)[number];

/** What `below` says of a point. */
export const NOT_BELOW = 0;
export const SEEN_FROM_BELOW = 1;
export const UNSURE = 2;

/**
 * Every texel of the sheet that shows something, with its 3D point. Lists run in the order of the texels.
 * Metres: x forward, y up, z right.
 */
export interface PositionMap {
  readonly width: number;
  readonly height: number;
  readonly metresPerTexel: number;
  /** False on the second and later textures: panel lines belong to the first one. */
  readonly hasPanelLines: boolean;
  /** Row of the sheet that row 0 of this map is. Only a band of a larger map has it other than 0. */
  readonly firstRow: number;
  /** Of a band: the map it comes from, and which of its points is the first one here. */
  readonly within?: { readonly map: PositionMap; readonly start: number };
  /** How many points there are. */
  readonly count: number;
  /** Texel of each point. */
  readonly texel: Int32Array;
  /** Point of each texel, or -1. */
  readonly pointAt: Int32Array;
  readonly position: Float32Array;
  readonly normalY: Float32Array;
  readonly normalZ: Float32Array;
  readonly shade: Float32Array;
  readonly coverage: Uint8Array;
  /** 1 where there is no skin: wheels, gear, nozzles. */
  readonly fixed: Uint8Array;
  readonly below: Uint8Array;
  readonly part: Uint8Array;
  /** Which control surface, from 1. All 0 on a map that does not say it. */
  readonly surface: Uint8Array;
}

export interface MapOptions {
  readonly metresPerTexel: number;
  /** Half the size of the cube the map covers. */
  readonly range: number;
  readonly hasPanelLines?: boolean;
}

/** Reads the three tiles of a map, one under the other. `height` is that of the whole picture. */
export const decodeMap = (rgba: Uint8Array | Uint8ClampedArray, width: number, height: number, options: MapOptions): PositionMap => {
  if (height !== width * 3 || rgba.length !== width * height * 4) throw new RangeError(`A position map is three square tiles; this one is ${width} × ${height}.`);
  const texels = width * width;
  const size = texels * 4;
  const { range } = options;
  let count = 0;
  for (let i = 0; i < texels; i++) if (rgba[2 * size + i * 4 + 2]) count++;

  const map = {
    width,
    height: width,
    metresPerTexel: options.metresPerTexel,
    hasPanelLines: options.hasPanelLines ?? true,
    firstRow: 0,
    count,
    texel: new Int32Array(count),
    pointAt: new Int32Array(texels).fill(-1),
    position: new Float32Array(count * 3),
    normalY: new Float32Array(count),
    normalZ: new Float32Array(count),
    shade: new Float32Array(count),
    coverage: new Uint8Array(count),
    fixed: new Uint8Array(count),
    below: new Uint8Array(count),
    part: new Uint8Array(count),
    surface: new Uint8Array(count),
  };
  for (let i = 0, k = 0; i < texels; i++) {
    const high = i * 4;
    const low = high + size;
    const aux = low + size;
    if (!rgba[aux + 2]) continue;
    map.texel[k] = i;
    map.pointAt[i] = k;
    for (let c = 0; c < 3; c++) map.position[k * 3 + c] = ((rgba[high + c] * 16 + (rgba[low + c] >> 4)) / 4095) * 2 * range - range;
    map.fixed[k] = rgba[high] === 255 ? 1 : 0;
    map.below[k] = rgba[low] & 8 ? SEEN_FROM_BELOW : rgba[low] & 4 ? UNSURE : NOT_BELOW;
    map.part[k] = rgba[low + 2] & 3;
    map.surface[k] = rgba[low + 1] & 7;
    map.shade[k] = rgba[aux] / 200;
    map.normalY[k] = (rgba[aux + 1] >> 4) / 7.5 - 1;
    map.normalZ[k] = (rgba[aux + 1] & 15) / 7.5 - 1;
    map.coverage[k] = rgba[aux + 2];
    k++;
  }
  return map;
};

/** Rows `from` to `to` (not included) as a map of their own. It shares the data of the large one. */
export const bandOf = (map: PositionMap, from: number, to: number): PositionMap => {
  const { width } = map;
  const firstPoint = (texel: number) => {
    let low = 0;
    let high = map.count;
    while (low < high) {
      const middle = (low + high) >> 1;
      if (map.texel[middle] < texel) low = middle + 1;
      else high = middle;
    }
    return low;
  };
  const a = firstPoint(from * width);
  const b = firstPoint(to * width);
  const texel = new Int32Array(b - a);
  const pointAt = new Int32Array((to - from) * width).fill(-1);
  for (let k = a; k < b; k++) {
    texel[k - a] = map.texel[k] - from * width;
    pointAt[texel[k - a]] = k - a;
  }
  return {
    width,
    height: to - from,
    metresPerTexel: map.metresPerTexel,
    hasPanelLines: map.hasPanelLines,
    firstRow: map.firstRow + from,
    within: { map, start: a },
    count: b - a,
    texel,
    pointAt,
    position: map.position.subarray(a * 3, b * 3),
    normalY: map.normalY.subarray(a, b),
    normalZ: map.normalZ.subarray(a, b),
    shade: map.shade.subarray(a, b),
    coverage: map.coverage.subarray(a, b),
    fixed: map.fixed.subarray(a, b),
    below: map.below.subarray(a, b),
    part: map.part.subarray(a, b),
    surface: map.surface.subarray(a, b),
  };
};
