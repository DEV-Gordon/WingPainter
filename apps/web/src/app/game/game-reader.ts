import type { Material, Measures } from '@wingpainter/game-files';

export interface PictureFile {
  /** `sheet`, `texture` or `outlines`, and the number of the texture from the second one. */
  readonly name: string;
  readonly file: Blob;
}

/** An aircraft as it comes out of the game. */
export interface ReadAircraft {
  readonly measures: Measures;
  readonly textures: readonly string[];
  readonly relief: string;
  readonly shape: Blob;
  readonly pictures: readonly PictureFile[];
}

/** Which textures, by their number, and the side of the sheet. */
export interface LargeMaps {
  readonly textures: readonly number[];
  readonly side: number;
}
export type LargeAnswer = { readonly done: number } | { readonly strips: readonly (readonly Blob[])[] } | { readonly failure: string };

/** What the game has of an aircraft, not read yet. */
export interface AircraftFiles {
  readonly shape: Blob;
  readonly skeleton: Blob;
  readonly materials: readonly Material[];
}

type Asked = { readonly packs: readonly File[]; readonly materials: File } | { readonly texturePacks: readonly File[] } | { readonly model: string } | { readonly bare: string } | { readonly filesOf: string };
export type GameRequest = { readonly id: number } & Asked;
/** The models that are there, and a text for each that changes when the game changes it. */
type Models = ReadonlyMap<string, string>;
/** The side of each texture of the game, by the name that the materials give it. */
export type Sizes = ReadonlyMap<string, number>;
export type GameAnswer = { readonly id: number } & ({ readonly models: Models } | { readonly sizes: Sizes } | { readonly done: number } | { readonly files: AircraftFiles } | { readonly aircraft: ReadAircraft } | { readonly shape: ArrayBuffer } | { readonly failure: string });

interface Job {
  readonly end: (answer: GameAnswer) => void;
  readonly fail: (error: Error) => void;
  readonly progress: (done: number) => void;
}

/** Talks to the worker that reads the game. */
export class GameReader {
  #worker: Worker | null = null;
  readonly #jobs = new Map<number, Job>();
  #last = 0;
  /** The last shape that was asked for, and the one that is being read. */
  #wanted: object = {};
  #shaping: Promise<unknown> = Promise.resolve();

  async list(packs: readonly File[], materials: File): Promise<Models> {
    const answer = await this.#ask({ packs, materials });
    if (!('models' in answer)) throw new Error('The game was not read.');
    return answer.models;
  }

  async read(model: string, progress: (done: number) => void): Promise<ReadAircraft> {
    const answer = await this.#ask({ model }, progress);
    if (!('aircraft' in answer)) throw new Error('The aircraft was not read.');
    return answer.aircraft;
  }

  /** Only its shape, without what the editor needs, in a tenth of the time. Null if another one was asked for before its turn. */
  async shape(model: string): Promise<ArrayBuffer | null> {
    const mine = (this.#wanted = {});
    await this.#shaping;
    if (this.#wanted !== mine) return null;
    const work = this.#ask({ bare: model });
    this.#shaping = work.catch(() => {});
    const answer = await work;
    if (!('shape' in answer)) throw new Error('The shape was not read.');
    return answer.shape;
  }

  async sizes(texturePacks: readonly File[]): Promise<Sizes> {
    const answer = await this.#ask({ texturePacks });
    if (!('sizes' in answer)) throw new Error('The textures were not read.');
    return answer.sizes;
  }

  /** The large maps, in strips from top to bottom, for each texture. */
  async large(model: string, maps: LargeMaps, progress: (done: number) => void, signal: AbortSignal): Promise<readonly (readonly Blob[])[]> {
    const answer = await this.#ask({ filesOf: model });
    if (!('files' in answer)) throw new Error('The aircraft was not found.');
    signal.throwIfAborted();
    const worker = new Worker(new URL('./large.worker', import.meta.url), { type: 'module' });
    return new Promise<readonly (readonly Blob[])[]>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason as Error), { once: true });
      worker.addEventListener('message', ({ data }: MessageEvent<LargeAnswer>) => {
        if ('done' in data) progress(data.done);
        else if ('strips' in data) resolve(data.strips);
        else reject(new Error(data.failure));
      });
      worker.addEventListener('error', (event) => reject(new Error(event.message || 'The large maps were not made.')));
      worker.postMessage({ ...answer.files, ...maps } satisfies AircraftFiles & LargeMaps);
    }).finally(() => worker.terminate());
  }

  #ask(request: Asked, progress: (done: number) => void = () => {}): Promise<GameAnswer> {
    return new Promise((end, fail) => {
      const id = ++this.#last;
      this.#jobs.set(id, { end, fail, progress });
      this.#start().postMessage({ id, ...request } satisfies GameRequest);
    });
  }

  #start(): Worker {
    if (this.#worker) return this.#worker;
    const worker = (this.#worker = new Worker(new URL('./game.worker', import.meta.url), { type: 'module' }));
    worker.addEventListener('message', ({ data }: MessageEvent<GameAnswer>) => {
      const job = this.#jobs.get(data.id);
      if ('done' in data) return job?.progress(data.done);
      this.#jobs.delete(data.id);
      if ('failure' in data) job?.fail(new Error(data.failure));
      else job?.end(data);
    });
    worker.addEventListener('error', (event) => {
      for (const { fail } of this.#jobs.values()) fail(new Error(event.message || 'The reader stopped.'));
      this.#jobs.clear();
    });
    return worker;
  }
}
