/* Makes public/cover/su-25.glb, the aircraft that turns on the first screen: our own Su-25, lighter, and painted by our
   engine. Nothing of the game goes in it: the texture coordinates of su-25.glb are left out, and the sheet is laid
   again from its shape alone. Run it from the root with `node own-models/source/cover.js` after any change. */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { build } from 'esbuild';
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js';
import sharp from 'sharp';

const root = join(import.meta.dirname, '../..');
const SIDE = 2048;
/** The picture that is written. */
const PICTURE = 2048;
const RANGE = 10;
const TRIANGLES = 16_000;
/** Beyond this, a side belongs to the pods of the wing tips, which would hide the body. */
const FAR = 3.5;

const load = async (contents) => {
  const { outputFiles } = await build({ stdin: { contents, resolveDir: root, loader: 'ts' }, bundle: true, format: 'esm', platform: 'neutral', write: false });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].contents).toString('base64')}`);
};
const { canvasOf, draw, nearestOf, decodeMap, paint, prepare, SCHEMES } = await load(`
  export { canvasOf, draw, nearestOf } from './packages/game-files/src/measure/raster';
  export { decodeMap, paint, prepare } from './packages/engine/src/index';
  export { SCHEMES } from './apps/web/src/app/projects/schemes';`);

/* ---- The model ---- */
const file = readFileSync(join(root, 'own-models/su-25.glb'));
const jsonLength = file.readUInt32LE(12);
const model = JSON.parse(file.subarray(20, 20 + jsonLength));
const numbers = (accessor, Type, size) => {
  const { bufferView, byteOffset = 0, count } = model.accessors[accessor];
  const at = 28 + jsonLength + (model.bufferViews[bufferView].byteOffset ?? 0) + byteOffset;
  return new Type(file.buffer.slice(file.byteOffset + at, file.byteOffset + at + count * size * Type.BYTES_PER_ELEMENT));
};
const meshOf = (name) => {
  const [{ attributes, indices }] = model.meshes.find((mesh) => mesh.name === name).primitives;
  const Index = { 5123: Uint16Array, 5125: Uint32Array }[model.accessors[indices].componentType];
  return { position: numbers(attributes.POSITION, Float32Array, 3), normal: numbers(attributes.NORMAL, Float32Array, 3), index: Uint32Array.from(numbers(indices, Index, 1)) };
};

/** Joins the corners that were apart only for the sheet of the game, and leaves fewer triangles. */
await MeshoptSimplifier.ready;
const lighter = ({ position, normal, index }, triangles) => {
  const ids = new Map();
  const [points, normals] = [[], []];
  const joined = index.map((v) => {
    const key = [...position.subarray(v * 3, v * 3 + 3), ...normal.subarray(v * 3, v * 3 + 3)].map((n) => Math.round(n * 1000)).join();
    let id = ids.get(key);
    if (id === undefined) {
      ids.set(key, (id = ids.size));
      points.push(...position.subarray(v * 3, v * 3 + 3));
      normals.push(...normal.subarray(v * 3, v * 3 + 3));
    }
    return id;
  });
  const [all, facing] = [Float32Array.from(points), Float32Array.from(normals)];
  const [few] = MeshoptSimplifier.simplifyWithAttributes(joined, all, 3, facing, 3, [0.3, 0.3, 0.3], null, Math.min(joined.length, triangles * 3), 0.01);
  return { position: all, normal: facing, index: few };
};
const skin = lighter(meshOf('paint'), TRIANGLES);

/* ---- Its sheet: seen from above, from below and from each side ---- */
const count = skin.index.length / 3;
const corners = Float32Array.from([...skin.index].flatMap((v) => [...skin.position.subarray(v * 3, v * 3 + 3)]));
const across = [0, 1, 2].map((c) => {
  const values = corners.filter((_, i) => i % 3 === c);
  return { low: values.reduce((a, b) => Math.min(a, b)), high: values.reduce((a, b) => Math.max(a, b)) };
});
const [long, tall, wide] = across.map(({ low, high }) => high - low);
const GAP = 0.15;
const PODS = 1.6;
const scale = SIDE / Math.max(2 * long + 3 * GAP, wide + 2 * tall + 5 * GAP + PODS);
const rows = [GAP, wide + 2 * GAP, wide + tall + 3 * GAP];
const FROM = {
  top: { left: GAP, up: rows[0], down: (y, z) => z - across[2].low, near: (y) => y },
  bottom: { left: long + 2 * GAP, up: rows[0], down: (y, z) => z - across[2].low, near: (y) => -y },
  right: { left: GAP, up: rows[1], down: (y) => across[1].high - y, near: (y, z) => z },
  left: { left: long + 2 * GAP, up: rows[1], down: (y) => across[1].high - y, near: (y, z) => -z },
  farRight: { left: GAP, up: rows[2], down: (y) => PODS / 2 - y, near: (y, z) => z },
  farLeft: { left: long + 2 * GAP, up: rows[2], down: (y) => PODS / 2 - y, near: (y, z) => -z },
};
const views = Array.from({ length: count }, (_, t) => {
  const c = corners.subarray(t * 9, t * 9 + 9);
  const [u, v] = [3, 6].map((o) => [0, 1, 2].map((k) => c[o + k] - c[k]));
  const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
  if (Math.abs(n[1]) > 0.55 * Math.hypot(...n)) return n[1] > 0 ? 'top' : 'bottom';
  const z = (c[2] + c[5] + c[8]) / 3;
  return (Math.abs(z) > FAR ? ['farRight', 'farLeft'] : ['right', 'left'])[n[2] > 0 ? 0 : 1];
});
const texelOf = (view, x, y, z) => {
  const { left, up, down } = FROM[view];
  return [(left + x - across[0].low) * scale, (up + down(y, z)) * scale];
};
const flat = new Float32Array(count * 9);
for (let k = 0; k < count * 3; k++) {
  const view = views[Math.floor(k / 3)];
  const [x, y, z] = corners.subarray(k * 3, k * 3 + 3);
  flat.set([...texelOf(view, x, y, z), FROM[view].near(y, z)], k * 3);
}
const canvas = canvasOf(SIDE, SIDE);
draw(canvas, flat);

/* ---- Its map, as the engine reads it, and the paint ---- */
const texels = SIDE * SIDE;
const map = new Uint8ClampedArray(texels * 12);
const near = nearestOf(Uint8Array.from(canvas.triangle, (t) => (t < 0 ? 0 : 1)), SIDE, SIDE);
for (let i = 0; i < texels; i++) {
  const from = near[i];
  const t = canvas.triangle[from];
  const [v, w] = [canvas.second[from], canvas.third[from]];
  const at = (list, c) => list(0, c) * (1 - v - w) + list(1, c) * v + list(2, c) * w;
  const [x, y, z] = [0, 1, 2].map((c) => at((k) => corners[t * 9 + k * 3 + c], c));
  const [, ny, nz] = [0, 1, 2].map((c) => at((k) => skin.normal[skin.index[t * 3 + k] * 3 + c], c));
  [x, y, z].forEach((value, c) => {
    const whole = Math.round(((value + RANGE) / (2 * RANGE)) * 4095);
    map[i * 4 + c] = whole >> 4;
    map[(texels + i) * 4 + c] = (whole & 15) << 4;
  });
  if (views[t] === 'bottom') map[(texels + i) * 4] |= 8;
  map[(texels + i) * 4 + 2] |= Math.abs(z) > 1.5 ? 1 : 0;
  const nibble = (n) => Math.max(0, Math.min(15, Math.round((n + 1) * 7.5)));
  map.set([200, nibble(ny) * 16 + nibble(nz), 255, 255], (2 * texels + i) * 4);
}
const scheme = SCHEMES.find(({ side, name }) => side === 'East' && name === 'Tactical');
const { pattern } = scheme;
const project = {
  layers: [
    { kind: 'camouflage', id: 'camouflage', scheme: scheme.name, pattern, seeds: { [pattern]: 1482 }, colors: { [pattern]: scheme.colors }, size: scheme.size, area: 'Whole aircraft', coversUnderside: false },
    { kind: 'base', id: 'base', color: '#b09e78', underside: { ...scheme.underside, seed: 1482 } },
  ],
};
/* Read on our model: where the sides turn into the belly. */
const platform = { range: RANGE, edge: { low: -0.9, span: 0.012, half: 1.4, curve: [0, 1.5, 1.3, long / 2] } };
const rgba = new Uint8ClampedArray(texels * 4);
paint(decodeMap(map, SIDE, SIDE * 3, { metresPerTexel: 1 / scale, range: RANGE }), prepare(project, platform, {}), rgba);
const picture = await sharp(rgba, { raw: { width: SIDE, height: SIDE, channels: 4 } }).removeAlpha().resize(PICTURE).webp({ quality: 82 }).toBuffer();

/* ---- The file ---- */
const pieces = [];
const json = { asset: { version: '2.0', generator: 'WingPainter', copyright: 'Based on a plan by Kaboldy, CC BY-SA 3.0' }, extensionsUsed: ['KHR_mesh_quantization', 'EXT_texture_webp'], extensionsRequired: ['KHR_mesh_quantization', 'EXT_texture_webp'], scene: 0, scenes: [{ nodes: [] }], nodes: [], meshes: [], accessors: [], bufferViews: [] };
let size = 0;
const view = (data, more = {}) => {
  const bytes = Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  const padded = Buffer.concat([bytes, Buffer.alloc((4 - (bytes.length % 4)) % 4)]);
  pieces.push(padded);
  json.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: bytes.length, ...more });
  size += padded.length;
  return json.bufferViews.length - 1;
};
const add = (data, componentType, type, count, more = {}, layout = {}) => json.accessors.push({ bufferView: view(data, layout), componentType, count, type, ...more }) - 1;
/** Positions as whole steps of a third of a millimetre. */
const STEP = RANGE / 32767;
const addMesh = (name, { position, normal, index }, sheetOf) => {
  const ids = new Map();
  const [points, normals, sheet] = [[], [], []];
  const [low, high] = [[1e9, 1e9, 1e9], [-1e9, -1e9, -1e9]];
  const order = Uint16Array.from(index, (v, k) => {
    const key = sheetOf ? `${v} ${views[Math.floor(k / 3)]}` : v;
    let id = ids.get(key);
    if (id === undefined) {
      ids.set(key, (id = ids.size));
      const at = [...position.subarray(v * 3, v * 3 + 3)];
      const steps = at.map((n) => Math.round(n / STEP));
      steps.forEach((n, c) => ((low[c] = Math.min(low[c], n)), (high[c] = Math.max(high[c], n))));
      points.push(...steps, 0);
      normals.push(...[...normal.subarray(v * 3, v * 3 + 3)].map((n) => Math.round(n * 127)), 0);
      if (sheetOf) sheet.push(...sheetOf(views[Math.floor(k / 3)], ...at).map((n) => Math.round((n / SIDE) * 65535)));
    }
    return id;
  });
  if (ids.size > 65535) throw new Error(`${name} has too many corners.`);
  const attributes = {
    POSITION: add(Int16Array.from(points), 5122, 'VEC3', ids.size, { min: low, max: high }, { byteStride: 8, target: 34962 }),
    NORMAL: add(Int8Array.from(normals), 5120, 'VEC3', ids.size, { normalized: true }, { byteStride: 4, target: 34962 }),
    ...(sheetOf && { TEXCOORD_0: add(Uint16Array.from(sheet), 5123, 'VEC2', ids.size, { normalized: true }, { byteStride: 4, target: 34962 }) }),
  };
  const indices = add(order, 5123, 'SCALAR', order.length, {}, { target: 34963 });
  json.meshes.push({ name, primitives: [{ attributes, indices, ...(sheetOf && { material: 0 }) }] });
  json.nodes.push({ name, mesh: json.meshes.length - 1, scale: [STEP, STEP, STEP] });
  json.scenes[0].nodes.push(json.nodes.length - 1);
  console.log(name, order.length / 3, 'triangles,', ids.size, 'corners');
};
addMesh('paint', skin, texelOf);
addMesh('glass', lighter(meshOf('glass'), 1200));
addMesh('dark', lighter(meshOf('dark'), 1500));
json.images = [{ bufferView: view(picture), mimeType: 'image/webp' }];
json.textures = [{ extensions: { EXT_texture_webp: { source: 0 } } }];
json.materials = [{ pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0 } }];
json.buffers = [{ byteLength: size }];
const text = Buffer.from(JSON.stringify(json));
const head = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, ' ')]);
const chunk = (kind, data) => {
  const start = Buffer.alloc(8);
  start.writeUInt32LE(data.length, 0);
  start.writeUInt32LE(kind, 4);
  return Buffer.concat([start, data]);
};
const body = Buffer.concat([chunk(0x4e4f534a, head), chunk(0x004e4942, Buffer.concat(pieces))]);
const top = Buffer.alloc(12);
top.writeUInt32LE(0x46546c67, 0);
top.writeUInt32LE(2, 4);
top.writeUInt32LE(body.length + 12, 8);
writeFileSync(join(root, 'public/cover/su-25.glb'), Buffer.concat([top, body]));
console.log(`${Math.round((body.length + 12) / 1000)} kB, of them ${Math.round(picture.length / 1000)} of picture`);
