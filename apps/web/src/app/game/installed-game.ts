import { computed, inject, Injectable, signal } from '@angular/core';
import { GameReader, type LargeMaps, type ReadAircraft, type Sizes } from './game-reader';
import { GameStore } from './game-store';
import { findGame, FolderError, MATERIALS, placeOfEntry, placeOfFiles, placeOfHandle, type GamePlace, type Place } from './places';
import { say } from '../language/language';

/** `asleep`: its folder is known, and the browser has to ask for permission again. */
export type GameState = 'none' | 'asleep' | 'reading' | 'ready';

const UNREADABLE = 'The folder could not be read. Close the game if it is updating, then choose the folder again.';

/** The handle, if the folder can really be read with it. */
const readable = async (asked: Promise<FileSystemHandle | null>): Promise<FileSystemDirectoryHandle | null> => {
  try {
    const handle = await asked;
    if (!(handle instanceof FileSystemDirectoryHandle)) return null;
    await handle.values().next();
    return handle;
  } catch (error) {
    console.warn('The dropped folder has no handle.', error);
    return null;
  }
};

/** The game of the user, on their computer. It is only read. */
@Injectable({ providedIn: 'root' })
export class InstalledGame {
  readonly #store = inject(GameStore);
  readonly #reader = new GameReader();
  readonly #state = signal<GameState>('none');
  readonly #models = signal<ReadonlyMap<string, string> | null>(null);
  readonly #problem = signal('');
  readonly state = this.#state.asReadonly();
  /** The models that are there, or null while it is not known. */
  readonly models = this.#models.asReadonly();
  readonly problem = this.#problem.asReadonly();
  /** The window of the browser was closed without a folder. It does not say whether the browser refused one. */
  readonly #left = signal(false);
  readonly left = this.#left.asReadonly();
  readonly #partial = signal(false);
  /** Only the aircraft can be reached: neither `UserSkins` nor the size of the large textures. */
  readonly partial = computed(() => this.#state() === 'ready' && this.#partial());
  readonly #changes = signal(false);
  /** Whether the templates that the user makes from now on can be seen: the browser lets it look at the folder again. */
  readonly seesTemplates = computed(() => this.#state() === 'asleep' || (this.#state() === 'ready' && this.#changes()));
  /** Whether the browser can remember a folder. */
  readonly remembers = 'showDirectoryPicker' in window;

  #handle: FileSystemDirectoryHandle | null = null;
  #place: GamePlace | null = null;
  #sizes: Promise<Sizes> = Promise.resolve(new Map());
  /** The last look at a folder. It never fails. */
  #looking: Promise<unknown>;

  constructor() {
    this.#looking = this.#remember();
  }

  /** Waits until the folder that is being looked at has been read. */
  settled = (): Promise<unknown> => this.#looking;

  async #remember(): Promise<void> {
    try {
      if (!this.remembers) return;
      const handle = await this.#store.folder();
      if (!handle || this.#state() !== 'none') return;
      this.#handle = handle;
      if ((await handle.queryPermission?.({ mode: 'read' })) !== 'granted') return this.#state.set('asleep');
      await this.#look(placeOfHandle(handle));
    } catch (error) {
      console.warn('The folder of the game is not remembered.', error);
    }
  }

  /** Asks for permission to read the folder of the last visit. */
  async wake(): Promise<void> {
    const handle = this.#handle;
    if (!handle) return;
    this.#problem.set('');
    try {
      if ((await handle.requestPermission?.({ mode: 'read' })) !== 'granted') return;
    } catch (error) {
      console.warn('No permission.', error);
      return;
    }
    await (this.#looking = this.#look(placeOfHandle(handle)));
  }

  async find(): Promise<void> {
    this.#problem.set('');
    this.#left.set(false);
    let handle: FileSystemDirectoryHandle | undefined;
    try {
      handle = await window.showDirectoryPicker?.({ id: 'game', mode: 'read' });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) {
        console.warn('No folder.', error);
        this.#problem.set(say('The browser did not open that folder. Try one of these other ways.'));
      } else this.#left.set(true);
      return;
    }
    if (handle) await this.#keep(handle);
  }

  /** A folder that was dropped on the page. What was dropped can only be asked for in the event itself. */
  async drop({ items }: DataTransfer): Promise<void> {
    const item = [...items].find(({ kind }) => kind === 'file');
    const entry = item?.webkitGetAsEntry() ?? null;
    const asked = item?.getAsFileSystemHandle?.();
    this.#problem.set('');
    this.#left.set(false);
    if (!entry?.isDirectory) return this.#problem.set(say('That is not a folder. Drop the one called War Thunder.'));
    const handle = asked ? await readable(asked) : null;
    if (handle) await this.#keep(handle);
    else await (this.#looking = this.#look(placeOfEntry(entry as FileSystemDirectoryEntry), false));
  }

  /** Reads it, and remembers it if it is the game. */
  async #keep(handle: FileSystemDirectoryHandle): Promise<void> {
    if (!(await (this.#looking = this.#look(placeOfHandle(handle))))) return;
    this.#handle = handle;
    await this.#store.saveFolder(handle).catch((error: unknown) => console.warn('The folder is not remembered.', error));
  }

  async use(files: Iterable<File>): Promise<void> {
    this.#problem.set('');
    this.#left.set(false);
    await (this.#looking = this.#look(placeOfFiles(files), false));
  }

  /** The files of the plain chooser are those of that moment, so the folder never `changes`. */
  async #look(chosen: Place, changes = true): Promise<boolean> {
    const before = this.#state();
    this.#state.set('reading');
    try {
      const place = await findGame(chosen);
      const inside = await place.resources.folder('aircrafts');
      const packs = (await Promise.all([place.resources.files('.grp'), inside?.files('.grp') ?? []])).flat();
      const materials = await place.resources.file(MATERIALS);
      if (!materials) throw new FolderError(say(UNREADABLE));
      this.#models.set(await this.#reader.list(packs, materials));
      this.#place = place;
      this.#partial.set(!place.skins);
      this.#changes.set(changes && !!place.skins);
      this.#sizes = this.#readSizes(place);
      this.#state.set('ready');
      return true;
    } catch (error) {
      console.warn('The game was not read.', error);
      this.#problem.set(error instanceof FolderError ? error.message : UNREADABLE);
      this.#state.set(before === 'reading' ? 'none' : before);
      return false;
    }
  }

  /** Without the large textures, or if they cannot be read, every sheet is of the usual size. */
  async #readSizes({ textures }: GamePlace): Promise<Sizes> {
    try {
      const packs = (await textures?.files('.dxp.bin')) ?? [];
      return packs.length ? await this.#reader.sizes(packs) : new Map();
    } catch (error) {
      console.warn('The sizes of the textures are not known.', error);
      return new Map();
    }
  }

  /** The side of each texture in the game, by its name. Empty if it is not known. */
  sizes = (): Promise<Sizes> => this.#sizes;

  large(model: string, maps: LargeMaps, progress: (done: number) => void, signal: AbortSignal): Promise<readonly (readonly Blob[])[]> {
    return this.#reader.large(model, maps, progress, signal);
  }

  read(model: string, progress: (done: number) => void): Promise<ReadAircraft> {
    return this.#reader.read(model, progress);
  }

  /** Only its shape. Null if another one was asked for meanwhile. */
  shape(model: string): Promise<ArrayBuffer | null> {
    return this.#reader.shape(model);
  }

  /** The folders of `UserSkins`, as they are now. */
  async skins(): Promise<readonly Place[]> {
    try {
      return (await (await this.#place?.skins?.())?.folders()) ?? [];
    } catch (error) {
      console.warn('No skins.', error);
      return [];
    }
  }

  /** The relief that the game wrote for the template of an aircraft, if the user made it. */
  async relief(aircraft: string, name: string): Promise<File | null> {
    await this.#looking;
    try {
      const template = await (await this.#place?.skins?.())?.folder(`template_${aircraft}`);
      return (await template?.file(name)) ?? null;
    } catch (error) {
      console.warn('No template.', error);
      return null;
    }
  }
}
