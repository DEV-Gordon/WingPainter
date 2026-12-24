import type { PatternName, Platform } from '@wingpainter/engine';
import { FONT_NAMES } from '../engine/fonts';
import { newProject } from './new-project';
import { SCHEMES } from './schemes';

/* The projects of the prototype. Everything here is still unchecked: the result goes through the schema of version 2. */

type Fields = Readonly<Record<string, unknown>>;
const fields = (value: unknown): Fields => (typeof value === 'object' && value !== null ? (value as Fields) : {});
const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
/** Leaves out what an older prototype did not write. */
const given = (value: Fields): Fields => Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined));

const TOOLS: Readonly<Record<string, string>> = { brush: 'brush', air: 'airbrush', erase: 'eraser' };

const strokeOf = (value: unknown): Fields => {
  const { t, c, r, s, a, m, b, k, p, area, strokes } = fields(value);
  if (t === 'group') return { tool: 'group', strength: a, strokes: list(strokes).map(strokeOf) };
  if (t === 'fill') return { tool: 'fill', color: c, area, strength: a };
  return given({ tool: TOOLS[String(t)], color: c, tip: b, tipSeed: b === undefined ? undefined : (k ?? 0), radius: r, softness: s, strength: a, bothSides: !!m, path: p });
};

const placeOf = (value: unknown): Fields => {
  const { id, name, axis, x, y, z, size, rot, both, mirror } = fields(value);
  return { id, name: name ?? id, axis, x, y, z, size, rotation: rot ?? 0, bothSides: both !== false, mirrored: !!mirror };
};

const fontOf = (font: unknown) => (FONT_NAMES.includes(String(font)) ? font : 'Condensed');

const itemOf = (value: unknown, n: number): Fields => {
  const { id, name, src, text, font, ink, edge, outline, shape, soft, border, borderColor, flip, opacity, hidden, places } = fields(value);
  const common = given({ id: `${String(id)}-${n}`, name, opacity, hidden: !!hidden, places: list(places).map(placeOf) });
  if (src === 'text') return { ...common, text: { value: text, font: fontOf(font), ink, edge, outline } };
  return { ...common, image: given({ source: String(src).replace(/^img:/, 'file:'), shape, softness: soft, border, borderColor, flipped: !!flip }) };
};

/** `{ artplane: 1, aircraft, doc }` as version 2. */
export const upgrade = (doc: Fields, platform: Platform): Fields => {
  const fresh = newProject(platform);
  const start = fresh.layers.find((l) => l.kind === 'base')!;
  const hidden = fields(doc['hidden']);
  const opacity = fields(doc['opacity']);
  const common = (name: string) => ({ hidden: !!hidden[name], opacity: opacity[name] ?? 100 });
  const belly = fields(doc['belly']);
  const seeds = fields(doc['seeds']);
  const colors = fields(doc['colors']);
  const pattern = String(doc['pattern']) as PatternName;
  /* It kept the colours of the last scheme, not its name. */
  const home = list(fields(doc['home'])[pattern]).join();
  const scheme = SCHEMES.find((s) => s.pattern === pattern && s.colors.join() === home)?.name;
  const old = doc['Insignia'] && !doc['Insignias'] ? [{ id: 'first', name: 'Roundel', src: 'sample:roundel', shape: 'Original', places: doc['Insignia'] }] : list(doc['Insignias']);

  const layers = new Map<string, Fields>([
    ['Weathering', { kind: 'weathering', id: 'weathering', ...fields(doc['weather']), ...common('Weathering') }],
    ['Insignia', { kind: 'marks', id: 'marks', ...common('Insignia'), items: old.map(itemOf) }],
    [
      'Numbers',
      { kind: 'numbers', id: 'numbers', ...common('Numbers'), text: doc['text'] ?? '', font: fontOf(doc['face']), ink: doc['ink'] ?? '#f4f4f0', edge: doc['edge'] ?? '#1e2224', outline: doc['outline'] ?? (doc['face'] === 'Outlined' ? 50 : 0), places: list(doc['Numbers']).map(placeOf) },
    ],
    ['Camouflage', given({ kind: 'camouflage', id: 'camouflage', ...common('Camouflage'), scheme, pattern, seeds, colors, size: doc['size'], area: doc['area'], coversUnderside: !!belly['cover'] })],
  ]);
  const names = [...layers.keys()];
  const paints = list(doc['paints']).map(fields);
  for (const paint of paints) {
    const id = String(paint['id']);
    layers.set(id, { kind: 'paint', id, name: paint['name'], ...common(id), strokes: list(paint['strokes']).map(strokeOf) });
  }
  /* The oldest ones did not list the camouflage: it was always at the bottom. */
  const order = [...new Set(list(doc['order']).map(String))].filter((name) => layers.has(name));
  const sorted = [...paints.map((p) => String(p['id'])).filter((id) => !order.includes(id)), ...order, ...names.filter((name) => !order.includes(name))];

  const { on, shape, height, depth, length, soft, seed } = belly;
  const underside = given({ on, color: doc['under'], edge: shape, height, depth, length, softness: soft, seed: seed ?? seeds[pattern] });
  return {
    format: 'wingpainter',
    version: 2,
    id: fresh.id,
    platform: platform.id,
    name: doc['name'] ?? '',
    variants: list(doc['variants']),
    layers: [...sorted.map((name) => layers.get(name)), { kind: 'base', id: 'base', color: doc['paint'], underside: { ...start.underside, ...underside } }],
  };
};
