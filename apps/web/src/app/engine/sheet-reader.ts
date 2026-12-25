type Asked = { readonly look: number } | { readonly side: number; readonly first: number; readonly count: number };
export type SheetRequest = { readonly id: number; readonly key: number; readonly file: Blob } & Asked;
export interface SheetLook {
  /** Of the sheet, in pixels. */
  readonly side: number;
  /** Small and square, RGBA. */
  readonly picture: Uint8ClampedArray<ArrayBuffer>;
}
export type SheetAnswer = { readonly id: number } & (SheetLook | { readonly rgba: Uint8ClampedArray<ArrayBuffer> } | { readonly failure: string; readonly known: boolean });

/** Why a sheet cannot be used, in words for the user. */
export class SheetFileError extends Error {}

/** Side of the small pictures. */
export const SMALL = 64;

const keys = new WeakMap<Blob, number>();
let lastKey = 0;
const keyOf = (file: Blob): number => {
  const key = keys.get(file) ?? ++lastKey;
  keys.set(file, key);
  return key;
};

/** Reads the sheets of skins in a worker of its own, which starts with the first one. */
export class SheetReader {
  #worker: Worker | null = null;
  readonly #waiting = new Map<number, { resolve: (answer: SheetAnswer) => void; reject: (error: Error) => void }>();
  #last = 0;

  /** Fails with a `SheetFileError` if it cannot be used. */
  async look(file: Blob): Promise<SheetLook> {
    const answer = await this.#ask(file, { look: SMALL });
    if (!('picture' in answer)) throw new Error('The sheet was not read.');
    return answer;
  }

  /** Some rows of it, as if it had this side. */
  async rows(file: Blob, side: number, first: number, count: number): Promise<Uint8ClampedArray<ArrayBuffer>> {
    const answer = await this.#ask(file, { side, first, count });
    if (!('rgba' in answer)) throw new Error('The sheet was not read.');
    return answer.rgba;
  }

  async #ask(file: Blob, asked: Asked): Promise<SheetAnswer> {
    const answer = await new Promise<SheetAnswer>((resolve, reject) => {
      const id = ++this.#last;
      this.#waiting.set(id, { resolve, reject });
      this.#start().postMessage({ id, key: keyOf(file), file, ...asked } satisfies SheetRequest);
    });
    if ('failure' in answer) throw answer.known ? new SheetFileError(answer.failure) : new Error(answer.failure);
    return answer;
  }

  #start(): Worker {
    if (this.#worker) return this.#worker;
    const worker = (this.#worker = new Worker(new URL('./sheets.worker', import.meta.url), { type: 'module' }));
    worker.addEventListener('message', ({ data }: MessageEvent<SheetAnswer>) => {
      this.#waiting.get(data.id)?.resolve(data);
      this.#waiting.delete(data.id);
    });
    worker.addEventListener('error', (event) => this.#stop(new Error(event.message || 'The reader of skins stopped.')));
    return worker;
  }

  #stop(error: Error): void {
    this.#worker?.terminate();
    this.#worker = null;
    for (const { reject } of this.#waiting.values()) reject(error);
    this.#waiting.clear();
  }

  dispose(): void {
    this.#stop(new DOMException('Closed.', 'AbortError'));
  }
}
