import { expect, test } from 'vitest';
import { bareShape, readModel } from '../src/index';
import { modelFile, skeletonFile, type InventedPart } from './support/files';
import { box, jet, materialsOf, POD, SECOND } from './support/invented';

const shapeOf = (parts: readonly InventedPart[]) => {
  const glb = bareShape(readModel(modelFile(parts), skeletonFile(parts)), materialsOf('toy'));
  const length = new DataView(glb.buffer).getUint32(12, true);
  return JSON.parse(new TextDecoder().decode(glb.subarray(20, 20 + length))) as { meshes: { name: string }[]; accessors: { type: string; min?: number[]; max?: number[] }[] };
};

test('AC-019-6 the shape alone: one mesh for each texture, without what hangs from it', () => {
  const { meshes, accessors } = shapeOf([...jet({ wing: SECOND }), box('gunpod', [10, 6], [0, -5, 2.8], [2, -4.4, 3.2], POD)]);
  expect(meshes.map(({ name }) => name).slice(0, 2)).toEqual(['paint', 'paint-2']);
  const places = accessors.filter(({ min }) => min);
  expect(Math.min(...places.map(({ min }) => min![1]))).toBeGreaterThan(-4);
  expect(Math.max(...places.map(({ max }) => max![0]))).toBeGreaterThan(4);
});
