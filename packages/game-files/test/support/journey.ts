import { decodeMap, landerOf, markAt, outlineOf, shapeAt, type Lettering, type Outline, type PaintLayer, type Place, type Platform, type PositionMap, type Project, type ShapeStroke, type Side } from '@wingpainter/engine';
import { toyStrokes } from '../../../engine/test/support/toy';
import { toAnother, type Adapted, type Land } from '../../../../apps/web/src/app/projects/another-aircraft';
import { fullProject } from '../../../../apps/web/src/app/projects/new-project';
import { placeAt, placeIn, zonesOf, type MarkKind } from '../../../../apps/web/src/app/projects/places';
import { drawnShape, fittedShape, offered, seatAt, signShape, type Spot } from '../../../../apps/web/src/app/projects/shape-edits';
import type { Aircraft } from '../../src/index';

/* Skins that go from one aircraft to another. */

export interface Stop {
  readonly platform: Platform;
  readonly maps: readonly PositionMap[];
  readonly outline: Outline;
  readonly land: Land;
}

const START: Readonly<Record<Side, Platform['start']>> = {
  East: { scheme: 'Tactical', text: '07', face: 'Condensed', outline: 50, ink: '#f4f4f0', edge: '#1e2224' },
  West: { scheme: 'Ghost grey', text: '105', face: 'Slim', outline: 0, ink: '#5b6469', edge: '#1e2224' },
};

export const stopOf = (id: string, { measures, maps }: Aircraft, side: Side = 'East'): Stop => {
  const variants = [{ id, name: id, file: id, country: 'Nowhere', rank: 6, status: 'checked' as const, normal: null, textures: [{ map: 'sheet', from: `${id}_c*` }] }];
  const read = maps.map(({ texture: { rgba, width, height } }) => decodeMap(rgba, width, height, { metresPerTexel: measures.step.texture, range: measures.range }));
  return { land: landerOf(read), platform: { ...measures, id, entry: id, name: id, side, start: START[side], variants }, maps: read, outline: outlineOf(read)! };
};

export const travel = (project: Project, from: Stop, to: Stop): Adapted =>
  toAnother(project, { from: from.platform, to: to.platform, was: from.outline, is: to.outline }, to.land);

/** Points all over the skin where a click could land. */
const spots = ({ maps: [map] }: Stop, count: number): Spot[] => {
  const found: Spot[] = [];
  for (let i = 0; found.length < count; i++) {
    const k = (i * 7919 * 13) % map.count;
    const [ny, nz] = [map.normalY[k], map.normalZ[k]];
    if (map.fixed[k] || (Math.abs(ny) < 0.7 && Math.abs(nz) < 0.7)) continue;
    found.push({ point: [map.position[k * 3], map.position[k * 3 + 1], map.position[k * 3 + 2]], normal: [0, ny, nz] });
  }
  return found;
};

const letters: Lettering = { font: 'Condensed', ink: '#f4f4f0', edge: '#1e2224', outline: 0 };

/** One with a mark in every zone, moved a little, others all over, every shape, a fill and strokes. */
export const fullSkin = (at: Stop): Project => {
  const { platform, outline } = at;
  const start = fullProject(platform);
  const placed = (kind: MarkKind, by: number): Place[] => {
    const zones = zonesOf(platform).map((zone) => placeIn(platform, zone, kind)).map((p) => ({ ...p, x: p.x + by * p.size, size: p.size * 0.9 }));
    return spots(at, 8).reduce((all, { point, normal }) => [...all, placeAt(point, normal, kind, all)], zones);
  };
  const seat = spots(at, 3);
  const shapes: ShapeStroke[] = [
    ...offered(outline).map((name) => fittedShape(name, outline, '#d3222a')!),
    drawnShape('Rectangle', seatAt(seat[0], 0.8, 0.4), '#d3222a', true),
    drawnShape('Ring', seatAt(seat[1], 0.6, 0.6), '#f5c400', false),
    signShape('DANGER', (w, h) => seatAt(seat[2], w, h), true),
  ];
  const paint: PaintLayer = { kind: 'paint', id: 'mixed', name: 'Mixed', opacity: 80, strokes: [...toyStrokes.filter(({ tool }) => tool !== 'group'), { tool: 'fill', color: '#404040', area: 'Tail', strength: 1 }, ...shapes] };
  return {
    ...start,
    name: 'Squadron',
    variants: [platform.id],
    layers: [
      paint,
      ...start.layers.map((layer) => {
        if (layer.kind === 'numbers') return { ...layer, places: placed('numbers', 0.1) };
        return layer.kind === 'marks' ? { ...layer, items: [{ id: 'text', opacity: 70, text: { ...letters, value: 'ACE' }, places: placed('marks', -0.1) }] } : layer;
      }),
    ],
  };
};

const DOT = { width: 1, height: 1, sizeInPixels: 1 };

/** What is placed anywhere in a project and has no skin under its middle. */
export const floating = ({ platform, maps }: Stop, { layers }: Project): string[] => {
  /* Between two texels there is skin too, and an invented aircraft has them stretched. */
  const near = Math.max(0.1, 4 * platform.step.texture);
  const under = (covers: (point: readonly [number, number, number], normal: readonly [number, number, number]) => boolean, axis: Place['axis'], x: number, y: number, z: number) =>
    maps.some((map) => {
      for (let k = 0; k < map.count; k++) {
        const [px, py, pz] = [map.position[k * 3], map.position[k * 3 + 1], map.position[k * 3 + 2]];
        if (map.fixed[k] || Math.abs(px - x) > near) continue;
        /* Where both sides share the sheet, the map only has one. */
        for (const side of [1, -1]) if (Math.abs(axis === 'side' ? py - y : side * pz - z) < near && covers([px, py, side * pz], [0, map.normalY[k], side * map.normalZ[k]])) return true;
      }
      return false;
    });
  const marks = layers.flatMap((layer) => (layer.kind === 'numbers' ? layer.places : layer.kind === 'marks' ? layer.items.flatMap(({ places }) => places) : []));
  const shapes = layers.flatMap((layer) => (layer.kind === 'paint' ? layer.strokes.flatMap((s) => (s.tool === 'shape' && 'axis' in s ? [s] : [])) : []));
  return [
    ...marks.filter((q) => !under((p, n) => markAt(q, DOT, p, n) === 'home', q.axis, q.x, q.y, q.z)).map((q) => `${q.name} at ${[q.x, q.y, q.z].map((v) => v.toFixed(2)).join(', ')}`),
    ...shapes.filter((q) => !under((p, n) => shapeAt(q, p, n) === 'home', q.axis, q.x, q.y, q.z)).map((q) => q.shape),
  ];
};
