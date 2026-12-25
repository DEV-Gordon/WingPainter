import { expect, test } from 'vitest';
import { listPack, listSize, listTextures, Materials, nameAtFullSize, PACK_HEAD, readModel, TEXTURES_HEAD, texturesSize } from '../src/index';
import { materialsFile, modelFile, packFile, skeletonFile, texturesFile } from './support/files';
import { flash, jet, materialsOf } from './support/invented';

const parts = [...jet(), flash('flare01', 5, 0.6, 0.2)];

test('A model comes out of its files as it went in', () => {
  const { levels, origins } = readModel(modelFile(parts), skeletonFile(parts));
  expect(levels).toHaveLength(1);
  expect(levels[0].map(({ name, material }) => [name, material])).toEqual(parts.map(({ name, material }) => [name, material]));
  levels[0].forEach((part, i) => {
    part.corners.forEach((v, k) => expect(v).toBeCloseTo(parts[i].corners[k], 4));
    part.sheet.forEach((v, k) => expect(v).toBeCloseTo(parts[i].sheet[k], 4));
  });
  expect(origins.get('jet_flame01')?.[0]).toBeCloseTo(-5.6, 4);
});

test('The materials of each model are read, and an unknown model has none', () => {
  const list = new Materials(materialsFile(new Map([['toy', materialsOf('toy')], ['other', materialsOf('other')]])));
  expect(list.of('toy')).toEqual(materialsOf('toy'));
  expect(list.of('other')).toEqual(materialsOf('other'));
  expect(list.of('nobody')).toBeNull();
});

test('A pack says what it holds from its first bytes', () => {
  const model = modelFile(parts);
  const skeleton = skeletonFile(parts);
  const file = packFile([{ name: 'toy', kind: 'model', bytes: model }, { name: 'sound', kind: 'other', bytes: new Uint8Array(7) }, { name: 'toy_skeleton', kind: 'skeleton', bytes: skeleton }]);
  const list = listPack(file.subarray(0, listSize(file.subarray(0, PACK_HEAD))));
  expect(list.map(({ name, kind }) => [name, kind])).toEqual([['toy', 'model'], ['toy_skeleton', 'skeleton']]);
  expect(file.slice(list[0].offset, list[0].offset + list[0].size)).toEqual(model);
  expect(file.slice(list[1].offset, list[1].offset + list[1].size)).toEqual(skeleton);
});

test('AC-012-6 A damaged file is an error, never a page that hangs', () => {
  const model = modelFile(parts);
  const skeleton = skeletonFile(parts);
  const materials = materialsFile(new Map([['toy', materialsOf('toy')]]));
  expect(() => readModel(model.subarray(0, 3000), skeleton)).toThrow();
  expect(() => readModel(new Uint8Array(200), skeleton)).toThrow();
  expect(() => new Materials(materials.subarray(0, 90))).toThrow();
  expect(() => listSize(new Uint8Array(16).fill(255))).toThrow();
  /* Any byte may be wrong. Whatever comes out, it comes out soon. */
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 150; i++) {
    const broken = model.slice();
    for (let k = 0; k < 4; k++) broken[Math.floor(random() * (i % 2 ? broken.length : 400))] = Math.floor(random() * 256);
    const before = performance.now();
    try {
      readModel(broken, skeleton);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
    }
    /* The computers of GitHub are shared and slow. */
    expect(performance.now() - before).toBeLessThan(process.env['CI'] ? 12_000 : 3000);
  }
});

test('AC-016-1 A pack of textures says how large each one is, without its pictures', () => {
  const file = texturesFile({ 'toy_c$hq*': [4096, 4096], 'Toy_Wing_c$hq*': [2048, 1024], 'toy_c$tq*': [64, 64] });
  const head = file.subarray(0, TEXTURES_HEAD);
  const size = texturesSize(head);
  expect(TEXTURES_HEAD + size).toBeLessThan(file.length);
  const sides = listTextures(head, file.slice(TEXTURES_HEAD, TEXTURES_HEAD + size));
  expect([...sides]).toEqual([['toy_c$hq*', 4096], ['toy_wing_c$hq*', 2048], ['toy_c$tq*', 64]]);
  expect([...sides.keys()].map(nameAtFullSize)).toEqual(['toy_c*', 'toy_wing_c*', null]);
});

test('AC-016-1 A damaged pack of textures is an error, never a page that hangs', () => {
  const file = texturesFile({ 'toy_c$hq*': [4096, 4096], 'toy_n$hq*': [4096, 4096] });
  const head = file.subarray(0, TEXTURES_HEAD);
  const list = file.slice(TEXTURES_HEAD);
  expect(() => texturesSize(new Uint8Array(16).fill(255))).toThrow();
  expect(() => texturesSize(packFile([]).subarray(0, 16))).toThrow();
  expect(() => listTextures(head, list.subarray(0, 90))).toThrow();
  const many = head.slice();
  many.fill(255, 8, 12);
  expect(() => listTextures(many, list)).toThrow();
  let seed = 7;
  const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  for (let i = 0; i < 500; i++) {
    const broken = list.slice();
    for (let k = 0; k < 4; k++) broken[Math.floor(random() * broken.length)] = Math.floor(random() * 256);
    try {
      listTextures(head, broken);
    } catch (error) {
      expect(error).toBeInstanceOf(Error);
    }
  }
});
