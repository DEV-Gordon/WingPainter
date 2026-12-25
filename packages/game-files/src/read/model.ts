/* Follows the reader of WT Skin Studio (https://github.com/Leo-romeo/WTSkinStudio), Copyright (C) 2026 its authors,
   ported by them from Dagor Asset Explorer. GPL-3.0-or-later, see LICENSE. */
import { Bytes, textAt } from './bytes';
import { readPacked } from './unpack';

/** A piece of the aircraft with one material. Metres: x forward, y up, z right. */
export interface Part {
  readonly name: string;
  /** Which one of the list of the model. */
  readonly material: number;
  /** Nine numbers for each triangle. Seen from outside, they run against the clock. */
  readonly corners: Float32Array;
  /** Six numbers for each triangle: across and down the sheet, 0 to 1. The game repeats it. */
  readonly sheet: Float32Array;
}

export interface Model {
  /** From the finest to the coarsest. */
  readonly levels: readonly (readonly Part[])[];
  /** Where the origin of each part is. */
  readonly origins: ReadonlyMap<string, readonly [number, number, number]>;
}

/** Where the numbers of a vertex are, by its kind and its size. `s`: whole numbers of 16 bits; `f`: of 32, with decimals. */
type Layout = readonly [point: number, pointKind: 's' | 'f', sheet: number, sheetKind: 's' | 'f' | null];
const LAYOUTS: Readonly<Record<string, Layout>> = {
  '1-12': [0, 'f', 0, null],
  '2-12': [0, 's', 8, 's'],
  '2-16': [0, 'f', 12, 's'],
  '3-16': [0, 's', 12, 's'],
  '3-20': [0, 'f', 16, 's'],
  '3-24': [0, 'f', 16, 'f'],
  '4-20': [4, 's', 16, 's'],
  '4-28': [0, 'f', 16, 'f'],
  '5-24': [4, 's', 0, 's'],
  '5-28': [0, 'f', 24, 's'],
  '5-36': [0, 'f', 16, 'f'],
  '6-32': [0, 'f', 16, 's'],
  '13-16': [0, 's', 12, 's'],
  '15-24': [8, 's', 20, 's'],
  '15-28': [0, 'f', 20, 's'],
  '15-32': [0, 'f', 0, null],
  '16-28': [12, 's', 24, 's'],
  '16-32': [4, 'f', 20, 's'],
  '16-36': [0, 'f', 26, 's'],
  '17-32': [8, 's', 0, null],
  '17-36': [0, 'f', 20, 's'],
  '25-24': [0, 's', 12, 's'],
  '25-28': [0, 'f', 16, 's'],
  '25-32': [0, 'f', 16, 'f'],
  '26-32': [4, 'f', 20, 's'],
  '27-36': [0, 'f', 16, 's'],
};

interface Buffer {
  readonly points: Float32Array;
  readonly sheet: Float32Array;
  readonly faces: Uint32Array;
  /** Cloth and discs that the game bends. Where they are few, their place cannot be known. */
  readonly bends: boolean;
}

/** Three numbers for each triangle, each one as its distance to one of the last two. */
const readFaces = (data: Uint8Array): Uint32Array => {
  const faces: number[] = [];
  const last = [0, 0];
  let at = 0;
  const next = () => {
    let code = 0;
    for (let shift = 0; shift < 35; shift += 7) {
      const byte = data[at++] ?? 0;
      code |= (byte & 0x7f) << shift;
      if (byte < 0x80) break;
    }
    const which = code & 1;
    last[which] = (last[which] + ((code >>> 2) ^ -((code >>> 1) & 1))) | 0;
    return last[which] >>> 0;
  };
  while (at < data.length) {
    const a = next();
    if (at > data.length) break;
    const b = next();
    faces.push(a, next(), b);
  }
  return Uint32Array.from(faces);
};

/** The vertices of all the parts, in several buffers. */
const readBuffers = (data: Uint8Array): (Buffer | null)[] => {
  const bytes = new Bytes(data);
  bytes.skip(16);
  const from = bytes.u32();
  const count = bytes.u32();
  bytes.goTo(from);
  if (count * 32 > bytes.left) throw new RangeError('The file says it holds more than it does.');
  const heads = Array.from({ length: count }, () => {
    const vertices = bytes.u32();
    const stride = bytes.u8();
    const packed = bytes.u24();
    const loose = bytes.u32();
    bytes.skip(8);
    const kind = bytes.u32();
    bytes.skip(8);
    return { vertices, stride, packed, loose, kind };
  });
  return heads.map(({ vertices, stride, packed, loose, kind }) => {
    const block = bytes.take(vertices * stride);
    const list = bytes.take(packed || loose);
    const layout = LAYOUTS[`${kind}-${stride}`];
    /* One that cannot be read costs the parts drawn from it, not the aircraft. */
    if (!layout) return null;
    const [pointAt, pointKind, sheetAt, sheetKind] = layout;
    const view = new DataView(block.buffer, block.byteOffset, block.byteLength);
    const points = new Float32Array(vertices * 3);
    const sheet = new Float32Array(vertices * 2);
    for (let i = 0; i < vertices; i++) {
      const p = i * stride + pointAt;
      for (let c = 0; c < 3; c++) points[i * 3 + c] = pointKind === 's' ? view.getInt16(p + c * 2, true) / 32768 : view.getFloat32(p + c * 4, true);
      const s = i * stride + sheetAt;
      if (sheetKind) for (let c = 0; c < 2; c++) sheet[i * 2 + c] = sheetKind === 's' ? view.getInt16(s + c * 2, true) / 4096 : view.getFloat32(s + c * 4, true);
    }
    let faces: Uint32Array;
    if (packed) faces = readFaces(list.subarray(1, packed - 4));
    else {
      const indices = new DataView(list.buffer, list.byteOffset, list.byteLength);
      faces = Uint32Array.from({ length: Math.floor(loose / 6) * 3 }, (_, i) => indices.getUint16(i * 2, true));
    }
    return { points, sheet, faces, bends: kind === 5 };
  });
};

interface Draw {
  readonly material: number;
  readonly buffer: number;
  readonly firstFace: number;
  readonly faces: number;
  readonly firstVertex: number;
}

const readDraws = (bytes: Bytes): Draw[] => {
  bytes.skip(4);
  let count = bytes.u32();
  bytes.skip(8);
  const ends = Array.from({ length: 8 }, () => bytes.u16());
  const passes = bytes.i32();
  bytes.skip(4);
  if (passes >= 0) count += ends[2];
  if (count * 48 > bytes.left) throw new RangeError('The file says it holds more than it does.');
  return Array.from({ length: count }, () => {
    bytes.skip(8);
    const material = bytes.u64();
    const buffer = bytes.u64();
    bytes.skip(12);
    const firstFace = Math.floor(bytes.u32() / 3);
    const faces = bytes.u32();
    return { material, buffer, firstFace, faces, firstVertex: bytes.u32() };
  });
};

/** By name, how each node is turned and where it is: twelve numbers, by columns. */
const readSkeleton = (data: Uint8Array): Map<string, Float64Array> => {
  const bytes = new Bytes(data);
  bytes.skip(4);
  const start = bytes.at;
  const inner = data.subarray(start);
  const count = bytes.count(160);
  const nodes = new Map<string, Float64Array>();
  for (let i = 0; i < count; i++) {
    bytes.goTo(start + 4 + i * 160 + 64);
    const world = Float64Array.from({ length: 16 }, () => bytes.f32());
    bytes.skip(24);
    nodes.set(textAt(inner, bytes.u32() + 4), world);
  }
  return nodes;
};

/** Reads an aircraft from the bytes of its model and its skeleton. */
export const readModel = (data: Uint8Array, skeletonData: Uint8Array): Model => {
  const skeleton = readSkeleton(skeletonData);
  const bytes = new Bytes(data);
  bytes.skip(4);
  const textures = bytes.u32();
  const materials = bytes.u32();
  bytes.skip(4);
  const size = bytes.u32();
  if (textures !== 0xffff_ffff || materials !== 0xffff_ffff) {
    bytes.skip(4);
    const to = bytes.u32() + 0x18;
    bytes.goTo(to);
  }
  if (!(size & 0xc000_0000)) throw new Error('The model keeps its shape in another file.');
  const buffers = readBuffers(readPacked(bytes));

  const headSize = bytes.u32();
  const head = new Bytes(bytes.take(headSize - 4));
  const levelCount = head.u32();
  if (levelCount > 16) throw new RangeError('The file says it holds more than it does.');
  head.skip(32);
  const offset = [0, 0, 0];
  const scale = [1, 1, 1];
  if (headSize > 0x28) {
    for (let c = 0; c < 4; c++) offset[c] = head.f32();
    for (let c = 0; c < 4; c++) scale[c] = head.f32();
  }
  const drawsAt = Array.from({ length: levelCount }, () => {
    const at = bytes.u64();
    bytes.skip(8);
    return at;
  });

  const scene = new Bytes(bytes.take(bytes.u32()));
  const indicesAt = scene.u32();
  const nameCount = scene.u32();
  scene.skip(8);
  scene.skip(4);
  const nodeCount = scene.u32();
  scene.skip(8);
  const text = scene.take(indicesAt - 0x20);
  if (nameCount * 8 > scene.left) throw new RangeError('The file says it holds more than it does.');
  const names = Array.from({ length: nameCount }, () => textAt(text, scene.u64() - 0x20));
  const nameOf = new Map(Array.from({ length: nodeCount }, (_, i) => [scene.u16(), names[i]]));

  const levels = drawsAt.map((at) => {
    const from = bytes.at;
    bytes.skip(4);
    const count = bytes.u32();
    bytes.skip(24);
    if (count * 32 > bytes.left) throw new RangeError('The file says it holds more than it does.');
    const nodes = Array.from({ length: count }, () => {
      bytes.skip(24);
      const id = bytes.u32();
      bytes.skip(4);
      return id;
    });
    bytes.goTo(from + at);
    return nodes.map((id) => ({ name: nameOf.get(id) ?? '', draws: readDraws(bytes) }));
  });

  const facesOf = (level: (typeof levels)[number], only: (buffer: Buffer | null | undefined) => boolean) =>
    level.reduce((sum, { draws }) => sum + draws.reduce((all, d) => all + (only(buffers[d.buffer]) ? d.faces : 0), 0), 0);
  const place = (level: (typeof levels)[number]): Part[] => {
    const mostBend = facesOf(level, (b) => !!b?.bends) * 2 >= facesOf(level, () => true);
    return level.flatMap(({ name, draws }) => {
      const world = skeleton.get(name);
      if (!mostBend && draws.some(({ buffer }) => buffers[buffer]?.bends)) return [];
      return draws.flatMap(({ material, buffer, firstFace, faces, firstVertex }) => {
        const from = buffers[buffer];
        if (!from) return [];
        const list = from.faces.subarray(firstFace * 3, (firstFace + faces) * 3);
        const count = Math.floor(list.length / 3) * 3;
        const corners = new Float32Array(count * 3);
        const sheet = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) {
          const v = list[i] + firstVertex;
          if (v * 3 + 2 >= from.points.length) throw new RangeError('A part of the model points to nothing.');
          const x = from.points[v * 3] * scale[0] + offset[0];
          const y = from.points[v * 3 + 1] * scale[1] + offset[1];
          const z = from.points[v * 3 + 2] * scale[2] + offset[2];
          for (let c = 0; c < 3; c++) {
            const placed = world ? world[c] * x + world[c + 4] * y + world[c + 8] * z + world[c + 12] : [x, y, z][c];
            corners[i * 3 + c] = c === 2 ? -placed : placed;
          }
          sheet[i * 2] = from.sheet[v * 2];
          sheet[i * 2 + 1] = from.sheet[v * 2 + 1];
        }
        return [{ name, material, corners, sheet }];
      });
    });
  };
  const origins = new Map([...skeleton].map(([name, world]) => [name, [world[12], world[13], -world[14]] as const]));
  return { levels: levels.map(place), origins };
};
