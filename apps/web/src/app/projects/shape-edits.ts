import { isSeated, reachOf, SURFACES, textShape, type DrawnShape, type Extent, type FittedShape, type Outline, type PaintLayer, type Platform, type ShapeStroke, type SignShape, type SurfaceName } from '@wingpainter/engine';
import type { Edit } from './edits';
import { depthOf, placeIn, type Point } from './places';
import { inMetres, isMetric } from '../language/names';

/* The shapes of a paint layer: how each one begins, and how it changes. */

export const INCH = 0.0254;
export const LONGEST_SIGN = 24;

/** Inches, or feet from a hundred on. */
export const inInches = (metres: number): string => {
  if (isMetric()) return inMetres(metres);
  const inches = Math.round(metres / INCH);
  return Math.abs(inches) < 100 ? `${inches} in` : `${(inches / 12).toFixed(1)} ft`;
};

export type FittedName = 'Wing tips' | 'Fin tip' | 'Nose' | 'Band' | 'Stripes' | 'Leading edges' | SurfaceName;
export type DrawnName = 'Rectangle' | 'Ellipse' | 'Ring' | 'Triangle' | 'Polygon';
export type SignName = 'Hazard stripes' | 'Arrow' | 'Rescue triangle' | 'Ejection seat' | 'Walkway' | 'NO STEP' | 'RESCUE' | 'DANGER' | 'Own text';
export const DRAWN: readonly DrawnName[] = ['Rectangle', 'Ellipse', 'Ring', 'Triangle', 'Polygon'];

/** Undefined takes a field away. */
type Change<T> = T extends ShapeStroke ? { readonly [K in Exclude<keyof T, 'tool' | 'id' | 'shape'>]?: T[K] | undefined } : never;
export type ShapeChange = Change<ShapeStroke>;
type SeatedShape = DrawnShape | SignShape;
export type Seat = Pick<SeatedShape, 'axis' | 'x' | 'y' | 'z' | 'reach' | 'width' | 'height'>;

const newId = () => crypto.randomUUID();
/** The middle of an extent along an axis, and how long it is. */
export const middleOf = ([low, high]: Extent, c: number) => (low[c] + high[c]) / 2;
export const longOf = ([low, high]: Extent, c: number) => high[c] - low[c];

/* ---- Those that go with the aircraft ---- */

export const offered = ({ wing, fin, surfaces }: Outline): readonly FittedName[] => [
  ...(wing ? (['Wing tips'] as const) : []),
  ...(fin ? (['Fin tip'] as const) : []),
  'Nose',
  'Band',
  'Stripes',
  ...(wing || fin ? (['Leading edges'] as const) : []),
  ...SURFACES.filter((name) => surfaces[name]),
];

/** Where a band starts, around the body or across the wings. */
export const bandOn = (on: 'Fuselage' | 'Wings', { body, wing }: Outline) =>
  on === 'Wings' && wing ? { on, at: wing.extent[0][2] + longOf(wing.extent, 2) * 0.6, middle: middleOf(wing.extent, 0) } : { on: 'Fuselage' as const, at: body[0][0] + longOf(body, 0) * 0.25, middle: middleOf(body, 1) };

export const topOfNose = (outline: Outline) => ({ topOnly: true, length: Math.max(10 * INCH, outline.body[1][0] - outline.canopy), width: 24 * INCH });

export const fittedShape = (name: FittedName, outline: Outline, color: string): FittedShape | null => {
  const base = { tool: 'shape', id: newId(), strength: 1, sides: 'Both', color } as const;
  const { body, wing, fin } = outline;
  switch (name) {
    case 'Wing tips':
      return wing && { ...base, shape: name, tip: wing.extent[1][2], width: 20 * INCH };
    case 'Fin tip':
      return fin && { ...base, shape: name, tip: fin.extent[1][1], width: 14 * INCH, lean: fin.lean };
    case 'Nose':
      return { ...base, shape: name, tip: body[1][0], length: 36 * INCH, topOnly: false, width: 24 * INCH };
    case 'Band':
      return { ...base, shape: name, ...bandOn('Fuselage', outline), width: 14 * INCH, angle: 0, count: 1, second: '#f4f4f0' };
    case 'Stripes':
      return { ...base, shape: 'Band', ...bandOn('Fuselage', outline), width: 10 * INCH, angle: 0, count: 5, second: color === '#f4f4f0' ? '#26292b' : '#f4f4f0' };
    case 'Leading edges':
      return { ...base, shape: name, width: 6 * INCH, wings: wing?.lead ?? [], fin: fin?.lead ?? [], ...(fin && { lean: fin.lean }) };
    default:
      return outline.surfaces[name] ? { ...base, shape: 'Control surface', surface: name } : null;
  }
};

/** The measures that a shape had when it was added, in metres. */
export const beganAs = (shape: FittedShape, outline: Outline): { readonly width?: number; readonly length?: number; readonly at?: number } => {
  if (shape.shape === 'Control surface') return {};
  const began = fittedShape(shape.shape === 'Band' && shape.count > 1 ? 'Stripes' : shape.shape, outline, shape.color);
  if (!began || began.shape === 'Control surface') return {};
  const { width } = began;
  if (began.shape === 'Nose') return { width, length: shape.shape === 'Nose' && shape.topOnly ? topOfNose(outline).length : began.length };
  return began.shape === 'Band' && shape.shape === 'Band' ? { width, at: bandOn(shape.on, outline).at } : { width };
};

/* ---- Those that sit anywhere ---- */

const axisOf = ([, ny]: Point) => (ny > 0.6 ? 'top' : ny < -0.6 ? 'bottom' : 'side');
const reachFor = (width: number, height: number) => reachOf(Math.max(width, height));

export interface Spot {
  readonly point: Point;
  readonly normal: Point;
}

/** A shape of a size, right where the aircraft was clicked. */
export const seatAt = ({ point: [x, y, z], normal }: Spot, width: number, height: number): Seat => {
  const axis = axisOf(normal);
  return { axis, x, y, z: axis === 'side' ? depthOf(z, normal[2]) : z, reach: reachFor(width, height), width, height };
};

/** The one that goes from a corner to the opposite one, along the aircraft. */
export const seatFrom = (from: Spot, to: Point, { square, centred }: { readonly square: boolean; readonly centred: boolean }): Seat => {
  const start = seatAt(from, 1, 1);
  const side = start.axis === 'side';
  /* On a side it is as wide as it is long. From above, its width goes across the aircraft. */
  const [across, up] = side ? ([0, 1] as const) : ([2, 0] as const);
  let [a, b] = [to[across] - from.point[across], to[up] - from.point[up]];
  if (square) {
    const long = Math.max(Math.abs(a), Math.abs(b));
    [a, b] = [a < 0 ? -long : long, b < 0 ? -long : long];
  }
  const at = [start.x, start.y, start.z];
  if (!centred) {
    at[across] += a / 2;
    at[up] += b / 2;
  }
  const by = centred ? 2 : 1;
  const [width, height] = [a, b].map((v) => Math.min(64, Math.max(INCH, Math.abs(v) * by)));
  /* What is deeper or nearer than where it began gets it too. */
  const deep = side ? Math.abs(Math.abs(to[2]) - Math.abs(start.z)) : Math.abs(to[1] - start.y);
  return { ...start, x: at[0], y: at[1], z: at[2], width, height, reach: Math.min(2.5, reachFor(width, height) + deep) };
};

/** In a zone of the aircraft: for those who do not point at it. */
export const seatIn = (platform: Platform, zone: string): Pick<Seat, 'axis' | 'x' | 'y' | 'z'> => {
  const { axis, x, y, z } = placeIn(platform, zone, 'marks');
  return { axis, x, y, z };
};

export const drawnShape = (name: DrawnName, seat: Seat, color: string, bothSides: boolean): DrawnShape => {
  const base = { tool: 'shape', id: newId(), strength: 1, rotation: 0, bothSides, ...seat } as const;
  if (name === 'Ring') return { ...base, shape: 'Ellipse', border: { color, width: Math.max(INCH, Math.round((Math.min(seat.width, seat.height) * 0.15) / INCH) * INCH) } };
  return { ...base, shape: name, color, ...(name === 'Polygon' && { corners: 6 }) };
};

export type Paint = 'Fill' | 'Border' | 'Fill and border';
export const paintOf = ({ color, border }: DrawnShape): Paint => (!border ? 'Fill' : color ? 'Fill and border' : 'Border');

const [DARK, LIGHT] = ['#26292b', '#f4f4f0'];
/** What was only one of the two gets the other one in a colour that stands out. */
export const paintAs = ({ color, border }: DrawnShape, paint: Paint) => {
  const main = color ?? border?.color ?? DARK;
  const line = border ?? { color: main, width: 2 * INCH };
  if (paint === 'Fill') return { color: main, border: undefined };
  if (paint === 'Border') return { color: undefined, border: line };
  return { color: main, border: line.color === main ? { ...line, color: main === DARK ? LIGHT : DARK } : line };
};

/** Size, and colours. */
const SIGNS: Readonly<Record<SignName, readonly [sign: SignShape['sign'], width: number, height: number, color: string, second: string, text?: string]>> = {
  'Hazard stripes': ['Hazard stripes', 36, 8, '#f5c400', '#26292b'],
  Arrow: ['Arrow', 24, 9, '#f5c400', '#26292b'],
  'Rescue triangle': ['Rescue', 14, 12, '#f5c400', '#26292b'],
  'Ejection seat': ['Ejection seat', 14, 12, '#d3222a', '#f4f4f0'],
  Walkway: ['Walkway', 24, 60, '#26292b', '#26292b'],
  'NO STEP': ['Text', 0, 4, '#d3222a', '#26292b', 'NO STEP'],
  RESCUE: ['Text', 0, 5, '#f5c400', '#26292b', 'RESCUE'],
  DANGER: ['Text', 0, 5, '#d3222a', '#26292b', 'DANGER'],
  'Own text': ['Text', 0, 8, '#f4f4f0', '#26292b', 'TEXT'],
};
export const SIGN_NAMES = Object.keys(SIGNS) as SignName[];

export const signShape = (name: SignName, seatOf: (width: number, height: number) => Seat, bothSides: boolean): SignShape => {
  const [sign, wide, high, color, second, text] = SIGNS[name];
  const height = high * INCH;
  const seat = seatOf(text ? height * textShape(text) : wide * INCH, height);
  /* An arrow looks forward, wherever it is. */
  const rotation = sign !== 'Arrow' ? 0 : seat.axis !== 'side' ? -90 : seat.z < 0 ? 180 : 0;
  return { tool: 'shape', id: newId(), strength: 1, rotation, bothSides, ...seat, shape: 'Sign', sign, color, second, ...(text && { text }) };
};

/** What is written, and its size: the letters keep their shape. */
export const written = ({ text = '', height }: SignShape, change: { readonly text?: string; readonly height?: number }) => {
  const now = { text, height, ...change };
  const short = now.text.slice(0, LONGEST_SIGN);
  return { text: short, height: now.height, width: now.height * textShape(short) };
};

/* ---- In their layer ---- */

export const shapesOf = (layer: PaintLayer): readonly ShapeStroke[] => layer.strokes.filter((s): s is ShapeStroke => s.tool === 'shape');

export const nameOfShape = (shape: ShapeStroke): string => {
  switch (shape.shape) {
    case 'Band':
      return shape.count > 1 ? 'Stripes' : 'Band';
    case 'Control surface':
      return shape.surface;
    case 'Ellipse':
      return shape.color ? 'Ellipse' : 'Ring';
    case 'Sign':
      return shape.sign === 'Text' ? shape.text?.trim() || 'Text' : shape.sign === 'Rescue' ? 'Rescue triangle' : shape.sign;
    default:
      return shape.shape;
  }
};

const editStrokes =
  (layer: string, change: (strokes: PaintLayer['strokes']) => PaintLayer['strokes']): Edit =>
  (project) => ({ ...project, layers: project.layers.map((l) => (l.id === layer && l.kind === 'paint' ? { ...l, strokes: change(l.strokes) } : l)) });

export const editShape = (layer: string, id: string, change: ShapeChange): Edit => editStrokes(layer, (strokes) => strokes.map((s) => (s.tool === 'shape' && s.id === id ? (Object.fromEntries(Object.entries({ ...s, ...change }).filter(([, v]) => v !== undefined)) as unknown as ShapeStroke) : s)));
export const dropShape = (layer: string, id: string): Edit => editStrokes(layer, (strokes) => strokes.filter((s) => s.tool !== 'shape' || s.id !== id));

/** To one side, so that it can be seen. */
const ASIDE = 8 * INCH;
/** The same shape again. One that goes with the aircraft has no other place to be. */
export const copyOfShape = (shape: ShapeStroke): ShapeStroke => ({ ...shape, ...(isSeated(shape) && nudgedShape(shape, ASIDE, -ASIDE)), id: newId() }) as ShapeStroke;

/** Puts a copy right over the original. */
export const addShapeCopy = (layer: string, of: string, copy: ShapeStroke): Edit =>
  editStrokes(layer, (strokes) => strokes.toSpliced(strokes.findIndex((s) => s.tool === 'shape' && s.id === of) + 1, 0, copy));

/** Changes places with the next shape above, or below with -1. The strokes between them stay where they are. */
export const moveShape = (layer: string, id: string, by: 1 | -1): Edit =>
  editStrokes(layer, (strokes) => {
    const from = strokes.findIndex((s) => s.tool === 'shape' && s.id === id);
    let to = from + by;
    while (to >= 0 && to < strokes.length && strokes[to].tool !== 'shape') to += by;
    return from < 0 || !strokes[to] ? strokes : strokes.with(from, strokes[to]).with(to, strokes[from]);
  });

/** One arrow key, in metres. Null if this shape has its place from the aircraft. */
export const nudgedShape = (shape: ShapeStroke, right: number, up: number): ShapeChange | null => {
  if (isSeated(shape)) return shape.axis === 'side' ? { x: shape.x + right, y: shape.y + up } : { x: shape.x + up, z: shape.z + right };
  return shape.shape === 'Band' ? { at: shape.at + (shape.on === 'Wings' ? right : right || up) } : null;
};
