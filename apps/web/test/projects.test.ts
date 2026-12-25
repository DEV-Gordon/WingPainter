import type { Platform, Project } from '@wingpainter/engine';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { describe, expect, it } from 'vitest';
import { toyPlatform, toyProject, toyStrokes } from '../../../packages/engine/test/support/toy';
import { findLayer } from '../src/app/projects/edits';
import { History } from '../src/app/projects/history';
import { addItems, newItem, newText } from '../src/app/projects/mark-edits';
import { fullProject } from '../src/app/projects/new-project';
import { placeIn } from '../src/app/projects/places';
import { platformOf, projectFrom } from '../src/app/projects/project-file';
import { imagesOf, renameImages } from '../src/app/projects/project-store';
import { packProject, unpackProject } from '../src/app/projects/project-zip';

const platform: Platform = { ...toyPlatform, zones: { Nose: ['side', 3, 0, 0.6, 0.4, 0.5] } };
const nose = placeIn(platform, 'Nose', 'marks');

/** The start of a PNG. The rest does not matter here. */
const png = (width = 10, height = 20, fill = 7) => {
  const bytes = new Uint8Array(60).fill(fill);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return bytes;
};

/** One of each kind of layer, with everything it can hold. */
const full = (): Project => {
  const start = addItems([newItem({ name: 'mine', image: { source: 'file:abc-1', shape: 'Circle', border: 12, borderColor: '#aabbcc', softness: 4, flipped: true } }, [nose]), newItem({ text: { ...newText, value: 'Дон\nГордон' } }, [nose])])(fullProject(platform));
  return { ...start, name: 'Tiburón <b>#1</b>', variants: ['toy'], layers: start.layers.toSpliced(1, 0, { kind: 'paint', id: 'p1', name: 'Paint 1', opacity: 80, strokes: [...toyStrokes, { tool: 'group', strength: 0.5, strokes: toyStrokes }] }) };
};
const open = (file: Uint8Array) => projectFrom(unpackProject(file).json, platform);
const zipOf = (json: unknown, more: Zippable = {}) => zipSync({ 'project.json': strToU8(typeof json === 'string' ? json : JSON.stringify(json)), ...more });
/** The full project with one field changed. */
const broken = (path: string, value: unknown) => {
  const project = JSON.parse(JSON.stringify(full())) as Record<string, unknown>;
  const keys = path.split('.');
  const last = keys.pop()!;
  (keys.reduce((o, key) => o[key] as Record<string, unknown>, project))[last] = value;
  return project;
};

describe('AC-006-2 a project file gives back the same project', () => {
  it('with every kind of layer, and its images', () => {
    const project = full();
    const images = new Map([['abc-1', png()]]);
    const file = unpackProject(packProject(project, images));
    expect(projectFrom(file.json, platform)).toEqual(project);
    expect(file.images).toEqual(images);
    expect(imagesOf(project)).toEqual(['abc-1']);
  });
  it('an image can change its name', () => {
    expect(imagesOf(renameImages(full(), new Map([['abc-1', 'other']])))).toEqual(['other']);
    expect(renameImages(full(), new Map()).layers.map((l) => l.kind)).toEqual(full().layers.map((l) => l.kind));
  });
});

describe('AC-006-4 a file is not to be trusted', () => {
  const DAMAGED = 'This project file is damaged';
  it('what is not a project says so', () => {
    expect(() => unpackProject(png())).toThrow('This is not a WingPainter project');
    expect(() => unpackProject(new Uint8Array())).toThrow('not a WingPainter project');
    expect(() => unpackProject(zipSync({ 'word/document.xml': strToU8('<x/>') }))).toThrow('not a WingPainter project');
    expect(() => open(zipOf({ hello: 1 }))).toThrow('not a WingPainter project');
    expect(() => open(zipOf(null))).toThrow('not a WingPainter project');
  });
  it('a damaged one says so', () => {
    const file = packProject(full(), new Map());
    expect(() => unpackProject(file.slice(0, file.length / 2))).toThrow(DAMAGED);
    expect(() => unpackProject(zipOf('{"format": "wingp'))).toThrow(DAMAGED);
    expect(() => unpackProject(zipOf(full(), { 'images/a.png': strToU8('GIF89a and the rest of a picture that is not PNG') }))).toThrow(DAMAGED);
    expect(() => unpackProject(zipOf(full(), { 'images/a.png': png(60000, 60000) }))).toThrow(DAMAGED);
  });
  it.each([
    ['layers.4.size', 1e300],
    ['layers.4.size', '100'],
    ['layers.4.pattern', 'constructor'],
    ['layers.3.text', '1234567'],
    ['layers.3.places.0.x', 1e9],
    ['layers.3.places.0.size', -1],
    ['layers.1.strokes.0.radius', 1e6],
    ['layers.1.strokes.0.path', [1, 2, 3]],
    ['layers.1.strokes.0.path', [1, 2, 3, 0, 1, null]],
    ['layers.2.items.0.image.source', 'https://example.com/x.png'],
    ['layers.2.items.0.text', { ...newText }],
    ['layers.5.color', 'red'],
    ['layers.5.underside', null],
    ['layers', []],
    ['layers.5', { kind: 'script' }],
    ['name', 'x'.repeat(41)],
  ])('%s = %j is refused', (path, value) => {
    const project = broken(path, value);
    expect(() => open(zipOf(project))).toThrow(DAMAGED);
  });
  it('an infinite number is refused', () => {
    expect(() => open(zipOf(JSON.stringify(full()).replace('"height":60', '"height":1e999').replace(/"seed":\d+/, '"seed":1e999')))).toThrow(DAMAGED);
  });
  it('a file made to exhaust the browser is refused', () => {
    expect(() => unpackProject(zipOf(full(), Object.fromEntries(Array.from({ length: 200 }, (_, i) => [`x${i}`, new Uint8Array()]))))).toThrow('too big');
    expect(() => unpackProject(zipOf(full(), { zeros: new Uint8Array(100_000_001) }))).toThrow('too big');
    let deep: unknown = { tool: 'fill', color: '#000000', area: 'Tail', strength: 1 };
    for (let i = 0; i < 500; i++) deep = { tool: 'group', strength: 1, strokes: [deep] };
    expect(() => open(zipOf(broken('layers.1.strokes', [deep])))).toThrow(DAMAGED);
    const brackets = JSON.stringify(broken('layers.1.strokes', '@')).replace('"@"', '['.repeat(200_000) + ']'.repeat(200_000));
    expect(() => open(zipOf(brackets))).toThrow(DAMAGED);
  });
  it('unknown fields are ignored, and dangerous names do nothing', () => {
    const text = JSON.stringify(broken('layers.4.seeds', { Woodland: 5, Unknown: 6 })).replace('{', '{"__proto__":{"polluted":true},"extra":[1],');
    const project = open(zipOf(text));
    expect(project).not.toHaveProperty('extra');
    expect(project).not.toHaveProperty('polluted');
    expect(({} as Record<string, unknown>)['polluted']).toBeUndefined();
    expect(findLayer(project, 'camouflage')!.seeds).toEqual({ Woodland: 5 });
  });
  it('a newer version says what to do', () => {
    expect(() => platformOf({ ...full(), version: 5 })).toThrow('newer version of WingPainter');
    expect(() => platformOf({ artplane: 2, aircraft: 'toy', doc: {} })).toThrow('newer version of WingPainter');
  });
  it('the last layer is the base, and there is one of each kind', () => {
    const { layers } = full();
    expect(() => open(zipOf(broken('layers', layers.toReversed())))).toThrow(DAMAGED);
    expect(() => open(zipOf(broken('layers', [layers[0], ...layers])))).toThrow(DAMAGED);
    const paint = layers[1];
    expect(() => open(zipOf(broken('layers', [...Array(9).fill(paint), ...layers])))).toThrow(DAMAGED);
    /* Repeated ids would mix one layer with another. */
    const twins = open(zipOf(broken('layers', [paint, { ...paint, id: 'numbers' }, ...layers]))).layers.map((l) => l.id);
    expect(new Set(twins).size).toBe(twins.length);
  });
  it('AC-023-3 a layer that is not there stays away, and those that are keep their order', () => {
    const { layers } = full();
    const kinds = (each: readonly unknown[]) => open(zipOf(broken('layers', each))).layers.map((l) => l.kind);
    expect(kinds([layers.at(-1)])).toEqual(['base']);
    const some = layers.filter(({ kind }) => kind !== 'camouflage');
    expect(kinds(some)).toEqual(some.map(({ kind }) => kind));
    expect(kinds(layers)).toEqual(layers.map(({ kind }) => kind));
  });
  it('a project of the engine tests is read too', () => {
    const { layers, ...rest } = toyProject();
    const project = open(zipOf({ ...rest, layers: layers.map((l) => (l.kind === 'marks' ? { ...l, items: [] } : l)) }));
    expect(findLayer(project, 'camouflage')).toMatchObject({ id: 'camouflage', pattern: 'Woodland' });
  });
});

describe('version 1', () => {
  const place = { id: 'Nose', name: 'Nose', axis: 'side', x: 1, y: 0, z: 0.5, size: 0.4, rot: 10, both: true, mirror: false };
  const doc = {
    name: 'Old', belly: { on: true, shape: 'Wavy', height: 34, depth: 30, length: 170, soft: 3, seed: 12, cover: true }, under: '#112233', paint: '#445566',
    paints: [{ id: 'p1', name: 'Paint 1', strokes: [{ t: 'air', c: '#ff0000', r: 0.2, s: 0.1, a: 0.5, m: true, b: 'Chips', k: 7, p: [0, 0, 0, 1, 0, 1] }, { t: 'erase', r: 0.1, s: 0, a: 1, m: false, p: [] }, { t: 'fill', c: '#00ff00', area: 'Tail', a: 1 }] }],
    weather: { lines: 60, soot: 1, fading: 2, dirt: 3, seed: 4 }, pattern: 'Tiger', seeds: { Tiger: 9 }, colors: { Tiger: ['#000000', '#ffffff'] }, size: 80, area: 'Wings',
    text: '07', face: 'Field', outline: 20, ink: '#ffffff', edge: '#000000', order: ['Numbers', 'p1', 'Weathering', 'Insignia', 'Camouflage'], hidden: { Numbers: true }, opacity: { p1: 40, Camouflage: 90 }, keepCamo: true, variants: ['toy', 'gone'],
    Numbers: [place],
    Insignias: [{ id: 'first', name: 'Mine', src: 'img:abc', shape: 'Circle', soft: 5, border: 6, borderColor: '#010203', flip: true, opacity: 70, hidden: false, places: [place] }, { id: 'i2', name: 'Text', src: 'text', text: 'HI', font: 'Slab', ink: '#ffffff', edge: '#000000', outline: 0, shape: 'Original', soft: 0, border: 0, borderColor: '#f4f4f0', flip: false, opacity: 100, hidden: true, places: [] }],
  };
  const read = (change = {}) => projectFrom({ artplane: 1, aircraft: 'toy', doc: { ...doc, ...change } }, platform);

  it('every field finds its place', () => {
    const project = read();
    expect(project).toMatchObject({ version: 4, platform: 'toy', name: 'Old', variants: ['toy'] });
    expect(project.layers.map((l) => l.id)).toEqual(['numbers', 'p1', 'weathering', 'marks', 'camouflage', 'base']);
    const [numbers, paint, weathering, marks, camouflage, base] = project.layers;
    expect(numbers).toMatchObject({ hidden: true, opacity: 100, text: '07', font: 'Field', outline: 20, places: [{ id: 'Nose', rotation: 10, bothSides: true, mirrored: false }] });
    expect(paint).toMatchObject({ opacity: 40, strokes: [{ tool: 'airbrush', color: '#ff0000', radius: 0.2, softness: 0.1, strength: 0.5, bothSides: true, tip: 'Chips', tipSeed: 7, path: [0, 0, 0, 1, 0, 1] }, { tool: 'eraser' }, { tool: 'fill', area: 'Tail' }] });
    expect(weathering).toMatchObject({ lines: 60, soot: 1, fading: 2, dirt: 3, seed: 4 });
    expect(marks).toMatchObject({ items: [{ name: 'Mine', opacity: 70, image: { source: 'file:abc', shape: 'Circle', softness: 5, border: 6, borderColor: '#010203', flipped: true } }, { hidden: true, text: { value: 'HI', font: 'Slab' } }] });
    expect(camouflage).toMatchObject({ opacity: 90, pattern: 'Tiger', seeds: { Tiger: 9 }, size: 80, area: 'Wings', coversUnderside: true });
    expect(base).toMatchObject({ color: '#445566', underside: { on: true, color: '#112233', edge: 'Wavy', height: 34, depth: 30, length: 170, softness: 3, seed: 12 } });
  });
  it('the oldest ones miss some fields', () => {
    const project = read({ paints: undefined, belly: undefined, outline: undefined, face: 'Outlined', order: ['Weathering', 'Insignia', 'Numbers'], variants: undefined });
    expect(project.layers.map((l) => l.kind)).toEqual(['weathering', 'marks', 'numbers', 'camouflage', 'base']);
    expect(findLayer(project, 'numbers')).toMatchObject({ font: 'Condensed', outline: 50 });
    expect(findLayer(project, 'base')!.underside).toMatchObject({ on: true, color: '#112233', seed: 9 });
  });
  it('is not trusted either', () => {
    expect(() => read({ size: 1e12 })).toThrow('damaged');
    expect(() => read({ paints: 'x', order: 7, Numbers: [null] })).toThrow('damaged');
  });
});

describe('AC-006-6 the history', () => {
  it('sixty changes undone and redone end in the same project', () => {
    const history = new History<number>();
    let now = 0;
    for (let i = 1; i <= 70; i++) {
      history.record(now);
      now = i;
    }
    let steps = 0;
    for (let before = history.undo(now); before !== null; before = history.undo(now)) {
      now = before;
      steps++;
    }
    expect([steps, now, history.canUndo]).toEqual([60, 10, false]);
    for (let after = history.redo(now); after !== null; after = history.redo(now)) now = after;
    expect([now, history.canRedo]).toEqual([70, false]);
  });
  it('one gesture is one step', () => {
    const history = new History<string>();
    const [drag, another] = [{}, {}];
    history.record('a', drag, true, 0);
    history.record('b', drag, true, 5000);
    history.record('c', drag, false, 5500);
    history.record('d', drag, false, 9000);
    history.record('e', another, false, 9100);
    history.record('f', null, false, 9200);
    history.record('g', null, false, 9201);
    const undone: (string | null)[] = [];
    for (let i = 0; i < 6; i++) undone.push(history.undo('now'));
    expect(undone).toEqual(['g', 'f', 'e', 'd', 'a', null]);
  });
  it('a new change forgets what was undone', () => {
    const history = new History<number>();
    history.record(1);
    history.undo(2);
    expect(history.canRedo).toBe(true);
    history.record(1);
    expect(history.canRedo).toBe(false);
  });
});
