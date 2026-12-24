import type { Platform } from '@wingpainter/engine';
import sharp from 'sharp';
import { SIDE, texelAt, toyMap, toyPlatform } from '../../../packages/engine/test/support/toy';

/* The invented aircraft of the engine's tests, as the files the site downloads. It has two textures: the tube, and the
   wing with the fin. No real aircraft that is ready has two. */

export const toy: Platform = {
  ...toyPlatform,
  entry: 'B-52',
  name: 'Toy',
  about: 'Nowhere, toy',
  zones: { Nose: ['side', 3, 0, 0.6, 0.5, 0.5], 'Wing tops': ['top', 0, 0.15, 3, 1, 3] },
  variants: [{ ...toyPlatform.variants[0], file: 'b_52h', status: 'checked', textures: [{ map: 'sheet', from: 'toy_c*' }, { map: 'sheet-2', from: 'toy_2_c*' }] }],
};

/** Rows of the sheet that show the tube. */
const TUBE = 205;

const mapOf = (texture: number) => {
  const rgba = toyMap();
  const aux = SIDE * SIDE * 8;
  for (let i = 0; i < SIDE * SIDE; i++) if (Math.floor(i / SIDE) < TUBE !== (texture === 0)) rgba[aux + i * 4 + 2] = 0;
  return sharp(rgba, { raw: { width: SIDE, height: SIDE * 3, channels: 4 } }).removeAlpha().webp({ lossless: true }).toBuffer();
};

interface Part {
  readonly name: string;
  readonly position: number[];
  readonly normal: number[];
  readonly uv: number[];
  readonly index: number[];
}

/** The aircraft as a grid of the sheet, one point every few texels. */
const paintPart = (name: string, firstRow: number, lastRow: number): Part => {
  const STEP = 5;
  const part: Part = { name, position: [], normal: [], uv: [], index: [] };
  const ids = new Map<string, number>();
  const at = (u: number, v: number) => {
    const texel = u < SIDE && v < lastRow ? texelAt(u, v) : null;
    return texel && texel !== 'fixed' ? texel : null;
  };
  const idOf = (u: number, v: number) => {
    const key = `${u},${v}`;
    let id = ids.get(key);
    if (id === undefined) {
      const { p, ny, nz } = at(u, v)!;
      ids.set(key, (id = ids.size));
      part.position.push(...p);
      part.normal.push(0, ny, nz);
      part.uv.push((u + 0.5) / SIDE, (v + 0.5) / SIDE);
    }
    return id;
  };
  for (let v = firstRow; v < lastRow; v += STEP)
    for (let u = 0; u < SIDE; u += STEP) {
      const corners = [[u, v], [u + STEP, v], [u + STEP, v + STEP], [u, v + STEP]] as const;
      const points = corners.map(([a, b]) => at(a, b));
      const first = points[0];
      if (!first || points.some((p) => !p || p.flags === 4 || Math.hypot(...p.p.map((c, i) => c - first.p[i])) > 1)) continue;
      const [a, b, , d] = points.map((p) => p!.p);
      const e = b.map((c, i) => c - a[i]);
      const f = d.map((c, i) => c - a[i]);
      const facing = (e[2] * f[0] - e[0] * f[2]) * first.ny + (e[0] * f[1] - e[1] * f[0]) * first.nz;
      const ids = corners.map(([x, y]) => idOf(x, y));
      const order = facing > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2];
      part.index.push(...order.map((i) => ids[i]));
    }
  return part;
};

const plate = (name: string, x: number, y: number): Part => ({
  name,
  position: [x, y, -0.3, x, y, 0.3, x + 0.6, y, 0.3, x + 0.6, y, -0.3],
  normal: [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
  uv: [0, 0, 0, 1, 1, 1, 1, 0],
  index: [0, 1, 2, 0, 2, 3],
});

const glbOf = (parts: readonly Part[]): Buffer => {
  const chunks: Buffer[] = [];
  const accessors: object[] = [];
  const bufferViews: object[] = [];
  let offset = 0;
  const add = (data: Float32Array | Uint32Array, type: string, size: number) => {
    const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length });
    const along = (pick: (...values: number[]) => number) => [0, 1, 2].map((axis) => pick(...data.filter((_, i) => i % 3 === axis)));
    const range = type === 'VEC3' ? { min: along(Math.min), max: along(Math.max) } : {};
    accessors.push({ bufferView: bufferViews.length - 1, componentType: data instanceof Float32Array ? 5126 : 5125, count: data.length / size, type, ...range });
    chunks.push(bytes);
    offset += bytes.length;
    return accessors.length - 1;
  };
  const meshes = parts.map((p) => ({
    name: p.name,
    primitives: [
      {
        attributes: { POSITION: add(Float32Array.from(p.position), 'VEC3', 3), NORMAL: add(Float32Array.from(p.normal), 'VEC3', 3), TEXCOORD_0: add(Float32Array.from(p.uv), 'VEC2', 2) },
        indices: add(Uint32Array.from(p.index), 'SCALAR', 1),
      },
    ],
  }));
  const json = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: parts.map((_, i) => i) }], nodes: parts.map((p, i) => ({ name: p.name, mesh: i })), meshes, accessors, bufferViews, buffers: [{ byteLength: offset }] });
  const text = Buffer.from(json.padEnd(Math.ceil(json.length / 4) * 4));
  const u32 = (...values: number[]) => Buffer.from(Uint32Array.from(values).buffer);
  return Buffer.concat([u32(0x46546c67, 2, 28 + text.length + offset, text.length, 0x4e4f534a), text, u32(offset, 0x004e4942), ...chunks]);
};

const outlines = () => sharp({ create: { width: SIDE, height: SIDE, channels: 4, background: { r: 255, g: 255, b: 255, alpha: 0 } } }).webp({ lossless: true }).toBuffer();

const json = (value: unknown) => ({ body: JSON.stringify(value), contentType: 'application/json' });
const webp = async (body: Promise<Buffer>) => ({ body: await body, contentType: 'image/webp' });

/** Address under `platforms/` of each file. */
export const toyFiles: Promise<ReadonlyMap<string, { body: string | Buffer; contentType: string }>> = (async () =>
  new Map<string, { body: string | Buffer; contentType: string }>([
    ['index.json', json(['toy'])],
    ['toy/platform.json', json(toy)],
    ['toy/maps/viewer.glb', { body: glbOf([paintPart('paint', 0, 200), paintPart('paint-2', 210, SIDE), plate('glass', 1.5, 0.7), plate('dark', -1, -0.7)]), contentType: 'model/gltf-binary' }],
    ['toy/maps/texture.webp', await webp(mapOf(0))],
    ['toy/maps/sheet.webp', await webp(mapOf(0))],
    ['toy/maps/texture-2.webp', await webp(mapOf(1))],
    ['toy/maps/sheet-2.webp', await webp(mapOf(1))],
    ['toy/maps/outlines.webp', await webp(outlines())],
    ['toy/maps/outlines-2.webp', await webp(outlines())],
  ]))();
