export interface Pixels {
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
  readonly width: number;
  readonly height: number;
}

type Answer = { readonly id: number } & (Pixels | { readonly failure: string });

/** Reads pictures in a worker of its own. */
export class PixelReader {
  readonly #worker = new Worker(new URL('./pixels.worker', import.meta.url), { type: 'module' });
  readonly #waiting = new Map<number, { resolve: (pixels: Pixels) => void; reject: (error: Error) => void }>();
  #last = 0;

  constructor() {
    this.#worker.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
      const job = this.#waiting.get(data.id);
      this.#waiting.delete(data.id);
      if ('failure' in data) job?.reject(new Error(data.failure));
      else job?.resolve(data);
    });
  }

  read(url: string): Promise<Pixels> {
    return new Promise((resolve, reject) => {
      const id = ++this.#last;
      this.#waiting.set(id, { resolve, reject });
      this.#worker.postMessage({ id, url });
    });
  }

  dispose(): void {
    this.#worker.terminate();
    for (const { reject } of this.#waiting.values()) reject(new DOMException('Closed.', 'AbortError'));
    this.#waiting.clear();
  }
}
