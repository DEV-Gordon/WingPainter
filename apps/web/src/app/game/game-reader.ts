import type { Measures } from '@wingpainter/game-files';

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

export type GameRequest = { readonly id: number } & ({ readonly packs: readonly File[]; readonly materials: File } | { readonly model: string });
/** The models that are there, and a text for each that changes when the game changes it. */
type Models = ReadonlyMap<string, string>;
export type GameAnswer = { readonly id: number } & ({ readonly models: Models } | { readonly done: number } | { readonly aircraft: ReadAircraft } | { readonly failure: string });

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

  #ask(request: { readonly packs: readonly File[]; readonly materials: File } | { readonly model: string }, progress: (done: number) => void = () => {}): Promise<GameAnswer> {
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
