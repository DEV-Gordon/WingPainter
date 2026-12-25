import { runInNewContext } from 'node:vm';
import type { Artwork, Platform, Project, Stroke } from '../../src';
import { readText } from './files';

/* The engine of the prototype, run as it is: the reference for everything the golden files do not cover. */

/* eslint-disable @typescript-eslint/no-explicit-any -- it is plain JavaScript without types */
const names = 'decodeMap, makeWeather, weatherLayer, linesFromTga, findJoints, baseLayer, camoLayer, paintPlan, rasterPaint, makeArt, paintMap';
const engine: any = runInNewContext(`${readText('reference/prototype/engine.js')}\n;({ ${names}, usePlatform: (p) => { AIR = p; } })`);

export const prototypeLines = (tga: ArrayBuffer) => engine.linesFromTga(tga) as Record<'lines' | 'grime' | 'full' | 'fullGrime', Uint8Array>;

const oldStroke = (q: Stroke): any => {
  if (q.tool === 'group') return { t: 'group', a: q.strength, strokes: q.strokes.map(oldStroke) };
  if (q.tool === 'fill') return { t: 'fill', c: q.color, area: q.area, a: q.strength };
  if (q.tool === 'shape') throw new Error('The prototype has no shapes.');
  return { t: { brush: 'brush', airbrush: 'air', eraser: 'erase' }[q.tool], c: q.color, r: q.radius, s: q.softness, a: q.strength, m: q.bothSides, b: q.tip, k: q.tipSeed, p: q.path };
};

const oldArt = ({ width, height, rgba, sizeInPixels }: Artwork) =>
  engine.makeArt({ width, height, getContext: () => ({ getImageData: () => ({ data: rgba }) }) }, sizeInPixels);

/** Paints a project of version 2 with the prototype. `tga` is the relief file. */
export const paintWithPrototype = (platform: Platform, rgba: Uint8ClampedArray, side: number, step: number, project: Project, art: ReadonlyMap<string, Artwork>, tga?: ArrayBuffer) => {
  engine.usePlatform(platform);
  const map = engine.decodeMap(rgba, side, side, 3, step);
  const lines = tga ? engine.linesFromTga(tga) : null;
  const base = project.layers.find((l) => l.kind === 'base')!;
  const camouflage = project.layers.find((l) => l.kind === 'camouflage')!;
  const weathering = project.layers.find((l) => l.kind === 'weathering')!;
  const u = base.underside;
  const belly = { on: u.on, shape: u.edge, height: u.height, depth: u.depth, length: u.length, soft: u.softness, seed: u.seed, cover: camouflage.coversUnderside };
  const place = (id: string, places: readonly any[], opacity: number) =>
    places.map((p) => ({ axis: p.axis, x: p.x, y: p.y, z: p.z, size: p.size, rot: p.rotation, both: p.bothSides, mirror: p.mirrored, art: oldArt(art.get(id)!), opacity }));
  const ops = [...project.layers].reverse().flatMap((l): any[] => {
    const opacity = (l.opacity ?? 100) / 100;
    switch (l.kind) {
      /* The prototype has no skins below. */
      case 'skin':
      case 'base':
        return [];
      case 'weathering':
        return ['weather'];
      case 'camouflage':
        return [{ camo: engine.camoLayer(map, { belly, pattern: l.pattern, seed: l.seeds[l.pattern], size: l.size / 100, area: l.area }), opacity }];
      case 'paint':
        return [{ paint: engine.rasterPaint(map, engine.paintPlan(l.strokes.map(oldStroke)), new Uint8ClampedArray(map.n * 4)), opacity }];
      case 'numbers':
        return [place(l.id, l.places, opacity)];
      case 'marks':
        return [[...l.items].reverse().flatMap((i) => place(i.id, i.places, ((i.opacity ?? 100) / 100) * opacity))];
    }
  });
  const world = engine.makeWeather(weathering.seed, lines ? engine.findJoints(map, lines) : null);
  const amounts = { lines: weathering.lines / 100, soot: weathering.soot / 100, fading: weathering.fading / 100, dirt: weathering.dirt / 100 };
  const out = new Uint8ClampedArray(side * side * 4);
  const recipe = { belly: engine.baseLayer(map, belly), camo: camouflage.colors[camouflage.pattern], under: u.color, base: base.color, ops, weather: engine.weatherLayer(map, world), lines, amounts };
  engine.paintMap(map, recipe, out);
  return out;
};
