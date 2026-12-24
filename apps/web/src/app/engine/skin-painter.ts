import { connectEngine, type EngineClient, type NumbersLayer, type Platform, type Project } from '@wingpainter/engine';
import { drawLettering } from './lettering';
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

/** Paints the open skin in a worker: at 1024 at once, and at 2048 when the user stops. */
export class SkinPainter {
  readonly #worker = new Worker(new URL('./engine.worker', import.meta.url), { type: 'module' });
  readonly #engine: EngineClient;
  readonly #pixels = new PixelReader();
  readonly #ready: Promise<unknown>;
  #full: Promise<unknown> | null = null;
  #letters = '';
  #sharpening = new AbortController();
  #next: Project | null = null;
  #busy = false;
  #closed = false;

  constructor(
    private readonly platform: Platform,
    private readonly urlOf: (map: string) => string,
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

  async #paintNext(): Promise<void> {
    this.#busy = true;
    try {
      await this.#ready;
      while (this.#next) {
        const project = this.#next;
        this.#next = null;
        await this.#setLetters(project);
        await this.#paintAll(project, preview);
        if (!this.#next) void this.#sharpen(project);
      }
    } catch (error) {
      if (!this.#closed) this.fail(error);
    } finally {
      this.#busy = false;
    }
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
      this.#full ??= Promise.all(this.#textures.map(({ map }, n) => this.#addMap(map, n, this.platform.step.sheet)));
      await this.#full;
      await this.#paintAll(project, (n) => this.#textures[n].map, signal);
    } catch (error) {
      if (this.#closed || isAbort(error)) return;
      this.#full = null;
      console.warn('The full sheet could not be painted.', error);
    }
  }

  async #addMap(name: string, texture: number, metresPerTexel: number): Promise<void> {
    const { rgba, width, height } = await this.#pixels.read(this.urlOf(name));
    await this.#engine.addMap(name, rgba, width, height, { metresPerTexel, range: this.platform.range, hasPanelLines: texture === 0 });
  }

  async #setLetters(project: Project): Promise<void> {
    const layer = project.layers.find((l): l is NumbersLayer => l.kind === 'numbers');
    if (!layer) return;
    const { id, text, font, ink, edge, outline } = layer;
    const key = JSON.stringify([id, text, font, ink, edge, outline]);
    if (key === this.#letters) return;
    const art = await drawLettering(text, layer);
    this.#letters = key;
    await this.#engine.setArt(id, art);
  }
}
