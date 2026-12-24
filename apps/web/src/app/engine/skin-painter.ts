import { connectEngine, type EngineClient, type Platform, type Project } from '@wingpainter/engine';
import { contentOf, drawnIn, type Drawn, type Drawable } from './art';
import { PixelReader } from './pixels';

export interface Picture {
  /** Which texture of the aircraft it is, from 0. */
  readonly texture: number;
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
  readonly size: number;
}

/** How long nothing must change before painting at full size. */
const SETTLED = 500;

const preview = (texture: number) => (texture ? `texture-${texture + 1}` : 'texture');
const isAbort = (error: unknown) => error instanceof Error && error.name === 'AbortError';

/** Stops waiting for a download when the user cancels. The download goes on, for the next try. */
const unlessAborted = <T>(work: Promise<T>, signal: AbortSignal): Promise<T> =>
  new Promise((resolve, reject) => {
    signal.throwIfAborted();
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    work.then(resolve, reject);
  });

/** Paints the open skin in a worker: at 1024 at once, and at 2048 when the user stops. */
export class SkinPainter {
  readonly #worker = new Worker(new URL('./engine.worker', import.meta.url), { type: 'module' });
  readonly #engine: EngineClient;
  readonly #pixels = new PixelReader();
  readonly #ready: Promise<unknown>;
  /** The large sheets in the engine, or on their way. */
  readonly #sheets = new Map<string, Promise<void>>();
  /** What each picture in the engine was drawn from, by the id of its mark. */
  readonly #art = new Map<string, string>();
  /** The last panel lines given or taken away. It never fails. */
  #lines: Promise<unknown> = Promise.resolve();
  #sharpening = new AbortController();
  #next: Project | null = null;
  #busy = false;
  #closed = false;

  constructor(
    private readonly platform: Platform,
    private readonly urlOf: (map: string) => string,
    private readonly artOf: (mark: Drawable) => Promise<Drawn | null>,
    private readonly show: (picture: Picture) => void,
    private readonly fail: (error: unknown) => void,
  ) {
    this.#engine = connectEngine({
      send: (message, transfer = []) => this.#worker.postMessage(message, transfer),
      listen: (receive) => this.#worker.addEventListener('message', (event) => receive(event.data)),
    });
    this.#worker.addEventListener('error', (event) => this.fail(new Error(event.message || 'The painter stopped.')));
    this.#ready = this.#engine.openPlatform(platform).then(() => Promise.all(this.#textures.map((_, n) => this.#addMap(preview(n), n, platform.step.texture))));
    /* Every paint reports it; without this, a failure before the first one would go unhandled. */
    this.#ready.catch(() => {});
  }

  /**
   * Shows a project as soon as it can. While one is being painted only the last one waits: the ones in between are
   * skipped, so dragging a slider always shows something.
   */
  paint(project: Project): void {
    this.#sharpening.abort();
    this.#next = project;
    if (!this.#busy) void this.#paintNext();
  }

  /**
   * Reads the relief file of the game, or forgets it with null. Whatever is painted later has it. Fails with a
   * `PanelLinesError`, and then the lines there were stay.
   */
  setPanelLines(tga: ArrayBuffer | null): Promise<void> {
    const work = this.#ready.then(() => (tga ? this.#engine.readPanelLines(tga, preview(0)) : this.#engine.dropPanelLines()));
    this.#lines = Promise.all([this.#lines, work.catch(() => {})]);
    return work;
  }

  async #paintNext(): Promise<void> {
    this.#busy = true;
    try {
      await this.#ready;
      while (this.#next) {
        const project = this.#next;
        this.#next = null;
        await this.#lines;
        await this.#setArt(project);
        await this.#paintAll(project, preview);
        if (!this.#next) void this.#sharpen(project);
      }
    } catch (error) {
      if (!this.#closed) this.fail(error);
    } finally {
      this.#busy = false;
    }
  }

  /** Paints the files of the game, one by one. `maps` are names of sheets of any variant. */
  async exportSheets(project: Project, maps: readonly string[], onProgress: (done: number) => void, signal: AbortSignal): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
    const sheets = new Map<string, Uint8Array<ArrayBuffer>>();
    await this.#ready;
    await this.#lines;
    await this.#setArt(project);
    for (const [n, map] of maps.entries()) {
      await unlessAborted(this.#openSheet(map), signal);
      sheets.set(map, await this.#engine.exportSheet(map, project, (done) => onProgress((n + done) / maps.length), signal));
      /* Each one takes tens of megabytes. Only those on screen stay. */
      if (!this.#textures.some((t) => t.map === map)) {
        this.#sheets.delete(map);
        await this.#engine.dropMap(map);
      }
    }
    return sheets;
  }

  dispose(): void {
    this.#closed = true;
    this.#sharpening.abort();
    this.#worker.terminate();
    this.#engine.dispose();
    this.#pixels.dispose();
  }

  /** The screen shows the first variant: they all share the shape. */
  get #textures() {
    return this.platform.variants[0].textures;
  }

  async #paintAll(project: Project, mapOf: (texture: number) => string, signal?: AbortSignal): Promise<void> {
    await Promise.all(
      this.#textures.map(async (_, texture) => {
        const rgba = await this.#engine.paint(mapOf(texture), project, signal);
        this.show({ texture, rgba, size: Math.sqrt(rgba.length / 4) });
      }),
    );
  }

  /** When the user stops, swaps the preview for the real sheet. Without it the skin still shows, only softer. */
  async #sharpen(project: Project): Promise<void> {
    const { signal } = (this.#sharpening = new AbortController());
    await new Promise((resolve) => setTimeout(resolve, SETTLED));
    if (signal.aborted) return;
    try {
      await Promise.all(this.#textures.map(({ map }) => this.#openSheet(map)));
      await this.#paintAll(project, (n) => this.#textures[n].map, signal);
    } catch (error) {
      if (this.#closed || isAbort(error)) return;
      console.warn('The full sheet could not be painted.', error);
    }
  }

  #openSheet(map: string): Promise<void> {
    let opening = this.#sheets.get(map);
    if (!opening) {
      const texture = Math.max(...this.platform.variants.map((v) => v.textures.findIndex((t) => t.map === map)));
      opening = this.#addMap(map, texture, this.platform.step.sheet);
      this.#sheets.set(map, opening);
      /* So that the next try downloads it again. */
      opening.catch(() => this.#sheets.delete(map));
    }
    return opening;
  }

  async #addMap(name: string, texture: number, metresPerTexel: number): Promise<void> {
    const { rgba, width, height } = await this.#pixels.read(this.urlOf(name));
    await this.#engine.addMap(name, rgba, width, height, { metresPerTexel, range: this.platform.range, hasPanelLines: texture === 0 });
  }

  /** Hands over the numbers, images and texts that changed. */
  async #setArt(project: Project): Promise<void> {
    const marks = drawnIn(project);
    await Promise.all(
      marks.map(async (mark) => {
        const content = contentOf(mark);
        if (this.#art.get(mark.id) === content) return;
        const drawn = await this.artOf(mark);
        this.#art.set(mark.id, content);
        if (!drawn) return this.#engine.setArt(mark.id, null);
        const { canvas, sizeInPixels } = drawn;
        const { width, height } = canvas;
        return this.#engine.setArt(mark.id, { width, height, sizeInPixels, rgba: canvas.getContext('2d')!.getImageData(0, 0, width, height).data });
      }),
    );
    for (const id of [...this.#art.keys()].filter((id) => !marks.some((mark) => mark.id === id))) {
      this.#art.delete(id);
      await this.#engine.setArt(id, null);
    }
  }
}
