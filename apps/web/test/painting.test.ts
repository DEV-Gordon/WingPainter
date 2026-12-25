import type { Pick } from '../src/app/viewer/shape';
import { BufferAttribute, BufferGeometry, Mesh, MeshBasicMaterial, Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { toyPlatform, toyStrokes } from '../../../packages/engine/test/support/toy';
import type { Edit } from '../src/app/projects/edits';
import { flipHidden, moveLayer } from '../src/app/projects/edits';
import { newProject } from '../src/app/projects/new-project';
import { addPaint, addStroke, clearPaint, copyPaint, dropPaint, mergeDown, mergeTarget, MOST_STROKES, paintsOf, renamePaint } from '../src/app/projects/paint-edits';
import { projectFrom } from '../src/app/projects/project-file';
import { StrokePath } from '../src/app/projects/stroke-path';
import { flatten, pickFlat } from '../src/app/viewer/flat-skin';

const platform = { ...toyPlatform, zones: { Nose: ['side', 1, 0, 0.5, 0.4, 0.5] as const } };
const start = newProject(platform as never);
const after = (...edits: Edit[]) => edits.reduce((project, edit) => edit(project), start);
const ids = (project = start) => project.layers.map((l) => l.id);

describe('paint layers', () => {
  it('a new one goes above the camouflage, above the one in use, or above the others', () => {
    const two = after(addPaint('a', 'camouflage'), addPaint('b', 'camouflage'));
    expect(ids(two)).toEqual(['weathering', 'marks', 'numbers', 'b', 'a', 'camouflage', 'base']);
    expect(ids(addPaint('c', 'a')(two))).toEqual(['weathering', 'marks', 'numbers', 'b', 'c', 'a', 'camouflage', 'base']);
    expect(paintsOf(two).map((l) => l.name)).toEqual(['Paint 2', 'Paint 1']);
  });
  it('no more than eight', () => {
    const eight = after(...Array.from({ length: 10 }, (_, i) => addPaint(`p${i}`, '')));
    expect(paintsOf(eight)).toHaveLength(8);
    expect(copyPaint('p0', 'x')(eight)).toBe(eight);
  });
  it('copy, name, clear and delete', () => {
    const made = after(addPaint('a', ''), addStroke('a', toyStrokes[0]), renamePaint('a', 'x'.repeat(60)), copyPaint('a', 'b'), clearPaint('a'));
    expect(paintsOf(made)).toMatchObject([{ id: 'b', strokes: [toyStrokes[0]] }, { id: 'a', strokes: [], name: 'x'.repeat(40) }]);
    expect(ids(dropPaint('b')(made))).toEqual(['weathering', 'marks', 'numbers', 'a', 'camouflage', 'base']);
    expect(dropPaint('camouflage')(made)).toEqual(made);
  });
  it('AC-008-5 only merge with a visible paint layer right below', () => {
    const two = after(addPaint('a', ''), addPaint('b', ''), addStroke('b', toyStrokes[0]));
    expect(mergeTarget(two, 'b')?.id).toBe('a');
    expect(mergeTarget(two, 'a')).toBeNull();
    expect(mergeTarget(flipHidden('a')(two), 'b')).toBeNull();
    expect(mergeTarget(moveLayer('b', 0)(two), 'b')).toBeNull();
    expect(paintsOf(mergeDown('b')(two))).toMatchObject([{ id: 'a', name: 'Paint 1' }]);
  });
  it('AC-008-6 whatever can be painted and merged opens again', () => {
    let project = after(addPaint('a', ''), addStroke('a', toyStrokes[0]));
    for (let i = 0; i < 40; i++) {
      const next = mergeDown(`m${i}`)(addStroke(`m${i}`, toyStrokes[1])(addPaint(`m${i}`, '')(project)));
      /* The opacity of the layer below is what puts one inside another. */
      project = { ...next, layers: next.layers.map((l) => (l.id === 'a' ? { ...l, opacity: 50 } : l)) };
      if (paintsOf(project).length > 1) break;
    }
    expect(paintsOf(project)).toHaveLength(2);
    expect(projectFrom(JSON.parse(JSON.stringify(project)), platform as never).layers).toEqual(project.layers);
    const full = after(addPaint('a', ''), (p) => ({ ...p, layers: p.layers.map((l) => (l.id === 'a' && l.kind === 'paint' ? { ...l, strokes: Array(MOST_STROKES).fill(toyStrokes[0]) } : l)) }));
    expect(addStroke('a', toyStrokes[0])(full)).toBe(full);
  });
  it('the pressure of a pen opens again', () => {
    const pressed = after(addPaint('a', ''), addStroke('a', { ...toyStrokes[0], pressure: [0.25, 1] } as never));
    expect(projectFrom(JSON.parse(JSON.stringify(pressed)), platform as never).layers).toEqual(pressed.layers);
  });
  it('a stroke at the end of a long aircraft opens again', () => {
    const far = after(addPaint('a', ''), addStroke('a', { ...toyStrokes[0], path: [24, 1, 28, 1, 0, 1] } as never));
    expect(projectFrom(JSON.parse(JSON.stringify(far)), platform as never).layers).toEqual(far.layers);
  });
});

describe('the path of a stroke', () => {
  const touch = (x: number, y = 0, z = 0) => ({ point: [x, y, z], normal: [0, 1, 0], texture: 0, texel: [0, 0], metresPerPixel: 0.01 }) as const satisfies Pick & { metresPerPixel: number };
  const starts = ({ numbers }: StrokePath) => numbers.filter((_, i) => i % 6 === 5);

  it('joins what is close and leaves out what adds nothing', () => {
    const path = new StrokePath(0.1);
    for (let i = 0; i <= 30; i++) path.add(touch(i * 0.005), 1);
    expect(starts(path)[0]).toBe(1);
    expect(starts(path).slice(1).every((v) => v === 0)).toBe(true);
    expect(starts(path).length).toBeLessThan(15);
  });
  it('keeps how hard the pen pressed, also when it stays in its place', () => {
    const path = new StrokePath(0.1);
    path.add(touch(0), 0, 0.1);
    path.add(touch(0.001), 1, 0.6);
    path.add(touch(0.002), 1, 0.3);
    path.add(touch(0.05), 5, 0.9);
    expect(path.pressure).toEqual([0.6, 0.9]);
    const mouse = new StrokePath(0.1);
    mouse.add(touch(0), 0);
    expect(mouse.pressure).toBeUndefined();
  });
  it('is cut where it jumps to a part behind, and where it leaves the aircraft', () => {
    const path = new StrokePath(0.05);
    path.add(touch(0), 0);
    path.add(touch(0.03), 3);
    path.add(touch(0.06, -1.5), 3);
    path.add(touch(0.09, -1.5), 3);
    path.add(null, 3);
    path.add(touch(0.15, -1.5), 3);
    expect(starts(path)).toEqual([1, 0, 1, 0, 1]);
  });
});

describe('a point of the flat sheet', () => {
  it('is its place on the aircraft', () => {
    const geometry = new BufferGeometry()
      .setAttribute('position', new BufferAttribute(new Float32Array([0, 1, 0, 4, 1, 0, 0, 1, 4]), 3))
      .setAttribute('normal', new BufferAttribute(new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), 3))
      .setAttribute('uv', new BufferAttribute(new Float32Array([1.1, 0.2, 1.5, 0.2, 1.1, 0.6]), 2));
    const flat = flatten(new Mesh(geometry), new MeshBasicMaterial({ side: 2 }));
    const at = (u: number, v: number) => pickFlat(flat, 1, new Raycaster(new Vector3(u - 0.5, 0.5 - v, 10), new Vector3(0, 0, -1)));
    const hit = at(0.2, 0.3)!;
    [1, 1, 1].forEach((v, i) => expect(hit.point[i]).toBeCloseTo(v));
    expect(hit.normal[1]).toBeCloseTo(1);
    expect(hit.texel).toEqual([409, 614]);
    expect(hit.metresPerUnit).toBeCloseTo(10);
    expect(at(0.8, 0.8)).toBeNull();
  });
});
