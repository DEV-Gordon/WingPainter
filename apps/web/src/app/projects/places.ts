import { inMetres, isMetric } from '../language/names';
import type { Place, Platform } from '@wingpainter/engine';

export type MarkKind = 'numbers' | 'marks';
export const ZONES = ['Nose', 'Intake', 'Rear fuselage', 'Tail', 'Wing tops', 'Under wings'] as const;
/** Where new images and texts look for room. */
const FREE_FIRST = ['Wing tops', 'Tail', 'Nose', 'Intake', 'Rear fuselage', 'Under wings'];

export const SMALLEST = 0.2;
/** The size of one that is out of the zones. */
const LOOSE: Readonly<Record<MarkKind, number>> = { numbers: 0.6, marks: 0.8 };
export const largest = (kind: MarkKind) => (kind === 'numbers' ? 2.5 : 5);

export const zonesOf = (platform: Platform): string[] => ZONES.filter((zone) => zone in platform.zones);

/** A mark in a zone, where the platform says. */
export const placeIn = (platform: Platform, zone: string, kind: MarkKind): Place => {
  const [axis, x, y, z, number, image] = platform.zones[zone];
  const { shift } = platform;
  const [dx, dy] = zone === 'Nose' && kind === 'marks' ? shift.Nose : [0, zone === 'Tail' ? (kind === 'numbers' ? shift.tailNumber : shift.tailImage) : 0];
  return { id: zone, name: zone, axis, x: x + dx, y: y + dy, z, size: kind === 'numbers' ? number : image, rotation: 0, bothSides: true, mirrored: false };
};

export const freeZone = (platform: Platform, places: readonly Pick<Place, 'id'>[]): string => {
  const used = new Set(places.map((place) => place.id));
  const isBad = (zone: string) => Number(platform.shared?.includes(zone) ?? false);
  const zones = FREE_FIRST.filter((zone) => zone in platform.zones).sort((a, b) => isBad(a) - isBad(b));
  return zones.find((zone) => !used.has(zone)) ?? zones[0];
};

/** Whether both sides wear the same paint where a mark is. A mark that was moved out of its zone is not judged. */
export const isShared = ({ shared, zones }: Platform, { id, x, y, z }: Pick<Place, 'id' | 'x' | 'y' | 'z'>): boolean => {
  if (!shared?.includes(id)) return false;
  const [, zx, zy, zz, size] = zones[id];
  return Math.hypot(x - zx, y - zy, Math.abs(z) - Math.abs(zz)) < size;
};

/** Where the number of a new skin goes. */
export const firstZone = ({ shared, zones }: Platform): string => ['Nose', 'Intake', 'Rear fuselage', 'Tail'].find((zone) => zone in zones && !shared?.includes(zone)) ?? 'Nose';

export type Point = readonly [number, number, number];

/** Depth of a mark on a side. Near the middle, as on a fin, what counts is the side it was put on. */
export const depthOf = (z: number, nz: number) => (Math.abs(z) < 0.3 ? (nz < 0 ? -1 : 1) * Math.max(Math.abs(z), 0.001) : z);

/** How large a mark is when it is put there. */
export const startSize = (platform: Platform, place: string, kind: MarkKind): number => (place in platform.zones ? placeIn(platform, place, kind).size : LOOSE[kind]);

/** A mark right where the aircraft was clicked. */
export const placeAt = (point: Point, normal: Point, kind: MarkKind, places: readonly Place[]): Place => {
  const name = `Free ${1 + Math.max(0, ...places.map((place) => Number(/^Free (\d+)$/.exec(place.id)?.[1] ?? 0)))}`;
  const [x, y, z] = point;
  const [, ny, nz] = normal;
  const axis = ny > 0.6 ? 'top' : ny < -0.6 ? 'bottom' : 'side';
  return { id: name, name, axis, x, y, z: axis === 'side' ? depthOf(z, nz) : z, size: LOOSE[kind], rotation: 0, bothSides: true, mirrored: false };
};

/** Where a mark goes when it is dragged from one point of the skin to another. Null where it cannot be. */
export const dragged = (place: Pick<Place, 'axis' | 'x' | 'y' | 'z'>, copy: boolean, from: Point, to: Point, normal: Point): Partial<Place> | null => {
  const [, ny, nz] = normal;
  /* The copy moves as the mirror of the original. */
  const side = copy ? -1 : 1;
  const x = place.x + to[0] - from[0];
  if (place.axis === 'side') return Math.abs(nz) < 0.25 ? null : { x, y: place.y + to[1] - from[1], z: depthOf(side * to[2], side * nz) };
  if (place.axis === 'top' ? ny < 0.45 : ny > -0.45) return null;
  return { x, y: to[1], z: place.z + side * (to[2] - from[2]) };
};

/** One arrow key: along the aircraft, and up or across. */
export const nudged = (place: Place, right: number, up: number): Partial<Place> => (place.axis === 'side' ? { x: place.x + right, y: place.y + up } : { x: place.x + up, z: place.z + right });

/** Stays on the quarter turns when it is close. */
export const caught = (degrees: number): number => {
  const quarter = Math.round(degrees / 90) * 90;
  return Math.abs(degrees - quarter) < 4 ? quarter : degrees;
};

/** Feet, or inches under one foot. */
export const inFeet = (metres: number): string => {
  if (isMetric()) return inMetres(metres);
  const feet = metres * 3.28084;
  return feet < 0.995 ? `${Math.round(feet * 12)} in` : `${feet.toFixed(1)} ft`;
};
