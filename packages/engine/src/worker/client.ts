import type { MapOptions } from '../map';
import type { Artwork } from '../marks';
import { PanelLinesError } from '../panel-lines';
import type { Platform } from '../platform';
import type { Project } from '../project';
import { CancelledError, type CancelSignal } from '../sheet';
import type { Failure, Job, Port, Reply, Request } from './protocol';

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
  setArt(id: string, art: Artwork | null): Promise<void>;
  /** Fails with a `PanelLinesError`. `jointsFrom` is the preview map of the first texture. */
  readPanelLines(tga: ArrayBuffer, jointsFrom: string): Promise<void>;
  dropPanelLines(): Promise<void>;
  /** RGBA of the size of the map. Fails with a `CancelledError` when cancelled. */
  paint(map: string, project: Project, signal?: Cancellation): Promise<Uint8ClampedArray<ArrayBuffer>>;
  /** The `.tga`. */
  exportSheet(map: string, project: Project, onProgress?: (done: number) => void, signal?: Cancellation): Promise<Uint8Array<ArrayBuffer>>;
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

  const ask = async <T>(job: Job, options: { transfer?: ArrayBuffer[]; signal?: Cancellation | undefined; onProgress?: ((done: number) => void) | undefined } = {}): Promise<T> => {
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
        port.send({ id, job } satisfies Request, transfer);
      });
    } finally {
      signal?.removeEventListener('abort', cancel);
    }
  };

  return {
    openPlatform: (platform) => ask({ kind: 'open platform', platform }),
    addMap: (map, rgba, width, height, options) => ask({ kind: 'add map', map, rgba, width, height, options }, { transfer: [rgba.buffer] }),
    dropMap: (map) => ask({ kind: 'drop map', map }),
    setArt: (id, art) => ask({ kind: 'set art', id, art }),
    readPanelLines: (tga, joints) => ask({ kind: 'read panel lines', tga, joints }, { transfer: [tga] }),
    dropPanelLines: () => ask({ kind: 'drop panel lines' }),
    paint: (map, project, signal) => ask({ kind: 'paint', map, project }, { signal }),
    exportSheet: (map, project, onProgress, signal) => ask({ kind: 'export', map, project }, { signal, onProgress }),
    dispose: () => {
      closed = true;
      for (const { reject } of waiting.values()) reject(new CancelledError());
      waiting.clear();
    },
  };
};
