import type { EdgeName } from './edge';
import type { AreaName } from './map';
import type { PatternName } from './patterns';
import type { Axis } from './platform';
import type { TipName } from './tips';

/** A project, version 2. See `schemas/project.schema.json`. Percentages go from 0 to 100. */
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

export interface PathStroke {
  readonly tool: 'brush' | 'airbrush' | 'eraser';
  readonly color?: string;
  /** Absent means round. */
  readonly tip?: TipName;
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

export type Stroke = PathStroke | FillStroke | GroupStroke;

export interface PaintLayer extends Common {
  readonly kind: 'paint';
  readonly name: string;
  readonly strokes: readonly Stroke[];
}

export type Layer = BaseLayer | CamouflageLayer | NumbersLayer | MarksLayer | WeatheringLayer | PaintLayer;

export interface Project {
  readonly format: 'wingpainter';
  readonly version: 2;
  readonly id: string;
  readonly platform: string;
  readonly name: string;
  readonly variants?: readonly string[];
  /** From top to bottom. The last one is the base. */
  readonly layers: readonly Layer[];
}
