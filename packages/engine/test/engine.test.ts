import { ESLint } from 'eslint';
import { describe, expect, it } from 'vitest';
import { CancelledError, decodeMap, exportSheet, findJoints, mergePaint, paint, PanelLinesError, prepare, readPanelLines, type Areas, type Assets, type Layer, type PaintLayer, type PanelLinesProblem, type PositionMap, type Project } from '../src';
import { pathOf } from './support/files';
import { paintWithPrototype, prototypeLines } from './support/prototype';
import { SIDE, STEP, toyArt, toyMap, toyPlatform, toyProject, toyStrokes, toyTga, RANGE } from './support/toy';

const art = new Map([['image', toyArt()], ['n', toyArt(120, 70)]]);
const openMap = () => decodeMap(toyMap(), SIDE, SIDE * 3, { metresPerTexel: STEP, range: RANGE });
const picture = (map: PositionMap, project: Project, assets: Assets = { art }) => {
  const out = new Uint8ClampedArray(map.width * map.height * 4);
  paint(map, prepare(project, toyPlatform, assets), out);
  return out;
};
const worstOf = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.reduce((worst, v, i) => Math.max(worst, Math.abs(v - b[i])), 0);
const change = <K extends Layer['kind']>(project: Project, kind: K, what: Partial<Extract<Layer, { kind: K }>>): Project => ({
  ...project,
  layers: project.layers.map((layer) => (layer.kind === kind ? ({ ...layer, ...what } as Layer) : layer)),
});

describe('same picture as the prototype, on an invented aircraft', () => {
  const same = (project: Project, tga?: ArrayBuffer) => {
    const map = openMap();
    const panelLines = tga ? readPanelLines(tga) : null;
    const assets = { art, panelLines, joints: panelLines && findJoints(map, panelLines) };
    const wanted = paintWithPrototype(toyPlatform, toyMap(), SIDE, STEP, project, art, tga);
    /* The prototype rounds paint layers to whole levels before laying them; the engine does not. */
    expect(worstOf(picture(map, project, assets), wanted)).toBeLessThanOrEqual(1);
    const bare = change(project, 'paint', { strokes: [] });
    expect(worstOf(picture(map, bare, assets), paintWithPrototype(toyPlatform, toyMap(), SIDE, STEP, bare, art, tga))).toBe(0);
  };
  it('all the layers at once', () => same(toyProject()));
  it('with panel lines, and streaks that start on them', () => same(toyProject(), toyTga(1024)));
  it('AC-023-18 camouflage on two parts: each point as with that part alone', () => {
    const only = (area: Areas) => picture(openMap(), change(toyProject(), 'camouflage', { area }));
    const [wings, tail, both] = [only('Wings'), only('Tail'), only(['Wings', 'Tail'])];
    const bare = only([]);
    let [w, t] = [0, 0];
    for (let i = 0; i < both.length; i++) {
      if (wings[i] !== bare[i]) w++;
      if (tail[i] !== bare[i]) t++;
      if (both[i] !== (wings[i] !== bare[i] ? wings[i] : tail[i])) throw new Error(`Byte ${i} differs.`);
    }
    expect(Math.min(w, t)).toBeGreaterThan(100);
  });
  it('camouflage over the underside, on the wings only', () => same(change(change(toyProject(), 'camouflage', { coversUnderside: true, area: 'Wings' }), 'weathering', { hidden: false, soot: 0 })));
  it('marks that are large, small and on one side', () => {
    const place = { id: 'x', name: 'x', axis: 'side', x: -3.5, y: 1.4, z: -0.05, size: 2.5, rotation: 90, bothSides: true, mirrored: true } as const;
    same(change(toyProject(), 'numbers', { places: [place, { ...place, x: 0, y: 0.1, z: 0.6, size: 0.2, bothSides: false }] }));
  });
  it('panel lines read from files of 1024 and 2048, in both row orders', () => {
    for (const file of [toyTga(1024), toyTga(2048), toyTga(1024, { topDown: true })]) {
      const got = readPanelLines(file);
      const wanted = prototypeLines(file);
      for (const [a, b] of [[got.lines, wanted.lines], [got.grime, wanted.grime], [got.fullLines, wanted.full], [got.fullGrime, wanted.fullGrime]]) expect(Buffer.compare(a, b)).toBe(0);
    }
  });
});

describe('the .tga', () => {
  /** Repeats the toy to the size of a real sheet. */
  const bigMap = () => {
    const small = toyMap();
    const side = 2048;
    const rgba = new Uint8ClampedArray(side * side * 12);
    for (let tile = 0; tile < 3; tile++)
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x += SIDE) rgba.set(small.subarray((tile * SIDE + (y % SIDE)) * SIDE * 4, (tile * SIDE + (y % SIDE) + 1) * SIDE * 4), ((tile * side + y) * side + x) * 4);
    return decodeMap(rgba, side, side * 3, { metresPerTexel: STEP, range: RANGE });
  };

  it('AC-001-3 is the file the game reads', () => {
    const map = bigMap();
    const recipe = prepare(toyProject(), toyPlatform, { art });
    const tga = exportSheet(map, recipe);
    expect(tga.length).toBe(16_777_234);
    expect([...tga.subarray(0, 18)]).toEqual([0, 0, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 8, 0, 8, 32, 8]);
    const flat = new Uint8ClampedArray(2048 * 2048 * 4);
    paint(map, recipe, flat);
    const wanted = new Uint8Array(tga.length - 18);
    for (let y = 0; y < 2048; y++)
      for (let x = 0; x < 2048; x++) {
        const e = (y * 2048 + x) * 4;
        wanted.set([flat[e + 2], flat[e + 1], flat[e], 255], ((2047 - y) * 2048 + x) * 4);
      }
    expect(Buffer.compare(tga.subarray(18), wanted)).toBe(0);
  });

  it('AC-001-4 is the same twice', () => {
    const once = () => exportSheet(openMap(), prepare(structuredClone(toyProject()), structuredClone(toyPlatform), { art }));
    expect(Buffer.compare(once(), once())).toBe(0);
  });

  it('tells how far it is and stops when asked', () => {
    const seen: number[] = [];
    const signal = { get aborted() { return seen.length === 2; } };
    expect(() => exportSheet(openMap(), prepare(toyProject(), toyPlatform), (done) => seen.push(done), signal)).toThrow(CancelledError);
    expect(seen).toEqual([1 / 16, 2 / 16]);
  });
});

describe('repainting', () => {
  it('AC-001-5 only some points gives the same as all of them', () => {
    const map = openMap();
    const before = toyProject();
    const after = change(before, 'paint', { strokes: [...toyStrokes, { tool: 'brush', color: '#00ffcc', radius: 0.3, softness: 0.2, strength: 0.9, bothSides: false, path: [1, 0.15, -3, 1, 0, 1, 1.5, 0.15, -2, 1, 0, 0] }] });
    const out = picture(map, before);
    const wanted = picture(openMap(), after);
    const changed: number[] = [];
    for (let k = 0; k < map.count; k++) if ([0, 1, 2].some((c) => out[map.texel[k] * 4 + c] !== wanted[map.texel[k] * 4 + c])) changed.push(k);
    expect(changed.length).toBeGreaterThan(100);
    expect(changed.length).toBeLessThan(map.count / 10);
    paint(map, prepare(after, toyPlatform, { art }), out, Int32Array.from(changed));
    expect(worstOf(out, wanted)).toBe(0);
  });

  it('what is kept from the last picture never shows in the next one', () => {
    const map = openMap();
    const start = toyProject();
    const steps = [
      start,
      change(start, 'paint', { strokes: toyStrokes.slice(0, 2) }),
      change(start, 'paint', { strokes: toyStrokes }),
      change(start, 'camouflage', { pattern: 'Digital' }),
      change(start, 'camouflage', { size: 150 }),
      change(start, 'weathering', { seed: 5 }),
      change(start, 'paint', { hidden: true }),
      start,
    ];
    for (const project of steps) expect(worstOf(picture(map, project), picture(openMap(), project))).toBe(0);
  });

  it('AC-001-6 merging two paint layers changes nothing by more than one level', () => {
    const above: PaintLayer = { kind: 'paint', id: 'p2', name: 'Paint 2', opacity: 60, strokes: [{ tool: 'fill', color: '#ffffff', area: 'Whole aircraft', strength: 0.35 }, ...[...toyStrokes].reverse()] };
    for (const opacity of [100, 55, 13]) {
      const project = change(toyProject(), 'paint', { opacity });
      const below = project.layers.find((l) => l.kind === 'paint')!;
      const two = project.layers.flatMap((l) => (l === below ? [above, l] : [l]));
      const one = project.layers.map((l) => (l === below ? mergePaint(below, above) : l));
      expect(worstOf(picture(openMap(), { ...project, layers: two }), picture(openMap(), { ...project, layers: one }))).toBeLessThanOrEqual(1);
    }
  });
});

describe('AC-001-7 a wrong relief file says what is wrong', () => {
  const cases: [PanelLinesProblem, ArrayBuffer][] = [
    ['not 32-bit', toyTga(1024, { bits: 24 })],
    ['not square', toyTga(1024, { height: 512 })],
    ['colour sheet', toyTga(1024, { flat: true })],
    ['wrong size', toyTga(512)],
    ['cut short', toyTga(1024).slice(0, 5000)],
    ['not a tga', toyTga(1024, { type: 10 })],
    ['not a tga', new ArrayBuffer(4)],
  ];
  it.each(cases)('%s', (problem, file) => {
    expect(() => readPanelLines(file)).toThrow(expect.objectContaining({ problem }) as PanelLinesError);
  });
});

describe('AC-001-8 the engine knows nothing about the web', () => {
  const eslint = new ESLint({ cwd: pathOf('') });
  const problems = async (code: string) => (await eslint.lintText(code, { filePath: pathOf('packages/engine/src/sample.ts') }))[0].messages.map((m) => m.ruleId);
  it.each(["import { signal } from '@angular/core';\nexport default signal;", "import * as three from 'three';\nexport default three;"])('no package: %s', async (code) => {
    expect(await problems(code)).toContain('no-restricted-imports');
  });
  it.each(['document.title', 'window', "fetch('/')", 'self', 'new ImageData(1, 1)'])('no web API: %s', async (code) => {
    expect(await problems(`export default ${code};`)).toContain('no-restricted-globals');
  });
  it('the engine itself is clean', async () => {
    const results = await eslint.lintFiles(['packages/engine/src']);
    expect(results.length).toBeGreaterThan(15);
    expect(results.flatMap((r) => r.messages)).toEqual([]);
  });
});
