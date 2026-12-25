import type { MapOptions } from '../map';
import type { SkinPoint, Wish } from '../land';
import type { Outline } from '../outline';
import type { Artwork } from '../marks';
import { PanelLinesError } from '../panel-lines';
import type { Platform } from '../platform';
import type { Project } from '../project';
import { CancelledError, type CancelSignal } from '../sheet';
import type { Brush } from '../strokes';
import type { Failure, Job, Patch, Port, Reply, Request } from './protocol';
import { strokeSender } from './strokes-by-id';

/** An AbortSignal, or anything that works like one. */
export interface Cancellation extends CancelSignal {
  addEventListener(type: 'abort', listener: () => void): void;
  removeEventListener(type: 'abort', listener: () => void): void;
}

/** The engine at the far end of a port. Large buffers are handed over: do not use them after giving them. */
export interface EngineClient {
  /** Closes the maps, pictures and panel lines of the platform before. */
  openPlatform(platform: Platform): Promise<void>;
  addMap(name: string, rgba: Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer>, width: number, height: number, options: MapOptions): Promise<void>;
  dropMap(name: string): Promise<void>;
  /** The skin of the project on a map, RGBA of the size of the map, or null. */
  setPicture(map: string, rgba: Uint8ClampedArray<ArrayBuffer> | null): Promise<void>;
  setArt(id: string, art: Artwork | null): Promise<void>;
  /** Fails with a `PanelLinesError`. `jointsFrom` is the preview map of the first texture. */
  readPanelLines(tga: ArrayBuffer, jointsFrom: string): Promise<void>;
  dropPanelLines(): Promise<void>;
  /** RGBA of the size of the map. Fails with a `CancelledError` when cancelled. */
  paint(map: string, project: Project, signal?: Cancellation): Promise<Uint8ClampedArray<ArrayBuffer>>;
  /** Begins a stroke on a project that is already painted. The one before, if any, is forgotten. */
  startStroke(project: Project, layer: string, brush: Brush): Promise<void>;
  /** What the stroke changes on a map, given its whole path so far, and its pressure if it has one. */
  drawStroke(map: string, path: readonly number[], pressure?: readonly number[]): Promise<Patch>;
  /** The paint on a texel, without the shade of its place. Null where there is no skin. */
  colourAt(map: string, project: Project, column: number, row: number): Promise<string | null>;
  /** Id of the shape of a layer on a texel, the one on top. */
  shapeAt(map: string, project: Project, layer: string, column: number, row: number): Promise<string | null>;
  /** Where the parts of the aircraft end, from the maps of all its textures. */
  outline(maps: readonly string[]): Promise<Outline | null>;
  /** Where each thing lies on the skin, from the maps of all its textures. */
  land(maps: readonly string[], wishes: readonly Wish[]): Promise<readonly (SkinPoint | null)[]>;
  /** The `.tga`. */
  exportSheet(map: string, project: Project, onProgress?: (done: number) => void, signal?: Cancellation): Promise<Uint8Array<ArrayBuffer>>;
  /** Rows of a large `.tga`, for `placeRows`. `mapRow` is the row of the sheet where the strip of its map begins. */
  exportStrip(strip: { readonly rgba: Uint8Array<ArrayBuffer> | Uint8ClampedArray<ArrayBuffer>; readonly width: number; readonly height: number; readonly mapRow: number; readonly options: MapOptions; readonly picture?: Uint8ClampedArray<ArrayBuffer> | undefined }, firstRow: number, rows: number, project: Project, onProgress?: (done: number) => void, signal?: Cancellation): Promise<Uint8Array<ArrayBuffer>>;
  /** Call it after stopping the worker: whatever was waiting fails as cancelled. */
  dispose(): void;
}

interface Waiting {
  readonly resolve: (result: unknown) => void;
  readonly reject: (error: Error) => void;
  readonly onProgress?: ((done: number) => void) | undefined;
}

const errorOf = ({ name, message, problem }: Failure): Error => {
  if (problem) return new PanelLinesError(problem);
  if (name === 'AbortError') return new CancelledError();
  return Object.assign(new Error(message), { name });
};

export const connectEngine = (port: Port): EngineClient => {
  const waiting = new Map<number, Waiting>();
  const sender = strokeSender();
  let last = 0;
  let closed = false;

  port.listen((message) => {
    const reply = message as Reply;
    const job = waiting.get(reply.id);
    if (!job) return;
    if ('progress' in reply) {
      job.onProgress?.(reply.progress);
      return;
    }
    waiting.delete(reply.id);
    if ('failure' in reply) job.reject(errorOf(reply.failure));
    else job.resolve(reply.result);
  });

  /** `job` is made only if it is going to be sent. */
  const ask = async <T>(job: Job | (() => Job), options: { transfer?: ArrayBuffer[]; signal?: Cancellation | undefined; onProgress?: ((done: number) => void) | undefined } = {}): Promise<T> => {
    const { signal, onProgress, transfer } = options;
    if (closed || signal?.aborted) throw new CancelledError();
    const id = ++last;
    let cancel = () => {};
    try {
      return await new Promise<T>((resolve, reject) => {
        waiting.set(id, { resolve: resolve as (result: unknown) => void, reject, onProgress });
        /* It fails at once; the other side stops when it reads the message. */
        cancel = () => {
          waiting.delete(id);
          port.send({ cancel: id } satisfies Request);
          reject(new CancelledError());
        };
        signal?.addEventListener('abort', cancel);
        port.send({ id, job: typeof job === 'function' ? job() : job } satisfies Request, transfer);
      });
    } finally {
      signal?.removeEventListener('abort', cancel);
    }
  };

  return {
    openPlatform: (platform) => {
      sender.forget();
      return ask({ kind: 'open platform', platform });
    },
    addMap: (map, rgba, width, height, options) => ask({ kind: 'add map', map, rgba, width, height, options }, { transfer: [rgba.buffer] }),
    dropMap: (map) => ask({ kind: 'drop map', map }),
    setPicture: (map, rgba) => ask({ kind: 'set picture', map, rgba }, { transfer: rgba ? [rgba.buffer] : [] }),
    setArt: (id, art) => ask({ kind: 'set art', id, art }),
    readPanelLines: (tga, joints) => ask({ kind: 'read panel lines', tga, joints }, { transfer: [tga] }),
    dropPanelLines: () => ask({ kind: 'drop panel lines' }),
    paint: (map, project, signal) => ask(() => ({ kind: 'paint', map, project: sender.pack(project) }), { signal }),
    startStroke: (project, layer, brush) => ask(() => ({ kind: 'start stroke', project: sender.pack(project), layer, brush })),
    drawStroke: (map, path, pressure) => ask({ kind: 'draw stroke', map, path, pressure }),
    colourAt: (map, project, column, row) => ask(() => ({ kind: 'colour at', map, project: sender.pack(project), column, row })),
    shapeAt: (map, project, layer, column, row) => ask(() => ({ kind: 'shape at', map, project: sender.pack(project), layer, column, row })),
    outline: (maps) => ask({ kind: 'outline', maps }),
    land: async (maps, wishes) => (await ask<{ readonly landed: readonly (SkinPoint | null)[] }>({ kind: 'land', maps, wishes })).landed,
    exportSheet: (map, project, onProgress, signal) => ask(() => ({ kind: 'export', map, project: sender.pack(project) }), { signal, onProgress }),
    exportStrip: (strip, firstRow, rows, project, onProgress, signal) => ask(() => ({ kind: 'export strip', ...strip, firstRow, rows, project: sender.pack(project) }), { transfer: [strip.rgba.buffer, ...(strip.picture ? [strip.picture.buffer] : [])], signal, onProgress }),
    dispose: () => {
      closed = true;
      for (const { reject } of waiting.values()) reject(new CancelledError());
      waiting.clear();
    },
  };
};
