/** Triangles of one thing to show, with their normals and where they are on the sheet, from 0 to 1. */
export interface MeshPart {
  readonly name: string;
  readonly corners: Float32Array;
  readonly normals: Float32Array;
  readonly sheet: Float32Array;
}

/** Joins the corners that are the same in everything. */
const joined = ({ corners, normals, sheet }: MeshPart) => {
  const n = corners.length / 3;
  const size = 1 << Math.ceil(Math.log2(n * 2 + 16));
  const slots = new Int32Array(size).fill(-1);
  const kept = new Int32Array(n);
  const index = new Uint32Array(n);
  let count = 0;
  const same = (i: number, j: number) => {
    for (let c = 0; c < 3; c++) if (Math.abs(corners[i * 3 + c] - corners[j * 3 + c]) > 1e-4 || Math.abs(normals[i * 3 + c] - normals[j * 3 + c]) > 1e-3) return false;
    return Math.abs(sheet[i * 2] - sheet[j * 2]) < 1e-5 && Math.abs(sheet[i * 2 + 1] - sheet[j * 2 + 1]) < 1e-5;
  };
  for (let i = 0; i < n; i++) {
    const key = Math.imul(Math.round(corners[i * 3] * 1000), 73856093) ^ Math.imul(Math.round(corners[i * 3 + 1] * 1000), 19349663) ^ Math.imul(Math.round(corners[i * 3 + 2] * 1000), 83492791);
    let slot = key & (size - 1);
    while (slots[slot] >= 0 && !same(i, kept[slots[slot]])) slot = (slot + 1) & (size - 1);
    if (slots[slot] < 0) {
      slots[slot] = count;
      kept[count++] = i;
    }
    index[i] = slots[slot];
  }
  const pick = (from: Float32Array, width: number) => {
    const to = new Float32Array(count * width);
    for (let i = 0; i < count; i++) for (let c = 0; c < width; c++) to[i * width + c] = from[kept[i] * width + c];
    return to;
  };
  return { corners: pick(corners, 3), normals: pick(normals, 3), sheet: pick(sheet, 2), index };
};

/** A `.glb` with one mesh for each part. */
export const glbOf = (parts: readonly MeshPart[]): Uint8Array<ArrayBuffer> => {
  const chunks: Uint8Array[] = [];
  const accessors: object[] = [];
  const bufferViews: object[] = [];
  let length = 0;
  const add = (data: Float32Array | Uint32Array, type: string, width: number, range = {}) => {
    const bytes = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    bufferViews.push({ buffer: 0, byteOffset: length, byteLength: bytes.length });
    accessors.push({ bufferView: bufferViews.length - 1, componentType: data instanceof Float32Array ? 5126 : 5125, count: data.length / width, type, ...range });
    chunks.push(bytes);
    length += bytes.length;
    return accessors.length - 1;
  };
  const meshes = parts.map((part) => {
    const { corners, normals, sheet, index } = joined(part);
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    corners.forEach((v, i) => {
      min[i % 3] = Math.min(min[i % 3], v);
      max[i % 3] = Math.max(max[i % 3], v);
    });
    const attributes = { POSITION: add(corners, 'VEC3', 3, { min, max }), NORMAL: add(normals, 'VEC3', 3), TEXCOORD_0: add(sheet, 'VEC2', 2) };
    return { name: part.name, primitives: [{ attributes, indices: add(index, 'SCALAR', 1) }] };
  });
  const nodes = parts.map(({ name }, mesh) => ({ name, mesh }));
  const json = JSON.stringify({ asset: { version: '2.0' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews, buffers: [{ byteLength: length }] });
  const text = new TextEncoder().encode(json.padEnd(Math.ceil(json.length / 4) * 4));
  const file = new Uint8Array(28 + text.length + length);
  new Uint32Array(file.buffer, 0, 5).set([0x46546c67, 2, file.length, text.length, 0x4e4f534a]);
  file.set(text, 20);
  new DataView(file.buffer).setUint32(20 + text.length, length, true);
  new DataView(file.buffer).setUint32(24 + text.length, 0x004e4942, true);
  let at = 28 + text.length;
  for (const chunk of chunks) {
    file.set(chunk, at);
    at += chunk.length;
  }
  return file;
};
