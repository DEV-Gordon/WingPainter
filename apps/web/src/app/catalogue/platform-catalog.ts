import { computed, inject, Injectable, signal, type Signal } from '@angular/core';
import type { Platform } from '@wingpainter/engine';
import { platformIdOf, platformOf, withSizes } from '../game/game-platform';
import { GameStore, type KeptAircraft } from '../game/game-store';
import { InstalledGame } from '../game/installed-game';
import { listAircraft, openCatalogue, type CatalogueFile, type ListedAircraft } from './catalogue';
import { StaticPlatforms } from './static-platforms';
import { say } from '../language/language';

/** Why an aircraft cannot be opened, and what to do. */
export class AircraftError extends Error {}

/** Where aircraft come from. The screens do not know whether it is the game, this browser or a file of the site. */
export abstract class PlatformCatalog {
  /** The whole catalogue, or what the user's game has once it is known. Empty until it is loaded. */
  abstract readonly aircraft: Signal<readonly ListedAircraft[]>;
  /** Why there is no list, or empty. */
  abstract readonly problem: Signal<string>;
  /** The aircraft that is being read from the game, and how much of it, from 0 to 1. */
  abstract readonly reading: Signal<{ readonly name: string; readonly done: number } | null>;
  /** Null if there is no such platform. An `AircraftError` if there is and it cannot be opened. */
  abstract platform(id: string): Promise<Platform | null>;
  /** The name of a platform, or of the aircraft of `variant` that wears it, also when it is not in the game. Null if nobody knows it. */
  abstract nameOf(id: string, variant?: string): string | null;
  /** Whether it opens without the game. */
  abstract isKept(id: string): boolean;
  /**
   * Its mesh, to look at it. It may come straight from the game, without what the editor works out. Null if there is
   * none, or if another one was asked for meanwhile. An `AircraftError` if it cannot be read.
   */
  abstract preview(id: string): Promise<ArrayBuffer | null>;
  abstract shape(id: string): Promise<ArrayBuffer>;
  /** Address of a map or a picture of a platform that is open. */
  abstract picture(id: string, name: string): string;
  /**
   * Addresses of the strips of the large maps of a platform that is open, from top to bottom, by the name of the map.
   * The first time they are made from the game. Null if they cannot be made now.
   */
  abstract large(id: string, maps: readonly string[], side: number, onProgress: (done: number) => void, signal: AbortSignal): Promise<ReadonlyMap<string, readonly string[]> | null>;
  /** Holds everything the editor can ask of a platform, so that it needs no network. */
  abstract keep(platform: Platform): Promise<void>;
  /** What had to be assumed about a platform that is open. */
  abstract doubts(id: string): readonly string[];
  /** The user knows about them. */
  abstract dropDoubts(id: string): void;
  /** What the aircraft read from the game take in this browser. */
  abstract keptSize(): Promise<{ readonly count: number; readonly bytes: number }>;
  /** Forgets them. The skins stay. */
  abstract dropKept(): Promise<void>;
}

/** Grows when the measuring gives other results, so that what was kept is read again when the game is there. */
const MADE = 4;

interface Held extends KeptAircraft {
  readonly addresses: ReadonlyMap<string, string>;
}

/** The aircraft of the user's game, and those that were read before. */
@Injectable()
export class GamePlatformCatalog extends PlatformCatalog {
  readonly #game = inject(InstalledGame);
  readonly #store = inject(GameStore);
  readonly #static = inject(StaticPlatforms);

  readonly #file = signal<CatalogueFile | null>(null);
  readonly #platforms = signal<readonly Platform[]>([]);
  readonly #kept = signal<ReadonlySet<string>>(new Set());
  readonly #problem = signal('');
  readonly #reading = signal<{ readonly name: string; readonly done: number } | null>(null);
  override readonly problem = this.#problem.asReadonly();
  override readonly reading = this.#reading.asReadonly();
  override readonly aircraft = computed(() => {
    const file = this.#file();
    return file ? listAircraft(file, this.#platforms(), { installed: this.#game.models(), kept: this.#kept() }) : [];
  });

  /** The aircraft opened since the page did. The addresses are of files on the disk of the browser, not in memory. */
  readonly #held = new Map<string, Held>();
  /** Those on their way. */
  readonly #coming = new Map<string, Promise<Held | null>>();
  readonly #ready: Promise<void>;

  constructor() {
    super();
    this.#ready = this.#start();
    this.#ready.catch((error: unknown) => {
      console.warn('No catalogue.', error);
      this.#problem.set(say('The list of aircraft could not be loaded. Check your connection and reload the page.'));
    });
  }

  async #start(): Promise<void> {
    const kept = this.#store.ids().catch((error: unknown) => {
      console.warn('The aircraft of before cannot be read.', error);
      return [];
    });
    const [file, platforms, ids] = await Promise.all([import('../../../../../data/catalog.json'), this.#static.all(), kept]);
    this.#platforms.set(platforms);
    this.#kept.set(new Set(ids));
    this.#file.set(openCatalogue(file.default));
  }

  override async platform(id: string): Promise<Platform | null> {
    await this.#ready;
    const held = await this.#hold(id);
    if (held) return held.platform;
    const old = this.#platforms().find((platform) => platform.id === id);
    if (old) return old;
    const name = this.#find(id)?.entry.aircraft.find(({ model }) => platformIdOf(model) === id)?.name;
    if (!name) return null;
    throw new AircraftError(say('The {} is read from your game. Go to the list of aircraft, find your War Thunder, and open it again.', name));
  }

  #hold(id: string): Promise<Held | null> {
    let coming = this.#coming.get(id);
    if (!coming) this.#coming.set(id, (coming = this.#bring(id).finally(() => this.#coming.delete(id))));
    return coming;
  }

  /** What was kept, or what the game has if it is newer. Null if there is neither. */
  async #bring(id: string): Promise<Held | null> {
    const before = this.#held.get(id) ?? (await this.#load(id));
    if (!before) await this.#game.settled();
    const found = this.#find(id);
    const stamp = found && this.#game.models()?.get(found.model);
    if (!found || !stamp || (before?.stamp === stamp && before.made === MADE)) return before && stamp ? this.#measure(before) : before;
    const name = found.entry.aircraft.find(({ model }) => model === found.model)!.name;
    this.#reading.set({ name, done: 0 });
    try {
      const read = await this.#game.read(found.model, (done) => this.#reading.set({ name, done }));
      const aircraft = { id, made: MADE, stamp, platform: withSizes(platformOf(found.entry, found.model, read), await this.#game.sizes()), doubts: read.measures.doubts, shape: read.shape, pictures: read.pictures };
      try {
        await this.#store.save(aircraft);
        this.#kept.update((ids) => new Set([...ids, id]));
      } catch (error) {
        console.warn('The aircraft is not kept: it will be read again.', error);
      }
      return this.#take(aircraft);
    } catch (error) {
      console.warn(`${found.model} was not read.`, error);
      if (before) return before;
      throw new AircraftError(say('The {} could not be read from your game. Let Steam or its launcher check the files of the game, then try again. The other aircraft still work.', name), { cause: error });
    } finally {
      this.#reading.set(null);
    }
  }

  async #load(id: string): Promise<Held | null> {
    try {
      const kept = await this.#store.load(id);
      return kept && this.#take(kept);
    } catch (error) {
      console.warn('The aircraft that was kept cannot be read.', error);
      return null;
    }
  }

  /** Puts the size of its textures on an aircraft that was kept before they were known. */
  async #measure(held: Held): Promise<Held> {
    const platform = withSizes(held.platform, await this.#game.sizes());
    if (platform === held.platform) return held;
    const sized = { ...held, platform };
    this.#held.set(held.id, sized);
    await this.#store.change(held.id, { platform }).catch((error: unknown) => console.warn('The sizes will be looked for again.', error));
    return sized;
  }

  override async large(id: string, maps: readonly string[], side: number, onProgress: (done: number) => void, signal: AbortSignal): Promise<ReadonlyMap<string, readonly string[]> | null> {
    const nameOf = (map: string, n: number) => `${map}-${side}-${n}`;
    const missing = maps.filter((map) => !this.#held.get(id)?.addresses.has(nameOf(map, 0)));
    if (missing.length) {
      const model = this.#find(id)?.model;
      const held = this.#held.get(id);
      if (!held || !model || this.#game.models()?.get(model) !== held.stamp) return null;
      let strips: readonly (readonly Blob[])[];
      try {
        const textures = missing.map((map) => Math.max(...held.platform.variants.map((variant) => variant.textures.findIndex((texture) => texture.map === map))));
        strips = await this.#game.large(model, { textures, side }, onProgress, signal);
      } catch (error) {
        signal.throwIfAborted();
        console.warn(`The large maps of ${model} were not made.`, error);
        return null;
      }
      const pictures = missing.flatMap((map, i) => strips[i].map((file, n) => ({ name: nameOf(map, n), file })));
      const now = this.#held.get(id) ?? held;
      const all = [...now.pictures, ...pictures];
      this.#held.set(id, { ...now, pictures: all, addresses: new Map([...now.addresses, ...pictures.map(({ name, file }) => [name, URL.createObjectURL(file)] as const)]) });
      await this.#store.change(id, { pictures: all }).catch((error: unknown) => console.warn('The large maps are not kept: they will be made again.', error));
    }
    const addresses = this.#held.get(id)?.addresses;
    const stripsOf = (map: string): string[] => {
      const list: string[] = [];
      for (let next = addresses?.get(nameOf(map, 0)); next; next = addresses?.get(nameOf(map, list.length))) list.push(next);
      return list;
    };
    return new Map(maps.map((map) => [map, stripsOf(map)]));
  }

  #take(aircraft: KeptAircraft): Held {
    const held = { ...aircraft, addresses: new Map(aircraft.pictures.map(({ name, file }) => [name, URL.createObjectURL(file)])) };
    this.#held.set(aircraft.id, held);
    return held;
  }

  /** The model of a platform, and its row in the catalogue. */
  #find(id: string) {
    for (const entry of this.#file()?.platforms ?? []) for (const { model } of entry.aircraft) if (platformIdOf(model) === id) return { entry, model };
    return null;
  }

  override nameOf(id: string, variant?: string): string | null {
    const all = this.#file()?.platforms.flatMap(({ aircraft }) => aircraft.filter(({ model }) => platformIdOf(model) === id)) ?? [];
    const { name } = all.find(({ file }) => platformIdOf(file) === variant) ?? all[0] ?? this.#platforms().find((platform) => platform.id === id) ?? {};
    return name ?? null;
  }

  override isKept(id: string): boolean {
    return this.#kept().has(id) || this.#platforms().some((platform) => platform.id === id);
  }

  override async preview(id: string): Promise<ArrayBuffer | null> {
    const kept = await this.#keptShape(id);
    if (kept) return kept;
    const found = this.#find(id);
    if (!found || !this.#game.models()?.has(found.model)) return null;
    try {
      return await this.#game.shape(found.model);
    } catch (error) {
      console.warn(`${found.model} was not read.`, error);
      throw new AircraftError(say('The {} could not be read from your game. Let Steam or its launcher check the files of the game, then try again.', this.nameOf(id)), { cause: error });
    }
  }

  async #keptShape(id: string): Promise<ArrayBuffer | null> {
    if (this.#kept().has(id) || this.#held.has(id)) return (this.#held.get(id) ?? (await this.#load(id)))?.shape.arrayBuffer() ?? null;
    return this.#platforms().some((platform) => platform.id === id) ? this.#static.shape(id) : null;
  }

  override async shape(id: string): Promise<ArrayBuffer> {
    return this.#held.get(id)?.shape.arrayBuffer() ?? this.#static.shape(id);
  }

  override picture(id: string, name: string): string {
    return this.#held.get(id)?.addresses.get(name) ?? this.#static.picture(id, name);
  }

  override async keep(platform: Platform): Promise<void> {
    if (!this.#held.has(platform.id)) await this.#static.keep(platform);
  }

  override doubts(id: string): readonly string[] {
    return this.#held.get(id)?.doubts ?? [];
  }

  override keptSize = (): Promise<{ count: number; bytes: number }> => this.#store.size();

  override async dropKept(): Promise<void> {
    await this.#store.clear();
    for (const { addresses } of this.#held.values()) for (const address of addresses.values()) URL.revokeObjectURL(address);
    this.#held.clear();
    this.#kept.set(new Set());
  }

  override dropDoubts(id: string): void {
    const held = this.#held.get(id);
    if (!held) return;
    this.#held.set(id, { ...held, doubts: [] });
    this.#store.dropDoubts(id).catch((error: unknown) => console.warn('The notice will come back.', error));
  }
}
