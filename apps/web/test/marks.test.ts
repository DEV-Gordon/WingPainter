import type { MarkImage, Platform, Project } from '@wingpainter/engine';
import { describe, expect, it } from 'vitest';
import { toyPlatform } from '../../../packages/engine/test/support/toy';
import { finishEdge } from '../src/app/engine/image-art';
import { findLayer, type Edit } from '../src/app/projects/edits';
import { addCopy, addItems, addPlace, copyItem, dropItem, dropPlace, editImage, editPlace, editText, labelOf, moveItem, newItem, newText } from '../src/app/projects/mark-edits';
import { fullProject } from '../src/app/projects/new-project';
import { caught, dragged, firstZone, freeZone, inFeet, isShared, nudged, placeAt, placeIn } from '../src/app/projects/places';

const platform: Platform = {
  ...toyPlatform,
  zones: { Nose: ['side', 3, 0, 0.6, 0.4, 0.5], Tail: ['side', -3, 1, 0, 0.6, 0.9], 'Wing tops': ['top', 0, 0.15, 3, 0.8, 1.2] },
  shift: { Nose: [0.1, 0.2], tailNumber: 0.3, tailImage: -0.1 },
};
const start = fullProject(platform);
const after = (project: Project, ...edits: Edit[]) => edits.reduce((p, edit) => edit(p), project);
const items = (project: Project) => findLayer(project, 'marks')!.items;
const image = (name: string) => newItem({ name, image: { source: 'sample:star', shape: 'Original' } }, [placeIn(platform, 'Tail', 'marks')]);

describe('places', () => {
  it('each zone has a size and a shift for numbers and another one for images', () => {
    expect(placeIn(platform, 'Nose', 'numbers')).toMatchObject({ axis: 'side', x: 3, y: 0, z: 0.6, size: 0.4, bothSides: true });
    expect(placeIn(platform, 'Nose', 'marks')).toMatchObject({ x: 3.1, y: 0.2, size: 0.5 });
    expect(placeIn(platform, 'Tail', 'numbers').y).toBeCloseTo(1.3);
    expect(placeIn(platform, 'Tail', 'marks').y).toBeCloseTo(0.9);
  });
  it('a new item goes to the first free zone', () => {
    const [wing, tail, nose] = ['Wing tops', 'Tail', 'Nose'].map((zone) => placeIn(platform, zone, 'marks'));
    expect(freeZone(platform, [])).toBe('Wing tops');
    expect(freeZone(platform, [wing])).toBe('Tail');
    expect(freeZone(platform, [wing, tail])).toBe('Nose');
    expect(freeZone(platform, [wing, tail, nose])).toBe('Wing tops');
  });
  it('a click says the side it faces', () => {
    expect(placeAt([1, 0.2, 2], [0, 1, 0], 'marks', [])).toMatchObject({ id: 'Free 1', axis: 'top', x: 1, y: 0.2, z: 2 });
    expect(placeAt([1, 0.2, 2], [0, -1, 0], 'marks', [])).toMatchObject({ axis: 'bottom' });
    /* The left face of a fin in the middle. */
    expect(placeAt([1, 0.2, 0.01], [0, 0, -1], 'marks', [])).toMatchObject({ axis: 'side', z: -0.01 });
    const first = placeAt([0, 0, 1], [0, 0, 1], 'numbers', []);
    expect(placeAt([0, 0, 1], [0, 0, 1], 'numbers', [first]).id).toBe('Free 2');
  });
  it('drags the original and the copy with the hand', () => {
    const wing = placeIn(platform, 'Wing tops', 'marks');
    const up = [0, 1, 0] as const;
    expect(dragged(wing, false, [0, 0.15, 3.2], [1, 0.2, 3.7], up)).toEqual({ x: 1, y: 0.2, z: 3.5 });
    expect(dragged(wing, true, [0, 0.15, -3.2], [1, 0.2, -3.7], up)).toEqual({ x: 1, y: 0.2, z: 3.5 });
    expect(dragged(wing, false, [0, 0.15, 3], [1, 0, 3], [0, -1, 0])).toBeNull();
    const nose = placeIn(platform, 'Nose', 'numbers');
    expect(dragged(nose, true, [3, 0, -0.6], [2, 0.1, -0.5], [0, 0, -1])).toEqual({ x: 2, y: 0.1, z: 0.5 });
    expect(dragged(nose, false, [3, 0, 0.6], [2, 0.1, 0.1], [0, 1, 0.1])).toBeNull();
  });
  it('arrows, quarter turns and sizes', () => {
    expect(nudged(placeIn(platform, 'Nose', 'numbers'), 0.02, 0)).toEqual({ x: 3.02, y: 0 });
    expect(nudged(placeIn(platform, 'Wing tops', 'marks'), 0, 0.02)).toEqual({ x: 0.02, z: 3 });
    expect([3, -3, 4, 87, 93, -92, 178, -177, 45].map(caught).map((n) => n + 0)).toEqual([0, 0, 4, 90, 90, -90, 180, -180, 45]);
    expect([0.2, 0.3, 0.45, 5].map(inFeet)).toEqual(['8 in', '12 in', '1.5 ft', '16.4 ft']);
  });
});

describe('images and texts', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(image);
  const three = after(start, addItems([b, c]), addItems([a]));
  it('go on top, move, and leave', () => {
    expect(items(three)).toEqual([a, b, c]);
    expect(items(after(three, moveItem(c.id, -1)))).toEqual([a, c, b]);
    expect(items(after(three, moveItem(a.id, -1)))).toEqual([a, b, c]);
    expect(items(after(three, dropItem(b.id)))).toEqual([a, c]);
  });
  it('a copy goes right above, in one place of its own', () => {
    const copy = copyItem(b, placeIn(platform, 'Nose', 'marks'));
    expect(items(after(three, addCopy(b.id, copy))).map(({ name }) => name)).toEqual(['a', 'b copy', 'b', 'c']);
    expect(copy).toMatchObject({ image: b.image, places: [{ id: 'Nose' }] });
    expect(copy.id).not.toBe(b.id);
  });
  it('each one has its own places and settings', () => {
    const changed = after(three, addPlace(b.id, placeIn(platform, 'Nose', 'marks')), editPlace(b.id, 'Tail', { size: 3 }), editImage(b.id, { shape: 'Circle' }));
    expect(items(changed)[1]).toMatchObject({ image: { source: 'sample:star', shape: 'Circle' }, places: [{ id: 'Tail', size: 3 }, { id: 'Nose' }] });
    expect(items(changed)[0]).toEqual(a);
    expect(items(after(changed, dropPlace(b.id, 'Tail')))[1].places.map(({ id }) => id)).toEqual(['Nose']);
    expect(findLayer(after(start, dropPlace('numbers', 'Nose')), 'numbers')!.places).toEqual([]);
  });
  it('a text has 6 lines and 160 characters at most, and is called by its first line', () => {
    const text = newItem({ text: newText }, []);
    const write = (value: string) => items(after(start, addItems([text]), editText(text.id, { value })))[0];
    expect(write('1\n2\n3\n4\n5\n6\n7').text!.value).toBe('1\n2\n3\n4\n5\n6');
    expect(write('x'.repeat(200)).text!.value).toHaveLength(160);
    expect(labelOf(write('Red\nDevil'))).toBe('Red');
    expect(labelOf(write(' '))).toBe('Text');
  });
});

describe('the edge of an image', () => {
  const cut = (change: Partial<MarkImage>) => {
    const rgba = new Uint8ClampedArray(100 * 100 * 4).fill(255);
    finishEdge(rgba, 100, 100, { source: '', shape: 'Square', ...change });
    return (x: number, y: number) => [...rgba.subarray((y * 100 + x) * 4, (y * 100 + x) * 4 + 4)];
  };
  it('a circle has no corners', () => {
    const at = cut({ shape: 'Circle' });
    expect([at(2, 2)[3], at(50, 50)[3], at(4, 50)[3]]).toEqual([0, 255, 255]);
  });
  it('the border has its colour, and only in squares and circles', () => {
    expect(cut({ border: 20, borderColor: '#ff0000' })(5, 50)).toEqual([255, 0, 0, 255]);
    expect(cut({ border: 20, borderColor: '#ff0000' })(15, 50)).toEqual([255, 255, 255, 255]);
    expect(cut({ shape: 'Original', border: 20, borderColor: '#ff0000' })(5, 50)).toEqual([255, 255, 255, 255]);
  });
  it('a soft edge fades little by little', () => {
    const at = cut({ softness: 100 });
    const alpha = [0, 10, 25, 40, 49].map((x) => at(x, 50)[3]);
    expect(alpha).toEqual([...alpha].sort((p, q) => p - q));
    expect(alpha[0]).toBeLessThan(5);
    expect(alpha[4]).toBeGreaterThan(250);
  });
});

describe('AC-012-13 places where both sides wear the same paint', () => {
  const same: Platform = { ...platform, shared: ['Nose', 'Wing tops'] };

  it('a new number starts on a place that is not one of them', () => {
    expect(firstZone(platform)).toBe('Nose');
    expect(firstZone(same)).toBe('Tail');
    expect(firstZone({ ...platform, shared: Object.keys(platform.zones) })).toBe('Nose');
    expect(freeZone(same, [])).toBe('Tail');
  });
  it('a mark is on one until it is moved away', () => {
    const place = placeIn(same, 'Nose', 'numbers');
    expect(isShared(same, place)).toBe(true);
    expect(isShared(platform, place)).toBe(false);
    expect(isShared(same, { ...place, x: place.x - 2 })).toBe(false);
    expect(isShared(same, placeIn(same, 'Tail', 'numbers'))).toBe(false);
  });
});
