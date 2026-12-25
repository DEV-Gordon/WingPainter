import type { EdgeName } from './edge';
import type { AreaName, SurfaceName } from './map';
import type { PatternName } from './patterns';
import type { Axis, SpanLine } from './platform';
import type { TipName } from './tips';

/** A project, version 4. See `schemas/project.schema.json`. Percentages go from 0 to 100. */
interface Common {
  readonly id: string;
  readonly hidden?: boolean;
  readonly opacity?: number;
}

export interface Underside {
  readonly on: boolean;
  readonly color: string;
  readonly edge: EdgeName;
  readonly height: number;
  readonly depth: number;
  readonly length: number;
  readonly softness: number;
  readonly seed: number;
}

export interface BaseLayer extends Common {
  readonly kind: 'base';
  readonly color: string;
  readonly underside: Underside;
}

/** A whole sheet that the user already had. The project only knows how to find it. */
export interface SkinLayer extends Common {
  readonly kind: 'skin';
  /** Of the folder it comes from. */
  readonly name: string;
  /** Id of its picture in this browser. */
  readonly picture: string;
  /** From -100 to 100. */
  readonly brightness: number;
  readonly contrast: number;
  readonly saturation: number;
  readonly tint: { readonly color: string; readonly amount: number };
}

export interface CamouflageLayer extends Common {
  readonly kind: 'camouflage';
  readonly scheme?: string;
  readonly pattern: PatternName;
  readonly seeds: Readonly<Partial<Record<PatternName, number>>>;
  readonly colors: Readonly<Partial<Record<PatternName, readonly string[]>>>;
  readonly size: number;
  readonly area: AreaName;
  readonly coversUnderside: boolean;
}

/** Where a mark sits. */
export interface Place {
  readonly id: string;
  readonly name: string;
  readonly axis: Axis;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly size: number;
  readonly rotation: number;
  readonly bothSides: boolean;
  readonly mirrored: boolean;
}

export interface Lettering {
  readonly font: string;
  readonly ink: string;
  readonly edge: string;
  readonly outline: number;
}

export interface NumbersLayer extends Common, Lettering {
  readonly kind: 'numbers';
  readonly text: string;
  readonly places: readonly Place[];
}

export interface MarkImage {
  /** `sample:<name>` or `file:<id>`. */
  readonly source: string;
  readonly shape: 'Original' | 'Square' | 'Circle';
  readonly softness?: number;
  readonly border?: number;
  readonly borderColor?: string;
  readonly flipped?: boolean;
}

/** An image or a text. The engine only needs its picture, which arrives already drawn. */
export interface Mark {
  readonly id: string;
  readonly name?: string;
  readonly hidden?: boolean;
  readonly opacity?: number;
  readonly places: readonly Place[];
  readonly image?: MarkImage;
  readonly text?: Lettering & { readonly value: string };
}

export interface MarksLayer extends Common {
  readonly kind: 'marks';
  /** From top to bottom. */
  readonly items: readonly Mark[];
}

export interface WeatheringLayer extends Common {
  readonly kind: 'weathering';
  readonly lines: number;
  readonly soot: number;
  readonly fading: number;
  readonly dirt: number;
  readonly seed: number;
}

/** `Along`: with the stroke. */
export type Turn = 'Along' | 'Upright' | 'Random';

export interface OwnTip {
  /** Id of one of the `brushes` of the project. Without it there, nothing is painted. */
  readonly brush: string;
  /** From one drawing to the next, in parts of its size. */
  readonly spacing: number;
  readonly turn: Turn;
}

/** A tip that the user made from an image. */
export interface OwnBrush {
  readonly id: string;
  readonly name: string;
  /** What each point covers, 128 × 128 bytes in base 64, row by row from the top. */
  readonly cover: string;
}

export interface PathStroke {
  readonly tool: 'brush' | 'airbrush' | 'eraser';
  readonly color?: string;
  /** Absent means round. */
  readonly tip?: TipName;
  /** One of the user, instead of `tip`. */
  readonly own?: OwnTip;
  readonly tipSeed?: number;
  readonly radius: number;
  readonly softness: number;
  readonly strength: number;
  readonly bothSides: boolean;
  /** Six numbers per point: x, y, z, normal y, normal z, and 1 if it starts a new line. */
  readonly path: readonly number[];
  /** How hard the pen pressed at each point, from 0 to 1. It takes from the strength. Absent means 1 everywhere. */
  readonly pressure?: readonly number[];
}

export interface FillStroke {
  readonly tool: 'fill';
  readonly color: string;
  readonly area: AreaName;
  readonly strength: number;
}

/** A whole layer merged into this one. */
export interface GroupStroke {
  readonly tool: 'group';
  readonly strength: number;
  readonly strokes: readonly Stroke[];
}

/** A shape keeps its measures, in metres, so it can be changed later. It is painted in its turn, like any stroke. */
interface ShapeBase {
  readonly tool: 'shape';
  /** Its own in the layer. */
  readonly id: string;
  readonly hidden?: boolean;
  readonly strength: number;
}

export type Sides = 'Both' | 'Left' | 'Right';

/** A fin seen from behind: its height and its distance from the middle, below and above. */
export type Lean = readonly [y0: number, z0: number, y1: number, z1: number];

/** One that takes its place from the aircraft. */
interface FittedBase extends ShapeBase {
  readonly sides: Sides;
  readonly color: string;
}

export type FittedShape = FittedBase &
  (
    | { readonly shape: 'Wing tips'; readonly tip: number; readonly width: number }
    | { readonly shape: 'Fin tip'; readonly tip: number; readonly width: number; readonly lean: Lean }
    | { readonly shape: 'Nose'; readonly tip: number; readonly length: number; readonly topOnly: boolean; /** Only if it is on top. */ readonly width: number }
    /** `count` stripes, one next to another, with the two colours in turn. `at` is along the body or across the wings, and `middle` is where it turns. */
    | { readonly shape: 'Band'; readonly on: 'Fuselage' | 'Wings'; readonly at: number; readonly middle: number; readonly width: number; readonly angle: number; readonly count: number; readonly second: string }
    /** The edges by how far from the middle, and by height. An empty one is not painted. */
    | { readonly shape: 'Leading edges'; readonly width: number; readonly wings: SpanLine; readonly fin: SpanLine; readonly lean?: Lean }
    | { readonly shape: 'Control surface'; readonly surface: SurfaceName }
  );

/** One that sits anywhere. It is laid on the skin along its axis, as far as `reach`. */
interface SeatedBase extends ShapeBase {
  readonly axis: Axis;
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly reach: number;
  readonly width: number;
  readonly height: number;
  readonly rotation: number;
  readonly bothSides: boolean;
}

export interface DrawnShape extends SeatedBase {
  readonly shape: 'Rectangle' | 'Ellipse' | 'Triangle' | 'Polygon';
  /** Of a polygon. */
  readonly corners?: number;
  /** Without it, only the border shows. */
  readonly color?: string;
  readonly border?: { readonly color: string; readonly width: number };
  /** Percentages. */
  readonly round?: number;
  readonly softness?: number;
}

export interface SignShape extends SeatedBase {
  readonly shape: 'Sign';
  readonly sign: 'Hazard stripes' | 'Arrow' | 'Rescue' | 'Ejection seat' | 'Walkway' | 'Text';
  readonly text?: string;
  readonly color: string;
  readonly second: string;
}

export type ShapeStroke = FittedShape | DrawnShape | SignShape;

export type Stroke = PathStroke | FillStroke | GroupStroke | ShapeStroke;

export interface PaintLayer extends Common {
  readonly kind: 'paint';
  readonly name: string;
  readonly strokes: readonly Stroke[];
}

export type Layer = BaseLayer | SkinLayer | CamouflageLayer | NumbersLayer | MarksLayer | WeatheringLayer | PaintLayer;

export interface Project {
  readonly format: 'wingpainter';
  readonly version: 4;
  readonly id: string;
  readonly platform: string;
  readonly name: string;
  readonly variants?: readonly string[];
  /** The tips of the user that its strokes name. */
  readonly brushes?: readonly OwnBrush[];
  /** From top to bottom. The last one is the base, and a skin is always right above it. */
  readonly layers: readonly Layer[];
}
