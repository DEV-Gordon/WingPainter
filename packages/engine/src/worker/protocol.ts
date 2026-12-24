import type { MapOptions } from '../map';
import type { Artwork } from '../marks';
import type { PanelLinesProblem } from '../panel-lines';
import type { Platform } from '../platform';
import type { Project } from '../project';

/** A way to send messages to the other side: a worker, its own scope, or a MessagePort. */
export interface Port {
  send(message: unknown, transfer?: ArrayBuffer[]): void;
  listen(receive: (message: unknown) => void): void;
}

export type Job =
  | { readonly kind: 'open platform'; readonly platform: Platform }
  | { readonly kind: 'add map'; readonly map: string; readonly rgba: Uint8Array | Uint8ClampedArray; readonly width: number; readonly height: number; readonly options: MapOptions }
  | { readonly kind: 'drop map'; readonly map: string }
  | { readonly kind: 'set art'; readonly id: string; readonly art: Artwork | null }
  /** `joints` names the map where streaks look for joints. */
  | { readonly kind: 'read panel lines'; readonly tga: ArrayBuffer; readonly joints: string }
  | { readonly kind: 'drop panel lines' }
  | { readonly kind: 'paint'; readonly map: string; readonly project: Project }
  | { readonly kind: 'export'; readonly map: string; readonly project: Project };

export type Request = { readonly id: number; readonly job: Job } | { readonly cancel: number };

export interface Failure {
  readonly name: string;
  readonly message: string;
  readonly problem?: PanelLinesProblem;
}

export type Reply =
  | { readonly id: number; readonly progress: number }
  | { readonly id: number; readonly result: Uint8Array | Uint8ClampedArray | null }
  | { readonly id: number; readonly failure: Failure };
