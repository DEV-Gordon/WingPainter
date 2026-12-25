import type { Material } from '../../src/index';

/** Writes files as the game does, with invented aircraft inside, so nothing of the game is needed to test the reader. */

export interface InventedPart {
  readonly name: string;
  readonly material: number;
  /** Nine numbers for each triangle, against the clock from outside. x forward, y up, z right. */
  readonly corners: readonly number[];
  /** Six for each triangle. */
  readonly sheet: readonly number[];
  readonly origin?: readonly [number, number, number] | undefined;
}

type Piece = Uint8Array | readonly number[];
const joined = (...pieces: readonly Piece[]): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(pieces.reduce((sum, piece) => sum + piece.length, 0));
  let at = 0;
  for (const piece of pieces) {
    out.set(piece, at);
    at += piece.length;
  }
  return out;
};
const u16 = (...values: number[]) => new Uint8Array(Uint16Array.from(values).buffer);
const u24 = (value: number) => [value & 255, (value >> 8) & 255, (value >> 16) & 255];
const u32 = (...values: number[]) => new Uint8Array(Uint32Array.from(values).buffer);
const f32 = (...values: number[]) => new Uint8Array(Float32Array.from(values).buffer);
const nothing = (size: number) => new Uint8Array(size);
const textOf = (text: string) => new TextEncoder().encode(text);

/** Names one after another with a zero after each, and where each one starts. */
const listOf = (names: readonly string[]) => {
  const starts: number[] = [];
  let size = 0;
  for (const name of names) {
    starts.push(size);
    size += textOf(name).length + 1;
  }
  return { bytes: textOf(names.map((name) => `${name}\0`).join('')), starts };
};

/** The `zstd` format, without making anything smaller. */
export const zstdOf = (data: Uint8Array): Uint8Array<ArrayBuffer> => {
  const blocks: Piece[] = [];
  const most = 100_000;
  for (let at = 0; at < data.length; at += most) blocks.push(u24((Math.min(most, data.length - at) << 3) | (at + most >= data.length ? 1 : 0)), data.subarray(at, at + most));
  return joined([0x28, 0xb5, 0x2f, 0xfd, 0xa0], u32(data.length), ...blocks);
};

export const modelFile = (parts: readonly InventedPart[]): Uint8Array<ArrayBuffer> => {
  const names = [...new Set(parts.map(({ name }) => name))];
  const vertices = parts.map(({ corners, sheet, origin = [0, 0, 0] }) => {
    const all: number[] = [];
    for (let i = 0; i < corners.length / 3; i++) all.push(corners[i * 3] - origin[0], corners[i * 3 + 1] - origin[1], -(corners[i * 3 + 2] - origin[2]), 0, sheet[i * 2], sheet[i * 2 + 1]);
    return f32(...all);
  });
  const lists = parts.map(({ corners }) => u16(...Array.from({ length: corners.length / 3 }, (_, i) => i)));
  const heads = parts.map((_, i) => joined(u32(vertices[i].length / 24), [24, 0, 0, 0], u32(lists[i].length), nothing(8), u32(3), nothing(8)));
  const buffers = joined(nothing(16), u32(24, parts.length), ...heads, ...parts.flatMap((_, i) => [vertices[i], lists[i]]));

  const { bytes: text, starts } = listOf(names);
  const scene = joined(u32(0x20 + text.length, names.length), nothing(12), u32(names.length), nothing(8), text, ...starts.map((at) => u32(at + 0x20, 0)), u16(...names.map((_, i) => i + 1)));
  const nodes = names.map((_, i) => joined(nothing(24), u32(i + 1), nothing(4)));
  const draws = names.map((name) => {
    const mine = parts.flatMap((part, i) => (part.name === name ? [joined(nothing(8), u32(part.material, 0, i, 0), nothing(12), u32(0, part.corners.length / 9, 0))] : []));
    return joined(nothing(4), u32(mine.length), nothing(8), nothing(16), u32(0xffff_ffff), nothing(4), ...mine);
  });
  const level = joined(nothing(4), u32(names.length), nothing(24), ...nodes);
  return joined(
    [...u32(0, 0xffff_ffff, 0xffff_ffff, 0, 0x4000_0000 + buffers.length), ...u24(buffers.length), 0],
    buffers,
    u32(40, 1),
    nothing(32),
    u32(level.length, 0),
    nothing(8),
    u32(scene.length),
    scene,
    level,
    ...draws,
  );
};

export const skeletonFile = (parts: readonly InventedPart[]): Uint8Array<ArrayBuffer> => {
  const origins = new Map(parts.map(({ name, origin = [0, 0, 0] }) => [name, origin]));
  const { bytes, starts } = listOf([...origins.keys()]);
  const nodes = [...origins.values()].map(([x, y, z], i) => joined(nothing(64), f32(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, -z, 1), nothing(24), u32(origins.size * 160 + starts[i]), nothing(4)));
  return joined(nothing(4), u32(origins.size), ...nodes, bytes);
};

export interface Packed {
  readonly name: string;
  readonly kind: 'model' | 'skeleton' | 'other';
  readonly bytes: Uint8Array;
}

/** A `.grp`. */
export const packFile = (resources: readonly Packed[]): Uint8Array<ArrayBuffer> => {
  const { bytes: text, starts } = listOf(resources.map(({ name }) => name));
  const namesAt = 52 + text.length;
  const size = namesAt + resources.length * 16;
  let at = 12 + size;
  const entries = resources.map(({ kind, bytes }, i) => {
    const entry = joined(u32({ model: 0xb4b7d9c4, skeleton: 0x56f81b6d, other: 1 }[kind], at), u16(i, 0));
    at += bytes.length;
    return entry;
  });
  return joined(nothing(8), u32(size - 4), u32(at - 16, namesAt + 12, resources.length), nothing(12), u32(resources.length), nothing(24), text, u32(...starts.map((s) => s + 0x40)), ...entries, ...resources.map(({ bytes }) => bytes));
};

/** A `.dxp.bin`: the names and sizes of some textures, and then their pictures, which nobody should read. */
export const texturesFile = (sides: Readonly<Record<string, readonly [width: number, height: number]>>): Uint8Array<ArrayBuffer> => {
  const names = Object.keys(sides).map((name) => `${name}?P1`);
  const { bytes: text, starts } = listOf(names);
  const count = names.length;
  const namesAt = 48 + text.length;
  const picturesAt = namesAt + count * 8;
  const pictures = Object.values(sides).map(([width, height]) => joined(u32(0x78534444, 0, 0), u16(width, height), nothing(16)));
  const list = joined(u32(namesAt, count, 0, 0, picturesAt, count), nothing(24), text, ...starts.map((start) => u32(48 + start, 0)), ...pictures);
  return joined(u32(0x32507844, 2, count, list.length), list, new Uint8Array(500).fill(0xee));
};

interface Block {
  readonly name: string;
  readonly values: readonly (readonly [string, string | number])[];
  readonly children: readonly Block[];
}

/** `dynModelDesc.bin`. */
export const materialsFile = (models: ReadonlyMap<string, readonly Material[]>): Uint8Array<ArrayBuffer> => {
  const root: Block = {
    name: '',
    values: [],
    children: [...models].map(([name, materials]) => {
      const textures = [...new Set(materials.flatMap(({ texture, relief }) => [texture, relief]).filter(Boolean))];
      const list = materials.map(({ surface, texture, relief }): Block => ({
        name: 'one',
        values: [['cls', surface], ...(texture ? [['t0', textures.indexOf(texture)] as const] : []), ...(relief ? [['t2', textures.indexOf(relief)] as const] : [])],
        children: [],
      }));
      return { name, values: [], children: [{ name: 'tex', values: textures.map((texture) => ['tex', texture] as const), children: [] }, { name: 'mat', values: [], children: list }] };
    }),
  };
  const blocks: Block[] = [root];
  const firstChild: number[] = [];
  for (let i = 0; i < blocks.length; i++) {
    firstChild.push(blocks.length);
    blocks.push(...blocks[i].children);
  }
  const names = [...new Set(blocks.flatMap(({ name, values }) => [name, ...values.flat().filter((v): v is string => typeof v === 'string')]))].filter(Boolean);
  const packed = (value: number): number[] => (value < 128 ? [value] : [(value & 127) | 128, ...packed(value >> 7)]);
  const text = joined([0, 0], textOf(names.join('\0')));
  const values = blocks.flatMap((block) => block.values.map(([name, value]) => (typeof value === 'string' ? u32((names.indexOf(name) + 1) | (1 << 24), (0x8000_0000 + names.indexOf(value) + 1) >>> 0) : u32((names.indexOf(name) + 1) | (2 << 24), value))));
  const list = blocks.map(({ name, values, children }, i) => [...packed(name ? names.indexOf(name) + 2 : 0), ...packed(values.length), ...packed(children.length), ...(children.length ? packed(firstChild[i]) : [])]);
  const inner = zstdOf(joined([1, 0], packed(text.length), text, packed(blocks.length), packed(values.length), [0], ...values, ...list));
  return joined([2, ...u24(inner.length)], inner);
};
