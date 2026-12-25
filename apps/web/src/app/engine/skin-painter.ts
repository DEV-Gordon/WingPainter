import { connectEngine, emptySheet, placeRows, type Brush, type EngineClient, type Outline, type OwnBrush, type Platform, type Project, type Wish } from '@wingpainter/engine';
import { contentOf, drawnIn, type Drawn, type Drawable } from './art';
import { PixelReader } from './pixels';
import { SheetReader } from './sheet-reader';
import { wornIn } from '../projects/worn-edits';

export interface Picture {
  /** Which texture of the aircraft it is, from 0. */
  readonly texture: number;
  readonly rgba: Uint8ClampedArray<ArrayBuffer>;
  readonly size: number;
}

/** A stroke that is being drawn, or that was finished and is not all on screen. */
interface Live {
  /** The project it began on. */
  readonly before: Project;
  readonly layer: string;
  readonly brush: Brush;
  /** The tip of the user that the brush names. The project may not have it yet. */
  readonly own: OwnBrush | null;
  begun: boolean;
  path: readonly number[];
  shown: readonly number[];
  pressure: readonly number[] | undefined;
  /** The project with the stroke in its layer. */
  after: Project | null;
}

/** A file to paint. `strips` are the addresses of its large map, from top to bottom; without them it is the usual one. */
export interface WantedSheet {
  readonly name: string;
  readonly map: string;
  readonly strips?: readonly string[] | undefined;
}

/** Side of the usual sheet, the one that `step.sheet` measures. */
const SHEET = 2048;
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
  readonly #skins = new SheetReader();
  readonly #ready: Promise<unknown>;
  /** The large sheets in the engine, or on their way. */
  readonly #sheets = new Map<string, Promise<void>>();
  /** What each picture in the engine was drawn from, by the id of its mark. */
  readonly #art = new Map<string, string>();
  /** The side of each map in the engine. */
  readonly #sides = new Map<string, number>();
  /** The skin that each map in the engine has below its paint, or is about to have. */
  readonly #worn = new Map<string, { readonly picture: string; readonly done: Promise<void> }>();
  /** The last panel lines given or taken away. It never fails. */
  #lines: Promise<unknown> = Promise.resolve();
  #sharpening = new AbortController();
  /** The last try to paint at full size. It never fails. */
  #sharper: Promise<void> = Promise.resolve();
  /** The last project that was painted at full size on screen. */
  #sharpened: Project | null = null;
  #next: Project | null = null;
  #busy = false;
  /** The last pictures at 1024, which strokes change as they grow. */
  readonly #previews: Picture[] = [];
  /** The oldest first. */
  #lives: Live[] = [];
  #drawing = false;
  /** The project that is on screen, or on its way. */
  #last: Project | null = null;
  /** One that strokes already left on screen: there is nothing to paint when it arrives. */
  #drawn: Project | null = null;
  #closed = false;

  constructor(
    private readonly platform: Platform,
    private readonly urlOf: (map: string) => string,
    private readonly artOf: (mark: Drawable) => Promise<Drawn | null>,
    /** The files of a skin that a project starts from, one for each texture. Null if it is not here. */
    private readonly wornOf: (picture: string) => Promise<readonly (Blob | null)[] | null>,
    /** With `changed`, only those texels are other than in the picture before. */
    private readonly show: (picture: Picture, changed?: Int32Array) => void,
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
    const drawn = project === this.#drawn;
    this.#drawn = null;
    if (drawn) return;
    this.#lives = [];
    this.#last = project;
    this.#sharpening.abort();
    this.#next = project;
    if (!this.#busy) void this.#paintNext();
  }

  /** Waits until the last project is on screen. */
  async settled(): Promise<void> {
    while (!this.#closed && (this.#busy || this.#next || this.#lives.length)) await new Promise((resolve) => setTimeout(resolve, 16));
  }

  /** Waits until the last project is on screen at full size, or as sharp as it is going to be. */
  async finished(): Promise<void> {
    for (;;) {
      await this.settled();
      const [last, sharper] = [this.#last, this.#sharper];
      await sharper;
      if (this.#closed || (last === this.#last && sharper === this.#sharper && !this.#busy && !this.#next && !this.#lives.length)) return;
    }
  }

  /** Begins a stroke on a layer. Until it ends, only what it changes is painted. */
  startStroke(project: Project, layer: string, brush: Brush, own: OwnBrush | null = null): void {
    if (project !== this.#last) {
      this.paint(project);
      this.#drawn = project;
    }
    this.#sharpening.abort();
    const path: readonly number[] = [];
    this.#lives.push({ before: project, layer, brush, own, begun: false, path, shown: path, pressure: undefined, after: null });
    void this.#draw();
  }

  /** The whole path so far, and its pressure if it has one. */
  moveStroke(path: readonly number[], pressure?: readonly number[]): void {
    const live = this.#lives.at(-1);
    if (!live || live.after) return;
    live.path = path;
    live.pressure = pressure;
    void this.#draw();
  }

  /** `project` is the one before with the stroke on top of its layer, exactly as it was drawn. */
  endStroke(project: Project): void {
    const live = this.#lives.at(-1);
    if (!live || live.after) return;
    live.after = this.#last = this.#drawn = project;
    void this.#draw();
  }

  cancelStroke(): void {
    const live = this.#lives.at(-1);
    if (live && !live.after) this.paint(live.before);
  }

  /** The paint under a point of the sheet of 2048. Null where there is none. */
  async colourAt(project: Project, texture: number, [column, row]: readonly [number, number]): Promise<string | null> {
    await this.#ready;
    const scale = (this.#previews[texture]?.size ?? 1024) / 2048;
    return this.#engine.colourAt(preview(texture), project, Math.floor(column * scale), Math.floor(row * scale));
  }

  /** Id of the shape of a layer that is under a point of the sheet of 2048, the one on top. */
  async shapeAt(project: Project, layer: string, texture: number, [column, row]: readonly [number, number]): Promise<string | null> {
    await this.#ready;
    const scale = (this.#previews[texture]?.size ?? 1024) / 2048;
    return this.#engine.shapeAt(preview(texture), project, layer, Math.floor(column * scale), Math.floor(row * scale));
  }

  /** Where the parts of the aircraft end. */
  async outline(): Promise<Outline | null> {
    await this.#ready;
    return this.#engine.outline(this.#textures.map((_, n) => preview(n)));
  }

  /** Where each thing lies on the skin. Null for what has nowhere to go. */
  async land(wishes: readonly Wish[]) {
    await this.#ready;
    return this.#engine.land(this.#textures.map((_, n) => preview(n)), wishes);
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
        await Promise.all([this.#setArt(project), this.#wear(project, this.#textures.map((_, n) => preview(n)))]);
        await this.#paintAll(project, preview, (picture) => (this.#previews[picture.texture] = picture));
        if (!this.#next && !this.#lives.length) void this.#sharpen(project);
      }
    } catch (error) {
      if (!this.#closed) this.fail(error);
    } finally {
      this.#busy = false;
      void this.#draw();
    }
  }

  /** Shows what strokes leave, one after another, once the project they are on is on screen. */
  async #draw(): Promise<void> {
    if (this.#drawing || this.#busy) return;
    this.#drawing = true;
    try {
      for (let live = this.#lives[0]; live && !this.#busy && !this.#closed; live = this.#lives[0]) {
        if (!live.begun) {
          live.begun = true;
          /* They are what the stroke changes: the sharp ones go away. */
          for (const picture of this.#previews) this.show(picture);
          await this.#engine.startStroke(live.own ? { ...live.before, brushes: [live.own] } : live.before, live.layer, live.brush);
        } else if (live.path !== live.shown) {
          const path = (live.shown = live.path);
          const { pressure } = live;
          const patches = await Promise.all(this.#textures.map((_, n) => this.#engine.drawStroke(preview(n), path, pressure)));
          if (this.#lives[0] !== live) continue;
          patches.forEach(({ texels, rgba }, n) => {
            const picture = this.#previews[n];
            if (!texels.length || !picture) return;
            /* Four bytes at a time. */
            const [to, from] = [new Uint32Array(picture.rgba.buffer), new Uint32Array(rgba.buffer)];
            for (let i = 0; i < texels.length; i++) to[texels[i]] = from[i];
            this.show(picture, texels);
          });
        } else if (live.after) {
          this.#lives.shift();
          if (!this.#lives.length) void this.#sharpen(live.after);
        } else break;
      }
    } catch (error) {
      if (!this.#closed) this.fail(error);
    } finally {
      this.#drawing = false;
    }
  }

  /** Paints the files of the game, one by one. Their maps may be of any variant. */
  async exportSheets(project: Project, wanted: readonly WantedSheet[], onProgress: (done: number) => void, signal: AbortSignal): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
    try {
      return await this.#export(project, wanted, onProgress, signal);
    } finally {
      /* The screen was still waiting for its own when the large ones needed the memory. */
      if (!this.#closed && this.#sharpening.signal.aborted && this.#last && this.#last !== this.#sharpened && !this.#busy && !this.#lives.length) void this.#sharpen(this.#last);
    }
  }

  async #export(project: Project, wanted: readonly WantedSheet[], onProgress: (done: number) => void, signal: AbortSignal): Promise<Map<string, Uint8Array<ArrayBuffer>>> {
    const sheets = new Map<string, Uint8Array<ArrayBuffer>>();
    await this.#ready;
    await this.#lines;
    await this.#setArt(project);
    for (const [n, { name, map, strips }] of wanted.entries()) {
      const progress = (done: number) => onProgress((n + done) / wanted.length);
      if (strips) {
        await this.makeRoom();
        sheets.set(name, await this.#exportLarge(project, map, strips, progress, signal));
        continue;
      }
      await unlessAborted(this.#openSheet(map), signal);
      await this.#wear(project, [map]);
      sheets.set(name, await this.#engine.exportSheet(map, project, progress, signal));
      /* Each one takes tens of megabytes. Only those on screen stay. */
      if (!this.#textures.some((t) => t.map === map)) {
        this.#sheets.delete(map);
        await this.#dropMap(map);
      }
    }
    return sheets;
  }

  /** Strip by strip: the whole map does not fit in memory. */
  async #exportLarge(project: Project, map: string, strips: readonly string[], onProgress: (done: number) => void, signal: AbortSignal): Promise<Uint8Array<ArrayBuffer>> {
    const { range, step } = this.platform;
    const worn = wornIn(project);
    const skin = worn && !worn.hidden ? (await this.wornOf(worn.picture))?.[this.#textureOf(map)] : null;
    let sheet: Uint8Array<ArrayBuffer> | undefined;
    for (const [n, address] of strips.entries()) {
      const { rgba, width: side, height } = await unlessAborted(this.#pixels.read(address), signal);
      const rows = side / strips.length;
      const firstRow = n * rows;
      const options = { metresPerTexel: (step.sheet * SHEET) / side, range, hasPanelLines: this.#textureOf(map) === 0 };
      const mapRow = Math.max(0, firstRow - 1);
      const picture = skin ? await unlessAborted(this.#skins.rows(skin, side, mapRow, height / 3), signal) : undefined;
      const strip = { rgba, width: side, height, mapRow, options, picture };
      const painted = await this.#engine.exportStrip(strip, firstRow, rows, project, (done) => onProgress((n + done) / strips.length), signal);
      placeRows((sheet ??= emptySheet(side)), side, firstRow, painted);
    }
    if (!sheet) throw new Error(`The large map ${map} is empty.`);
    return sheet;
  }

  /** Closes the usual sheets: with a large one they would take too much memory. They open again when the user goes on. */
  async makeRoom(): Promise<void> {
    this.#sharpening.abort();
    const open = [...this.#sheets];
    this.#sheets.clear();
    for (const [map, opening] of open) {
      await opening.catch(() => {});
      await this.#dropMap(map);
    }
  }

  dispose(): void {
    this.#closed = true;
    this.#sharpening.abort();
    this.#worker.terminate();
    this.#engine.dispose();
    this.#pixels.dispose();
    this.#skins.dispose();
  }

  /** The screen shows the first variant: they all share the shape. */
  get #textures() {
    return this.platform.variants[0].textures;
  }

  async #paintAll(project: Project, mapOf: (texture: number) => string, keep: (picture: Picture) => void, signal?: AbortSignal): Promise<void> {
    await Promise.all(
      this.#textures.map(async (_, texture) => {
        const rgba = await this.#engine.paint(mapOf(texture), project, signal);
        const picture = { texture, rgba, size: Math.sqrt(rgba.length / 4) };
        keep(picture);
        this.show(picture);
      }),
    );
  }

  #sharpen(project: Project): Promise<void> {
    return (this.#sharper = this.#paintSharp(project));
  }

  /** When the user stops, swaps the preview for the real sheet. Without it the skin still shows, only softer. */
  async #paintSharp(project: Project): Promise<void> {
    const { signal } = (this.#sharpening = new AbortController());
    await new Promise((resolve) => setTimeout(resolve, SETTLED));
    if (signal.aborted) return;
    try {
      await Promise.all(this.#textures.map(({ map }) => this.#openSheet(map)));
      await this.#wear(project, this.#textures.map(({ map }) => map));
      await this.#paintAll(project, (n) => this.#textures[n].map, () => {}, signal);
      this.#sharpened = project;
    } catch (error) {
      if (this.#closed || isAbort(error)) return;
      console.warn('The full sheet could not be painted.', error);
    }
  }

  #textureOf(map: string): number {
    return Math.max(...this.platform.variants.map((v) => v.textures.findIndex((t) => t.map === map)));
  }

  #openSheet(map: string): Promise<void> {
    let opening = this.#sheets.get(map);
    if (!opening) {
      opening = this.#addMap(map, this.#textureOf(map), this.platform.step.sheet);
      this.#sheets.set(map, opening);
      /* So that the next try downloads it again. */
      opening.catch(() => this.#sheets.delete(map));
    }
    return opening;
  }

  async #addMap(name: string, texture: number, metresPerTexel: number): Promise<void> {
    const { rgba, width, height } = await this.#pixels.read(this.urlOf(name));
    this.#sides.set(name, width);
    await this.#engine.addMap(name, rgba, width, height, { metresPerTexel, range: this.platform.range, hasPanelLines: texture === 0 });
  }

  async #dropMap(map: string): Promise<void> {
    this.#worn.delete(map);
    await this.#engine.dropMap(map);
  }

  /** Puts the skin that a project starts from on some maps, at their size. One that cannot be read is left out. */
  async #wear(project: Project, maps: readonly string[]): Promise<void> {
    const layer = wornIn(project);
    if (!layer || layer.hidden) return;
    const { picture } = layer;
    await Promise.all(
      maps.map((map) => {
        const had = this.#worn.get(map);
        if (had?.picture === picture) return had.done;
        const texture = Math.max(0, this.#textures.findIndex((_, n) => preview(n) === map), this.#textureOf(map));
        const give = async () => {
          await had?.done;
          let rgba = null;
          try {
            const file = (await this.wornOf(picture))?.[texture];
            const side = this.#sides.get(map)!;
            rgba = file ? await this.#skins.rows(file, side, 0, side) : null;
          } catch (error) {
            if (this.#closed) return;
            console.warn('The skin below could not be read.', error);
          }
          /* The map may have gone meanwhile. */
          if (this.#worn.get(map)?.done === done) await this.#engine.setPicture(map, rgba);
        };
        const done: Promise<void> = Promise.resolve().then(give);
        this.#worn.set(map, { picture, done });
        return done;
      }),
    );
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
