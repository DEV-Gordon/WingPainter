import type { SkinPoint, Wish } from '../land';
import type { MapOptions } from '../map';
import type { Outline } from '../outline';
import type { Artwork } from '../marks';
import type { PanelLinesProblem } from '../panel-lines';
import type { Platform } from '../platform';
import type { Brush } from '../strokes';
import type { SentProject } from './strokes-by-id';

/** A way to send messages to the other side: a worker, its own scope, or a MessagePort. */
export interface Port {
  send(message: unknown, transfer?: ArrayBuffer[]): void;
  listen(receive: (message: unknown) => void): void;
}

export type Job =
  | { readonly kind: 'open platform'; readonly platform: Platform }
  | { readonly kind: 'add map'; readonly map: string; readonly rgba: Uint8Array | Uint8ClampedArray; readonly width: number; readonly height: number; readonly options: MapOptions }
  | { readonly kind: 'drop map'; readonly map: string }
  /** The skin of the project on a map, as large as it. */
  | { readonly kind: 'set picture'; readonly map: string; readonly rgba: Uint8ClampedArray | null }
  | { readonly kind: 'set art'; readonly id: string; readonly art: Artwork | null }
  /** `joints` names the map where streaks look for joints. */
  | { readonly kind: 'read panel lines'; readonly tga: ArrayBuffer; readonly joints: string }
  | { readonly kind: 'drop panel lines' }
  | { readonly kind: 'paint'; readonly map: string; readonly project: SentProject }
  | { readonly kind: 'export'; readonly map: string; readonly project: SentProject }
  /** Rows of a large sheet, with the strip of its map, and the same rows of the skin of the project. Nothing of it is kept. */
  | { readonly kind: 'export strip'; readonly picture?: Uint8ClampedArray | undefined; readonly rgba: Uint8Array | Uint8ClampedArray; readonly width: number; readonly height: number; readonly mapRow: number; readonly options: MapOptions; readonly firstRow: number; readonly rows: number; readonly project: SentProject }
  /** `layer` is the one that the stroke will go to. */
  | { readonly kind: 'start stroke'; readonly project: SentProject; readonly layer: string; readonly brush: Brush }
  | { readonly kind: 'draw stroke'; readonly map: string; readonly path: readonly number[]; readonly pressure?: readonly number[] | undefined }
  /** The one on top that paints a texel, of those of a layer. */
  | { readonly kind: 'shape at'; readonly map: string; readonly project: SentProject; readonly layer: string; readonly column: number; readonly row: number }
  | { readonly kind: 'outline'; readonly maps: readonly string[] }
  | { readonly kind: 'land'; readonly maps: readonly string[]; readonly wishes: readonly Wish[] }
  | { readonly kind: 'colour at'; readonly map: string; readonly project: SentProject; readonly column: number; readonly row: number };

/** The texels of a picture that changed, and their colours: RGBA, one after another. */
export interface Patch {
  readonly texels: Int32Array<ArrayBuffer>;
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
}

export type Result = Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer> | Patch | Outline | { readonly landed: readonly (SkinPoint | null)[] } | string | null;

export type Request = { readonly id: number; readonly job: Job } | { readonly cancel: number };

export interface Failure {
  readonly name: string;
  readonly message: string;
  readonly problem?: PanelLinesProblem;
}

export type Reply =
  | { readonly id: number; readonly progress: number }
  | { readonly id: number; readonly result: Result }
  | { readonly id: number; readonly failure: Failure };
