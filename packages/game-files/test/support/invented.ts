import type { Material } from '../../src/index';
import type { InventedPart } from './files';

type Vec = readonly [number, number, number];

export const SKIN = 0;
export const GLASS = 1;
export const FLAME = 2;
export const FLASH = 3;
export const SECOND = 4;
export const POD = 5;

/** The materials of the invented aircraft, by the numbers above. */
export const materialsOf = (name: string): Material[] => [
  { surface: 'dynamic_masked', texture: `${name}_c*`, relief: `${name}_n*` },
  { surface: 'dynamic_glass', texture: 'canopy_c*', relief: '' },
  { surface: 'aces_fire', texture: '', relief: '' },
  { surface: 'aces_weapon_fire', texture: '', relief: '' },
  { surface: 'dynamic_masked', texture: `${name}_wing_c*`, relief: '' },
  { surface: 'dynamic_masked', texture: 'gunpod_c*', relief: '' },
];

/** Where each square of the sheet goes: a grid of 12 × 12. */
const CELLS = 12;
export type Cell = readonly [column: number, row: number];

class Shape {
  readonly corners: number[] = [];
  readonly sheet: number[] = [];

  constructor(private readonly cell: Cell) {}

  /** Four corners in a row; `toward` is where its outer face looks. `on` is its place within the cell, 0 to 1. */
  quad(points: readonly [Vec, Vec, Vec, Vec], toward: Vec, on: readonly [number, number, number, number]): this {
    const [a, b, , d] = points;
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    const outward = (uy * vz - uz * vy) * toward[0] + (uz * vx - ux * vz) * toward[1] + (ux * vy - uy * vx) * toward[2];
    const place = ([u, v]: readonly [number, number]) => [(this.cell[0] + 0.05 + 0.9 * u) / CELLS, (this.cell[1] + 0.05 + 0.9 * v) / CELLS];
    const [u0, v0, u1, v1] = on;
    const flat = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] as const;
    for (const three of outward > 0 ? [[0, 1, 2], [0, 2, 3]] : [[0, 2, 1], [0, 3, 2]])
      for (const i of three) {
        this.corners.push(...points[i]);
        this.sheet.push(...place(flat[i]));
      }
    return this;
  }
}

const part = (name: string, { corners, sheet }: Shape, material: number, origin?: Vec): InventedPart => ({ name, material, corners, sheet, origin });

/** A box between two corners. Each side has its own piece of the cell. */
export const box = (name: string, cell: Cell, [x0, y0, z0]: Vec, [x1, y1, z1]: Vec, material = SKIN, origin?: Vec): InventedPart => {
  const shape = new Shape(cell);
  const row = (i: number) => [0, i / 6 + 0.02, 1, (i + 1) / 6 - 0.02] as const;
  shape.quad([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0], row(0));
  shape.quad([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], row(1));
  shape.quad([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], row(2));
  shape.quad([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1], row(3));
  shape.quad([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], [1, 0, 0], row(4));
  shape.quad([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], [-1, 0, 0], row(5));
  return part(name, shape, material, origin);
};

export interface Tube {
  readonly name: string;
  readonly cell: Cell;
  /** Stations: x, half its height, half its width. */
  readonly along: readonly (readonly [x: number, high: number, wide: number])[];
  readonly centre?: readonly [y: number, z: number];
  /** Its painted face looks at the axis, as in a duct. */
  readonly inside?: boolean;
  readonly material?: number;
}

const TURNS = 32;
export const tube = ({ name, cell, along, centre: [cy, cz] = [0, 0], inside = false, material = SKIN }: Tube): InventedPart => {
  const shape = new Shape(cell);
  const at = (i: number, t: number): Vec => {
    const a = (t / TURNS) * 2 * Math.PI;
    return [along[i][0], cy + along[i][1] * Math.sin(a), cz + along[i][2] * Math.cos(a)];
  };
  for (let i = 0; i + 1 < along.length; i++)
    for (let t = 0; t < TURNS; t++) {
      const a = ((t + 0.5) / TURNS) * 2 * Math.PI;
      const way = inside ? -1 : 1;
      /* Steep ends, such as the bottom of a duct, look along the axis too. */
      const slope = (along[i][1] - along[i + 1][1]) / Math.max(0.001, Math.abs(along[i][0] - along[i + 1][0])) * Math.sign(along[i + 1][0] - along[i][0]);
      shape.quad([at(i, t), at(i + 1, t), at(i + 1, t + 1), at(i, t + 1)], [way * slope, way * Math.sin(a), way * Math.cos(a)], [i / (along.length - 1), t / TURNS, (i + 1) / (along.length - 1), (t + 1) / TURNS]);
    }
  return part(name, shape, material);
};

export const flame = (name: string, x: number, y: number, z: number): InventedPart => box(name, [0, 0], [x - 2, y - 0.2, z - 0.2], [x, y + 0.2, z + 0.2], FLAME, [x, y, z]);
export const flash = (name: string, x: number, y: number, z: number): InventedPart => box(name, [0, 0], [x, y - 0.1, z - 0.1], [x + 0.6, y + 0.1, z + 0.1], FLASH, [x, y, z]);

/** The same part on the other side, with the same place on the sheet: what is painted on one is seen reversed on the other. */
export const mirrorOf = (name: string, { corners, sheet, ...rest }: InventedPart): InventedPart => {
  /* The other side is seen from the other side: the corners go the other way round. */
  const turned = (list: ArrayLike<number>, size: number) => Array.from({ length: list.length }, (_, i) => list[Math.floor(i / (size * 3)) * size * 3 + [0, 2, 1][Math.floor(i / size) % 3] * size + (i % size)]);
  return { ...rest, name, corners: turned(corners, 3).map((v, i) => (i % 3 === 2 ? -v : v)), sheet: turned(sheet, 2) };
};

/** Where some things are on the sheet. */
export const CELL = { body: [0, 0], duct: [2, 0], pipe: [3, 0], fan: [4, 0], wing: [5, 0], fin: [7, 0], rudder: [8, 0], stab: [9, 0], vent: [10, 0], flap: [6, 1], wheel: [4, 3] } as const satisfies Record<string, Cell>;

/** A jet 12 m long: a round body, an intake in the nose, a round pipe behind, wings, tail and wheels. */
export const jet = ({ intake = true, pipe = [0.45, 0.45] as readonly [number, number], tail = true, wing = SKIN, sameWings = false } = {}): InventedPart[] => {
  const [high, wide] = pipe;
  const both = (name: string, cell: Cell, low: Vec, up: Vec, material = SKIN) => [
    box(`${name}_r`, cell, low, up, material),
    box(`${name}_l`, [cell[0], cell[1] + 6], [low[0], low[1], -up[2]], [up[0], up[1], -low[2]], material),
  ];
  const right = box('wing_r', CELL.wing, [-1.5, -0.05, 0.6], [1.2, 0.05, 5], wing);
  return [
    tube({ name: 'fuse', cell: CELL.body, along: [...(intake ? ([[6, 0.5, 0.5]] as const) : ([[6, 0.01, 0.01]] as const)), [4, 0.7, 0.7], [0, 0.75, 0.75], [-4, 0.7, 0.7], [-6, high + 0.03, wide + 0.03]] }),
    ...(intake
      ? [
          tube({ name: 'fuse_duct', cell: CELL.duct, inside: true, along: [[6, 0.5, 0.5], [5, 0.45, 0.45], [4, 0.45, 0.45], [2.6, 0.45, 0.45]] }),
          tube({ name: 'prop01', cell: CELL.fan, inside: true, along: [[2.7, 0.45, 0.45], [2.65, 0.01, 0.01]] }),
        ]
      : []),
    tube({ name: 'fuse_pipe', cell: CELL.pipe, inside: true, along: [[-6, high, wide], [-5, high, wide], [-3.6, high, wide], [-3.55, 0.01, 0.01]] }),
    ...(sameWings ? [right, mirrorOf('wing_l', right)] : both('wing', CELL.wing, [-1.5, -0.05, 0.6], [1.2, 0.05, 5], wing)),
    ...both('flap', CELL.flap, [-2.1, -0.04, 0.8], [-1.52, 0.04, 4]),
    ...(tail ? both('stab', CELL.stab, [-5.6, -0.04, 0.5], [-4.2, 0.04, 2.2]) : []),
    box('fuse_fin', CELL.fin, [-5, 0.5, -0.05], [-3.2, 2.6, 0.05]),
    box('rudder', CELL.rudder, [-5.6, 0.9, -0.04], [-5.02, 2.5, 0.04]),
    ...both('wheel', CELL.wheel, [-1, -1.6, 1], [-0.4, -1, 1.2]),
    box('wheel_front', [4, 5], [3.4, -1.6, -0.1], [3.9, -1.1, 0.1]),
    box('canopy', [0, 0], [2.4, 0.6, -0.3], [4, 1, 0.3], GLASS),
    flame('jet_flame01', -5.6, 0, 0),
  ];
};
