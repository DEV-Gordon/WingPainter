import type { Outline, PaintLayer, Platform, Project, ShapeStroke, SignShape } from '@wingpainter/engine';
import { describe, expect, it } from 'vitest';
import { toyPlatform, toyStrokes } from '../../../packages/engine/test/support/toy';
import { frameOf } from '../src/app/editor/shapes';
import { fullProject } from '../src/app/projects/new-project';
import { addPaint, addStroke, mergeDown } from '../src/app/projects/paint-edits';
import { projectFrom } from '../src/app/projects/project-file';
import { addShapeCopy, copyOfShape, drawnShape, dropShape, editShape, fittedShape, INCH, inInches, moveShape, nameOfShape, nudgedShape, offered, paintAs, paintOf, seatAt, seatFrom, shapesOf, SIGN_NAMES, signShape, written, type FittedName } from '../src/app/projects/shape-edits';

const platform: Platform = { ...toyPlatform, zones: { Nose: ['side', 3, 0, 0.6, 0.4, 0.5] } };
const outline: Outline = {
  body: [[-5, -0.6, 0], [5, 0.6, 0.6]],
  canopy: 3.5,
  wing: { extent: [[-2, 0, 0.6], [2, 0.1, 5]], lead: [[0.6, 2], [5, 1]] },
  fin: { extent: [[-5, 0.6, 0], [-3, 3, 0.1]], lead: [[0.6, -3], [3, -4]], lean: [1, 0, 2, 0] },
  surfaces: { Rudder: [[-5, 1, 0], [-4.5, 2.8, 0.1]] },
};
const FITTED: readonly FittedName[] = ['Wing tips', 'Fin tip', 'Nose', 'Band', 'Stripes', 'Leading edges', 'Rudder'];
const side = { point: [1, 0, 0.6], normal: [0, 0, 1] } as const;
const every = (): ShapeStroke[] => [
  ...FITTED.map((name) => fittedShape(name, outline, '#d3222a')!),
  ...(['Rectangle', 'Ellipse', 'Ring', 'Triangle', 'Polygon'] as const).map((name) => drawnShape(name, seatAt(side, 1, 0.5), '#d3222a', true)),
  ...SIGN_NAMES.map((name) => signShape(name, (w, h) => seatAt(side, w, h), true)),
];
const withStrokes = (strokes: PaintLayer['strokes']): Project => strokes.reduce((project, stroke) => addStroke('a', stroke)(project), addPaint('a', '')(fullProject(platform)));
const paintIn = (project: Project) => project.layers.find((l): l is PaintLayer => l.kind === 'paint')!;
const reopen = (project: unknown) => projectFrom(JSON.parse(JSON.stringify(project)), platform);

describe('shapes on the aircraft', () => {
  it('only offers what it has', () => {
    expect(offered(outline)).toEqual(FITTED);
    expect(offered({ ...outline, wing: null, fin: null, surfaces: {} })).toEqual(['Nose', 'Band', 'Stripes']);
    expect(fittedShape('Elevators', outline, '#000000')).toBeNull();
    expect(fittedShape('Wing tips', { ...outline, wing: null }, '#000000')).toBeNull();
  });
  it('each one has a name and a frame', () => {
    expect(every().slice(0, 7).map(nameOfShape)).toEqual(FITTED);
    for (const shape of every()) expect(frameOf(shape, outline), nameOfShape(shape)).not.toBeNull();
    const tips = frameOf(fittedShape('Wing tips', outline, '#000000')!, outline)!;
    expect(tips.place.z - tips.art.width / 2).toBeCloseTo(5 - 20 * INCH);
    expect(tips.place.bothSides).toBe(true);
  });
});

describe('drawn shapes', () => {
  it('go from corner to corner, on the axis they face', () => {
    const plain = { square: false, centred: false };
    expect(seatFrom(side, [2, 0.5, 0.4], plain)).toMatchObject({ axis: 'side', x: 1.5, y: 0.25, width: 1, height: 0.5 });
    expect(seatFrom({ point: [0, 0.1, 2], normal: [0, 1, 0] }, [1, 0.1, 4], plain)).toMatchObject({ axis: 'top', x: 0.5, z: 3, width: 2, height: 1 });
  });
  it('with Shift are square, and with Alt begin in the middle', () => {
    expect(seatFrom(side, [2, -0.5, 0.6], { square: true, centred: false })).toMatchObject({ x: 1.5, y: -0.5, width: 1, height: 1 });
    expect(seatFrom(side, [1.5, 0.2, 0.6], { square: false, centred: true })).toMatchObject({ x: 1, y: 0, width: 1, height: 0.4 });
  });
  it('are filled, have a border, or both', () => {
    const ring = drawnShape('Ring', seatAt(side, 1, 1), '#123456', true);
    expect([paintOf(ring), nameOfShape(ring)]).toEqual(['Border', 'Ring']);
    const both = { ...ring, ...paintAs(ring, 'Fill and border') };
    expect(both.color).toBe('#123456');
    expect(both.border!.color).not.toBe('#123456');
    expect(paintAs(ring, 'Fill')).toEqual({ color: '#123456', border: undefined });
  });
  it('move with the arrows, and those of the aircraft do not', () => {
    const [tips] = every();
    expect(nudgedShape(drawnShape('Ellipse', seatAt(side, 1, 1), '#000000', true), 0.1, 0)).toEqual({ x: 1.1, y: 0 });
    expect(nudgedShape(tips, 1, 0)).toBeNull();
  });
});

describe('signs', () => {
  it('an arrow looks forward wherever it is, and letters keep their shape', () => {
    const arrow = (point: readonly [number, number, number], normal: readonly [number, number, number]) => signShape('Arrow', (w, h) => seatAt({ point, normal }, w, h), true).rotation;
    expect([arrow([0, 0, 1], [0, 0, 1]), arrow([0, 0, -1], [0, 0, -1]), arrow([0, 0, 1], [0, 1, 0])]).toEqual([0, 180, -90]);
    const text = signShape('Own text', (w, h) => seatAt(side, w, h), true) as SignShape;
    const twice = written(text, { height: text.height * 2 });
    expect(twice.width).toBeCloseTo(text.width * 2);
    expect(written(text, { text: 'x'.repeat(50) }).text).toHaveLength(24);
  });
  it('says sizes in inches, and in feet from a hundred on', () => {
    expect([inInches(INCH), inInches(1.2), inInches(3.048)]).toEqual(['1 in', '47 in', '10.0 ft']);
  });
});

describe('shapes in a project', () => {
  it('AC-013-4 AC-013-8 every shape opens again, changes and keeps its turn', () => {
    const shapes = every();
    const project = reopen(withStrokes([toyStrokes[0], ...shapes, toyStrokes[1]]));
    expect(paintIn(project).strokes).toEqual([toyStrokes[0], ...shapes, toyStrokes[1]]);
    expect(shapesOf(paintIn(project))).toHaveLength(shapes.length);
    const ring = shapes.find((shape) => nameOfShape(shape) === 'Ring')!;
    const edited = editShape('a', ring.id, { x: 2, color: '#00ff00', border: undefined })(project);
    const { strokes } = paintIn(edited);
    expect(strokes.map((s) => (s.tool === 'shape' ? s.id : s.tool))).toEqual(['brush', ...shapes.map(({ id }) => id), 'fill']);
    const now = strokes.find((s) => s.tool === 'shape' && s.id === ring.id)!;
    expect(now).toMatchObject({ x: 2, color: '#00ff00' });
    expect(now).not.toHaveProperty('border');
    /* The others are the same objects, so they are not painted again. */
    expect(strokes[0]).toBe(paintIn(project).strokes[0]);
    expect(paintIn(reopen(edited)).strokes).toEqual(strokes);
    expect(paintIn(dropShape('a', ring.id)(edited)).strokes).toHaveLength(strokes.length - 1);
  });
  it('AC-013-8 one of version 2 opens the same', () => {
    const now = withStrokes(toyStrokes);
    expect(reopen({ ...now, version: 2 })).toEqual(now);
  });
  it.each([
    ['another kind', { shape: 'Star' }],
    ['no width', { width: undefined }],
    ['an endless width', { width: 1e9 }],
    ['too many corners', { corners: 5000 }],
    ['a color that is not one', { color: 'red' }],
    ['a border without a color', { border: { width: 1 } }],
    ['a strength over all', { strength: 9 }],
    ['no place', { x: 'here' }],
  ])('AC-013-8 a shape with %s is refused', (_, change) => {
    const shape = drawnShape('Polygon', seatAt(side, 1, 1), '#d3222a', true);
    expect(() => reopen(withStrokes([{ ...shape, ...change } as never]))).toThrow('This project file is damaged');
  });
  it('AC-013-8 the measures of a leading edge are checked too', () => {
    const edges = fittedShape('Leading edges', outline, '#d3222a')!;
    expect(() => reopen(withStrokes([{ ...edges, wings: [[1, 2, 3]] } as never]))).toThrow('damaged');
    expect(() => reopen(withStrokes([{ ...edges, wings: [[1, 1e6]] } as never]))).toThrow('damaged');
  });
  it('two with the same id get one each, and one inside a merged layer opens too', () => {
    const [tips] = every();
    const twins = shapesOf(paintIn(reopen(withStrokes([tips, tips]))));
    expect(new Set(twins.map(({ id }) => id)).size).toBe(2);
    const merged = mergeDown('b')(addStroke('b', tips)(addPaint('b', 'a')(withStrokes([tips]))));
    expect(reopen(merged)).toEqual(merged);
  });
});

describe('AC-023-7 the list of shapes', () => {
  const [tips, , nose] = every();
  const [brush] = toyStrokes;
  const mixed = withStrokes([tips, brush, nose, brush]);
  const strokes = (project: Project) => paintIn(project).strokes;

  it('a shape changes places with the next one, and the strokes between them stay', () => {
    expect(strokes(moveShape('a', tips.id, 1)(mixed))).toEqual([nose, brush, tips, brush]);
    expect(strokes(moveShape('a', nose.id, -1)(mixed))).toEqual([nose, brush, tips, brush]);
    expect(strokes(moveShape('a', nose.id, 1)(mixed))).toEqual([tips, brush, nose, brush]);
    expect(strokes(moveShape('a', tips.id, -1)(mixed))).toEqual([tips, brush, nose, brush]);
  });
  it('a copy goes right over the original: a little to one side, or in the same place if the aircraft says it', () => {
    for (const shape of every()) {
      const copy = copyOfShape(shape);
      expect(copy.id).not.toBe(shape.id);
      if ('axis' in shape) expect(copy).not.toMatchObject({ x: shape.x });
      else expect(copy).toEqual({ ...shape, id: copy.id });
      expect(strokes(addShapeCopy('a', tips.id, copy)(mixed))).toEqual([tips, copy, brush, nose, brush]);
    }
  });
  it('a hidden one is kept in the file', () => {
    const hidden = editShape('a', tips.id, { hidden: true })(mixed);
    expect(reopen(hidden)).toEqual(hidden);
    expect(editShape('a', tips.id, { hidden: undefined })(hidden)).toEqual(mixed);
  });
});
