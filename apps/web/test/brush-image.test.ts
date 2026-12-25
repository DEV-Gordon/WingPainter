import { BRUSH_SIDE, ownBrush, type PathStroke, type Platform, type Project, type Stroke } from '@wingpainter/engine';
import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { toyPlatform as bare, toyStrokes } from '../../../packages/engine/test/support/toy';
import { dropLayer } from '../src/app/projects/edits';
import { coverFrom } from '../src/app/projects/brush-image';
import { fullProject } from '../src/app/projects/new-project';
import { addStroke, brushesIn, MOST_BRUSHES } from '../src/app/projects/paint-edits';
import { projectFrom } from '../src/app/projects/project-file';
import { packProject, unpackProject } from '../src/app/projects/project-zip';

/** An L in an image of 200 × 120, far from its border. */
const isL = (x: number, y: number) => x >= 60 && x < 100 && y >= 20 && y < 90 && (x < 74 || y >= 76);
const image = (ink: readonly number[], paper: readonly number[]) => Uint8ClampedArray.from({ length: 200 * 120 * 4 }, (_, i) => (isL((i >> 2) % 200, Math.floor((i >> 2) / 200)) ? ink : paper)[i % 4]);
const BLACK = [0, 0, 0, 255];
const WHITE = [255, 255, 255, 255];

describe('AC-021-2 a tip from an image', () => {
  it('is the same with transparency, dark on light and light on dark', () => {
    const all = [image([200, 30, 30, 255], [0, 0, 0, 0]), image(BLACK, WHITE), image(WHITE, BLACK), image([40, 60, 40, 255], [180, 190, 170, 255])].map((rgba) => coverFrom(rgba, 200, 120)!);
    for (const cover of all) expect(cover).toEqual(all[0]);
    /* Without its border, in the middle, and as tall as it can be. */
    const at = (x: number, y: number) => all[0][y * BRUSH_SIDE + x];
    expect(at(34, 64)).toBe(255);
    expect(at(80, 40)).toBe(0);
    expect(at(80, 118)).toBe(255);
    expect(at(64, 0)).toBe(0);
    expect(at(10, 64)).toBe(0);
  });

  it('of a single tone is none', () => {
    expect(coverFrom(image(WHITE, WHITE), 200, 120)).toBeNull();
    expect(coverFrom(image([250, 250, 250, 255], WHITE), 200, 120)).toBeNull();
    expect(coverFrom(image([0, 0, 0, 0], [0, 0, 0, 0]), 200, 120)).toBeNull();
  });
});

describe('AC-021-6 own tips in a project', () => {
  const tip = ownBrush('L', coverFrom(image(BLACK, WHITE), 200, 120)!);
  const other = ownBrush('Full', new Uint8Array(BRUSH_SIDE ** 2).fill(255));
  const toyPlatform: Platform = { ...bare, zones: { Nose: ['side', 3, 0, 0.6, 0.5, 0.5] } };
  const fresh = fullProject(toyPlatform);
  const start: Project = { ...fresh, layers: [{ kind: 'paint', id: 'mine', name: 'Paint 1', strokes: [] }, ...fresh.layers] };
  const strokeWith = (brush: string): Stroke => ({ ...(toyStrokes[0] as PathStroke), own: { brush, spacing: 0.4, turn: 'Random' } });
  const painted = addStroke('mine', strokeWith(tip.id), tip)(start);
  const reopen = (project: unknown) => projectFrom(unpackProject(zipSync({ 'project.json': strToU8(JSON.stringify(project)) })).json, toyPlatform);

  it('go in once, and out of the file with the last stroke that used them', () => {
    expect(brushesIn(painted)).toEqual([tip]);
    expect(addStroke('mine', strokeWith(tip.id), tip)(painted).brushes).toHaveLength(1);
    const inFile = (project: Project) => (unpackProject(packProject(project, new Map())).json as Project).brushes;
    expect(inFile(painted)).toEqual([tip]);
    expect(inFile(dropLayer('mine')(painted))).toBeUndefined();
    expect(brushesIn(addStroke('mine', strokeWith(other.id), other)(painted))).toEqual([tip, other]);
    expect(brushesIn({ ...painted, layers: painted.layers.map((l) => (l.kind === 'paint' ? { ...l, strokes: [{ tool: 'group', strength: 1, strokes: l.strokes }] } : l)) })).toEqual([tip]);
  });

  it('come back as they were, and a damaged one does not open', () => {
    const again = reopen(painted);
    expect(again.brushes).toEqual([tip]);
    expect(again.layers.find(({ id }) => id === 'mine')).toEqual(painted.layers[0]);
    const wrong = (brush: object) => () => reopen({ ...painted, brushes: [{ ...tip, ...brush }] });
    expect(wrong({ cover: tip.cover.slice(4) })).toThrow('damaged');
    expect(wrong({ cover: `****${tip.cover.slice(4)}` })).toThrow('damaged');
    expect(wrong({ id: other.id })).toThrow('damaged');
    expect(() => reopen({ ...painted, brushes: Array.from({ length: MOST_BRUSHES + 1 }, () => tip) })).toThrow('damaged');
    expect(() => reopen({ ...painted, layers: painted.layers.map((l) => (l.kind === 'paint' ? { ...l, strokes: [{ ...strokeWith(tip.id), own: { brush: tip.id, spacing: 0.0001, turn: 'Along' } }] } : l)) })).toThrow('damaged');
  });

  it('AC-021-5 versions 2 and 3 open the same', () => {
    for (const version of [2, 3]) expect(reopen({ ...start, version })).toEqual(reopen(start));
  });
});
