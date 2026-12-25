import { reachOf, type Extent, type FittedShape, type Layer, type Mark, type Outline, type PaintLayer, type Place, type Platform, type Project, type ShapeStroke, type Stroke, type Wish } from '@wingpainter/engine';
import { labelOf } from './mark-edits';
import { MOST_PAINTS, paintsOf } from './paint-edits';
import { freeZone, largest, placeIn, SMALLEST, ZONES, zonesOf, type MarkKind, type Point } from './places';
import { nameOfShape } from './shape-edits';
import { say, sayIfKnown } from '../language/language';
import { layerName, placeName } from '../language/names';

/* Takes a skin to another aircraft: a copy, already adapted. */

/** Lays something on the skin of the new aircraft. Null if nothing there faces that way. */
export type Land = (wish: Wish) => Point | null;

export interface Trip {
  readonly from: Platform;
  readonly to: Platform;
  /** Where the parts of each one end. Only shapes need them. */
  readonly was: Outline | null;
  readonly is: Outline | null;
}

export interface Adapted {
  readonly project: Project;
  /** What the user should look at, one line each. */
  readonly looks: readonly string[];
}

const newId = () => crypto.randomUUID();
const clamp = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v));
const wide = (v: number) => clamp(v, 0.01, 64);
const long = ([low, high]: Extent, c: number) => high[c] - low[c];
/** The same share of the way from one end to the other. */
const along = (v: number, was: Extent, is: Extent, c: number) => is[0][c] + ((v - was[0][c]) * long(is, c)) / (long(was, c) || 1);
const listed = (names: readonly string[]) => [...new Set(names)].join(', ');

/** How much larger the new one is: by how far apart the places along its body are, or else by its wings. */
export const growthOf = (from: Platform, to: Platform): number => {
  const both = zonesOf(from).filter((zone) => to.zones[zone]?.[0] === 'side' && from.zones[zone][0] === 'side');
  const apart = ({ zones }: Platform) => {
    const xs = both.map((zone) => zones[zone][1]);
    return Math.max(...xs) - Math.min(...xs);
  };
  const [a, b] = both.length > 1 ? [apart(from), apart(to)] : [0, 0];
  return clamp(a > 2 && b > 2 ? b / a : to.wear.span[1] / from.wear.span[1], 0.1, 10);
};

type Seat = Pick<Place, 'axis' | 'x' | 'y' | 'z'>;
const pointOf = ({ x, y, z }: Seat): Point => [x, y, z];
const sideOf = (z: number) => (z < 0 ? -1 : 1);
/** The place of a zone on the side something is on. */
const onSideOf = (z: number, place: Place): Place => ({ ...place, z: sideOf(z) * Math.abs(place.z) });

/** The zones that look the same way in both aircraft, the closest first. */
const zonesLike = ({ from, to }: Trip, { axis, x, y, z }: Seat): string[] => {
  const far = (zone: string) => {
    const [, zx, zy, zz] = from.zones[zone];
    return Math.hypot(x - zx, y - zy, Math.abs(z) - Math.abs(zz));
  };
  return zonesOf(from)
    .filter((zone) => from.zones[zone][0] === axis && to.zones[zone]?.[0] === axis)
    .sort((a, b) => far(a) - far(b));
};

/** Something that sits anywhere, by its closest zone. */
const seatOf = (trip: Trip, land: Land, seat: Seat, width: number, height: number, growth: number): Point | null => {
  const [zone] = zonesLike(trip, seat);
  const { axis, x, y, z } = seat;
  const size = { axis, width: width * growth, height: height * growth };
  if (!zone) return land({ ...size, at: [x * growth, y * growth, z * growth] });
  const a = placeIn(trip.from, zone, 'marks');
  const b = placeIn(trip.to, zone, 'marks');
  /* In the middle there are no sides, and it stays there. */
  const across = axis !== 'side' && Math.abs(z) < 0.3 ? Math.abs(z) : Math.max(0, Math.abs(b.z) + (Math.abs(z) - Math.abs(a.z)) * growth);
  return land({ ...size, at: [b.x + (x - a.x) * growth, b.y + (y - a.y) * growth, sideOf(z) * across], toward: pointOf(onSideOf(z, b)) });
};

interface Notes {
  readonly moved: string[];
  readonly small: string[];
  readonly left: string[];
}

const placesTo = (trip: Trip, land: Land, places: readonly Place[], kind: MarkKind, what: string, notes: Notes): Place[] => {
  const { from, to } = trip;
  const growth = growthOf(from, to);
  const isZone = ({ id }: Place) => ZONES.some((zone) => zone === id) && id in from.zones;
  const stays = (place: Place) => isZone(place) && place.id in to.zones;
  const used = new Set(places.filter((place) => stays(place) || !isZone(place)).map(({ id }) => id));
  const sized = (size: number) => clamp(size, SMALLEST, largest(kind));

  /** In a zone, when it cannot be where it was. */
  const inZone = (place: Place, zone: string, size: number): Place => {
    const home = placeIn(to, zone, kind);
    let id = zone;
    for (let n = 1; used.has(id); n++) id = `Free ${n}`;
    used.add(id);
    const [x, y, z] = land({ axis: home.axis, at: pointOf(home), width: size, height: size, loose: true }) ?? pointOf(home);
    return { ...place, id, name: id, axis: home.axis, x, y, z, size, rotation: home.axis === place.axis ? place.rotation : 0 };
  };

  return places.map((place) => {
    if (stays(place)) {
      const a = placeIn(from, place.id, kind);
      const b = onSideOf(place.z, placeIn(to, place.id, kind));
      const ratio = b.size / a.size;
      const size = sized(place.size * ratio);
      const at: Point = [b.x + (place.x - a.x) * ratio, b.y + (place.y - a.y) * ratio, sideOf(place.z) * Math.max(0, Math.abs(b.z) + (Math.abs(place.z) - Math.abs(a.z)) * ratio)];
      if (size < place.size / 2) notes.small.push(kind === 'numbers' ? say('The number on the {}', placeName(place.id)) : say('“{}” on the {}', what, placeName(place.id)));
      const [x, y, z] = land({ axis: b.axis, at, width: size, height: size, toward: pointOf(b), loose: true }) ?? pointOf(b);
      return { ...place, axis: b.axis, x, y, z, size };
    }
    if (isZone(place)) {
      const like = zonesLike(trip, place);
      const zone = like.find((name) => !used.has(name)) ?? like[0] ?? freeZone(to, [...used].map((id) => ({ id })));
      const size = sized((place.size / placeIn(from, place.id, kind).size) * placeIn(to, zone, kind).size);
      notes.moved.push(kind === 'numbers'
          ? say('The number on the {} is now on the {}, because this aircraft has no such place.', placeName(place.id), placeName(zone))
          : say('“{}” on the {} is now on the {}, because this aircraft has no such place.', what, placeName(place.id), placeName(zone)),
      );
      return inZone(place, zone, size);
    }
    const size = sized(place.size * growth);
    if (size < place.size / 2) notes.small.push(kind === 'numbers' ? say('The number “{}”', placeName(place.name)) : `“${what}”`);
    const at = seatOf(trip, land, place, place.size, place.size, growth);
    if (at) return { ...place, x: at[0], y: at[1], z: at[2], size };
    const zone = freeZone(to, [...used].map((id) => ({ id })));
    notes.moved.push(kind === 'numbers' ? say('The number is now on the {}, because there is no room where it was.', placeName(zone)) : say('“{}” is now on the {}, because there is no room where it was.', what, placeName(zone)));
    return inZone(place, zone, size);
  });
};

/** A shape that takes its place from the aircraft, with the measures of the new one. Null if it has no such part. */
const fittedTo = (shape: FittedShape, { was, is }: Trip, growth: number): FittedShape | null => {
  if (!is) return null;
  const { body, wing, fin, surfaces } = is;
  /** Against the same part of the other one. */
  const by = (now: Extent, before: Extent | undefined, c: number) => (before ? long(now, c) / (long(before, c) || 1) : growth);
  switch (shape.shape) {
    case 'Wing tips':
      return wing && { ...shape, tip: wing.extent[1][2], width: wide(shape.width * by(wing.extent, was?.wing?.extent, 2)) };
    case 'Fin tip':
      return fin && { ...shape, tip: fin.extent[1][1], width: wide(shape.width * by(fin.extent, was?.fin?.extent, 1)), lean: fin.lean };
    case 'Nose': {
      const bit = by(body, was?.body, 0);
      /* What goes up to the glass goes up to the glass. */
      const ahead = was ? was.body[1][0] - was.canopy : 0;
      return { ...shape, tip: body[1][0], length: wide(shape.topOnly && ahead > 0.2 ? (shape.length * (body[1][0] - is.canopy)) / ahead : shape.length * bit), width: wide(shape.width * bit) };
    }
    case 'Band': {
      if (shape.on === 'Wings') {
        if (!wing) return null;
        const old = was?.wing?.extent;
        return { ...shape, at: old ? along(shape.at, old, wing.extent, 2) : wing.extent[0][2] + long(wing.extent, 2) * 0.6, middle: old ? along(shape.middle, old, wing.extent, 0) : (wing.extent[0][0] + wing.extent[1][0]) / 2, width: wide(shape.width * by(wing.extent, old, 2)) };
      }
      const old = was?.body;
      return { ...shape, at: old ? along(shape.at, old, body, 0) : body[0][0] + long(body, 0) * 0.25, middle: old ? along(shape.middle, old, body, 1) : (body[0][1] + body[1][1]) / 2, width: wide(shape.width * by(body, old, 0)) };
    }
    case 'Leading edges': {
      const wings = shape.wings.length ? (wing?.lead ?? []) : [];
      const fins = shape.fin.length ? (fin?.lead ?? []) : [];
      return wings.length || fins.length ? { ...shape, width: wide(shape.width * (wing ? by(wing.extent, was?.wing?.extent, 2) : growth)), wings, fin: fins, ...(fin && { lean: fin.lean }) } : null;
    }
    case 'Control surface':
      return surfaces[shape.surface] ? shape : null;
  }
};

const shapeTo = (shape: ShapeStroke, trip: Trip, land: Land, growth: number): ShapeStroke | null => {
  if (!('axis' in shape)) return fittedTo(shape, trip, growth);
  const at = seatOf(trip, land, shape, shape.width, shape.height, growth);
  if (!at) return null;
  const width = wide(shape.width * growth);
  const height = wide(shape.height * growth);
  const seat = { x: at[0], y: at[1], z: at[2], width, height, reach: clamp(Math.max(shape.reach * growth, reachOf(Math.max(width, height))), 0, 5) };
  return shape.shape === 'Sign' || !shape.border ? { ...shape, ...seat } : { ...shape, ...seat, border: { ...shape.border, width: wide(shape.border.width * growth) } };
};

const isPath = (stroke: Stroke) => stroke.tool === 'brush' || stroke.tool === 'airbrush' || stroke.tool === 'eraser';

/** The strokes that pass, also inside what was merged. */
const only = (strokes: readonly Stroke[], test: (stroke: Stroke) => boolean): Stroke[] =>
  strokes.flatMap((stroke): Stroke[] => {
    if (stroke.tool !== 'group') return test(stroke) ? [stroke] : [];
    const inside = only(stroke.strokes, test);
    return inside.length ? [{ ...stroke, strokes: inside }] : [];
  });

/** Whether it has shapes that take their place from the aircraft. */
export const needsOutline = (project: Project): boolean => paintsOf(project).some(({ strokes }) => only(strokes, (stroke) => stroke.tool === 'shape' && !('axis' in stroke)).length > 0);

/** The same project for another aircraft. It leaves the one it gets as it was. */
export const toAnother = (project: Project, trip: Trip, land: Land): Adapted => {
  const growth = growthOf(trip.from, trip.to);
  const notes: Notes = { moved: [], small: [], left: [] };
  const crowded: string[] = [];
  let room = MOST_PAINTS - paintsOf(project).length;
  let hidden = false;

  const strokesTo = (strokes: readonly Stroke[]): Stroke[] =>
    strokes.flatMap((stroke): Stroke[] => {
      if (stroke.tool === 'group') return [{ ...stroke, strokes: strokesTo(stroke.strokes) }];
      if (stroke.tool !== 'shape') return [stroke];
      const shape = shapeTo(stroke, trip, land, growth);
      if (!shape) notes.left.push(sayIfKnown(nameOfShape(stroke)));
      return shape ? [shape] : [];
    });

  const paintTo = (layer: PaintLayer): PaintLayer[] => {
    const all = { ...layer, strokes: strokesTo(layer.strokes) };
    const paths = only(all.strokes, isPath);
    if (!paths.length) return [all];
    if (!layer.hidden) hidden = true;
    const others = only(all.strokes, (stroke) => !isPath(stroke));
    if (!others.length || layer.hidden) return [{ ...all, hidden: true }];
    if (!room) {
      crowded.push(layer.name);
      return [{ ...all, hidden: true }];
    }
    room--;
    return [{ ...layer, id: newId(), name: `${layer.name.slice(0, 30)} freehand`, hidden: true, strokes: paths }, { ...layer, strokes: others }];
  };

  const layers = project.layers.flatMap((layer): Layer[] => {
    switch (layer.kind) {
      case 'numbers':
        return [{ ...layer, places: placesTo(trip, land, layer.places, 'numbers', layer.text, notes) }];
      case 'marks':
        return [{ ...layer, items: layer.items.map((item): Mark => ({ ...item, places: placesTo(trip, land, item.places, 'marks', labelOf(item), notes) })) }];
      case 'paint':
        return paintTo(layer);
      case 'skin':
        return [];
      default:
        return [layer];
    }
  });
  const { format, version, name, brushes } = project;
  const worn = project.layers.find((layer) => layer.kind === 'skin');
  return {
    project: { format, version, id: newId(), platform: trip.to.id, name, ...(brushes && { brushes }), layers },
    looks: [
      ...(worn ? [say('The skin “{}” stayed behind, because it is a flat picture made for the {}.', worn.name, trip.from.name)] : []),
      ...(hidden ? [say('Your freehand paint is hidden, because it was made for another shape.')] : []),
      ...(crowded.length ? [say('The shapes of {} are hidden with it: there was no room for one more layer.', listed(crowded.map((name) => `“${layerName(name)}”`)))] : []),
      ...new Set(notes.moved),
      ...(notes.small.length ? [say('Less than half as large as before: {}.', listed(notes.small))] : []),
      ...(notes.left.length ? [say('Left out, because this aircraft has no place for it: {}.', listed(notes.left))] : []),
    ],
  };
};

/** The same, when the skin is found somewhere else: everything that has to be laid is asked for at once. */
export const takeToAnother = async (project: Project, trip: Trip, landAll: (wishes: readonly Wish[]) => Promise<readonly (Point | null)[]>): Promise<Adapted> => {
  const wishes: Wish[] = [];
  /* What is asked for does not depend on the answers, as long as there is one. */
  toAnother(project, trip, (wish) => (wishes.push(wish), wish.at));
  const found = new Map(wishes.length ? (await landAll(wishes)).map((point, i) => [JSON.stringify(wishes[i]), point] as const) : []);
  const missing: Wish[] = [];
  const first = toAnother(project, trip, (wish) => {
    const key = JSON.stringify(wish);
    if (found.has(key)) return found.get(key)!;
    missing.push(wish);
    return wish.at;
  });
  if (!missing.length) return first;
  /* Some had nowhere to go, and went to a zone instead. */
  (await landAll(missing)).forEach((point, i) => found.set(JSON.stringify(missing[i]), point));
  return toAnother(project, trip, (wish) => found.get(JSON.stringify(wish)) ?? null);
};
