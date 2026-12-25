/** `platform.json`: one shape to paint. See `schemas/platform.schema.json`. Metres: x forward, y up, z right. */
export type Side = 'East' | 'West';
export type Axis = 'side' | 'top' | 'bottom';
type Range = readonly [number, number];
export type SpanLine = readonly (readonly [number, number])[];

export interface Texture {
  /** Name of the position map. */
  readonly map: string;
  /** What the game calls it, ending in `*`. */
  readonly from: string;
  /** Its side in the game, in pixels, if it is known. */
  readonly size?: number;
}

export interface Variant {
  readonly id: string;
  readonly name: string;
  /** Name of the aircraft in the game, and of the `.blk`. */
  readonly file: string;
  readonly country: string;
  readonly rank: number;
  readonly status: 'to test' | 'mapped' | 'checked' | 'in game';
  readonly normal: string | null;
  readonly textures: readonly Texture[];
}

/** Ring of a nozzle. z > 0 stands for both sides. */
export interface Jet {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly r: number;
}

export interface Gun {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  /** On top of the nose or below it, which keeps its gas on that side. Without it, the gas goes all around the muzzle. */
  readonly up?: boolean;
}

/** Edge of the underside colour: height = low + span × percentage. `half` is how wide the body is. */
export interface EdgeShape {
  readonly low: number;
  readonly span: number;
  readonly half: number;
  readonly curve: readonly [number, number, number, number];
}

interface Joints {
  readonly x: readonly number[];
  readonly y: Range;
  readonly z: number;
}

/** Where dirt starts. */
export interface Wear {
  readonly span: Range;
  readonly hinge: SpanLine;
  readonly slat: SpanLine;
  readonly wingY: number;
  readonly body: Joints;
  readonly pod: Joints;
  readonly oil: readonly [number, number, number, number, number];
  readonly keel: readonly [number, number, number, number];
  readonly drips: readonly Range[];
  readonly mud: { readonly y: number; readonly nose: number; readonly main: number; readonly z: number };
  readonly boots: readonly [number, number, number, number];
}

/** Axis, x, y, z, height of a number, height of an image. */
export type Zone = readonly [Axis, number, number, number, number, number];

export interface Platform {
  readonly id: string;
  readonly entry: string;
  readonly name: string;
  readonly about?: string;
  /** What it is, such as "Attack aircraft". */
  readonly kind?: string;
  /** Already in feet and inches, to show. */
  readonly span?: string;
  readonly length?: string;
  readonly side: Side;
  /** Half the size of the cube the maps cover. */
  readonly range: number;
  /** Metres per pixel of each map. */
  readonly step: { readonly texture: number; readonly sheet: number; readonly hero: number; readonly view: number };
  readonly edge: EdgeShape;
  readonly zones: Readonly<Record<string, Zone>>;
  /** Zones where left and right wear the same paint, so a number reads backwards on one side. */
  readonly shared?: readonly string[];
  readonly shift: { readonly Nose: Range; readonly tailNumber: number; readonly tailImage: number };
  readonly jet: readonly Jet[];
  /** Its muzzles. A platform measured by hand has at most one. */
  readonly gun: Gun | readonly Gun[] | null;
  readonly wear: Wear;
  readonly start: {
    readonly scheme: string;
    readonly text: string;
    readonly face: string;
    readonly outline: number;
    readonly ink: string;
    readonly edge: string;
    readonly colors?: readonly string[];
    readonly under?: string;
  };
  readonly variants: readonly Variant[];
}

/** The `.tga` of a texture: the first one takes the name of the aircraft, the rest keep the game's. */
export const textureFile = (variant: Variant, index: number) => (index ? variant.textures[index].from.replace(/\*$/, '') : variant.file) + '.tga';

/** The text of the `.blk`: which file replaces each texture of the game. */
export const blkFile = (variant: Variant) =>
  'name:t="user"\r\n' + variant.textures.map((t, n) => `\r\nreplace_tex{\r\n  from:t="${t.from}"\r\n  to:t="${textureFile(variant, n)}"\r\n}\r\n`).join('');
