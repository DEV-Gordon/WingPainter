import { computed, DestroyRef, effect, inject, Injectable, signal } from '@angular/core';
import type { Platform } from '@wingpainter/engine';
import { PlatformCatalog } from '../catalogue/platform-catalog';
import { SheetFileError, SheetReader } from '../engine/sheet-reader';
import { InstalledGame } from '../game/installed-game';
import { ProjectStore, type WornRow } from '../projects/project-store';
import { isCovered, wearSkin, wornIn } from '../projects/worn-edits';
import { looseSkin, skinIn, type FoundSkin } from './found-skins';
import { OpenSkin } from './open-skin';
import { say } from '../language/language';

const NOTICE = 'wingpainter-authors';

/** A skin of the user's `UserSkins` that fits the open aircraft. */
export interface Offer {
  readonly skin: FoundSkin;
  readonly picture: Uint8ClampedArray<ArrayBuffer> | null;
  /** The side of its sheet, or why it cannot be used. */
  readonly note: string;
}

const wasAccepted = (): boolean => {
  try {
    return localStorage.getItem(NOTICE) === 'yes';
  } catch {
    return false;
  }
};

const sizeOf = (row: WornRow) => row.sheets.reduce((sum, sheet) => sum + (sheet?.size ?? 0), 0);

/** The skin that the open one starts from. Only the painter and the storage of this browser ever see it. */
@Injectable()
export class WornSkin {
  readonly #store = inject(ProjectStore);
  readonly #game = inject(InstalledGame);
  readonly #catalog = inject(PlatformCatalog);
  readonly #skin = inject(OpenSkin);
  readonly #reader = new SheetReader();
  /** Those that the browser would not keep. They last for this visit. */
  readonly #unkept = new Map<string, WornRow>();

  readonly #accepted = signal(wasAccepted());
  /** The user has read whose these skins are. */
  readonly accepted = this.#accepted.asReadonly();
  readonly #problem = signal('');
  readonly problem = this.#problem.asReadonly();
  readonly #busy = signal(false);
  readonly busy = this.#busy.asReadonly();

  readonly layer = computed(() => {
    const project = this.#skin.project();
    return project && wornIn(project);
  });
  readonly #id = computed(() => this.layer()?.picture ?? '');
  readonly #held = signal<{ readonly id: string; readonly bytes: number; readonly whole: boolean; readonly picture: Uint8ClampedArray<ArrayBuffer> | null } | null>(null);
  /** Of the one in use. Null while it is looked for. */
  readonly held = computed(() => (this.#held()?.id === this.#id() ? this.#held() : null));
  /** The project has a skin, and its picture is not in this browser. */
  readonly missing = computed(() => !!this.#id() && this.held()?.bytes === 0);

  /** Nothing of the base shows. */
  readonly covers = computed(() => {
    const layer = this.layer();
    return !!layer && !layer.hidden && (layer.opacity ?? 100) === 100 && !!this.held()?.whole;
  });

  /** The skin for which the camouflage had to let it show. */
  readonly #let = signal('');
  readonly letShow = computed(() => !!this.#id() && this.#let() === this.#id());

  constructor() {
    inject(DestroyRef).onDestroy(() => this.#reader.dispose());
    effect((onCleanup) => {
      const id = this.#id();
      let current = true;
      onCleanup(() => (current = false));
      if (id) void this.#look(id).then((held) => current && this.#held.set(held));
    });
  }

  accept(): void {
    this.#accepted.set(true);
    try {
      localStorage.setItem(NOTICE, 'yes');
    } catch {
      /* Storage is blocked: it will ask on the next visit. */
    }
  }

  forgetProblem(): void {
    this.#problem.set('');
  }

  /** The files of a skin, one for each texture. Null if it is not here. */
  readonly sheetsOf = async (id: string): Promise<readonly (Blob | null)[] | null> => (await this.#row(id))?.sheets ?? null;

  async #row(id: string): Promise<WornRow | null> {
    try {
      return this.#unkept.get(id) ?? (await this.#store.loadWorn(id));
    } catch (error) {
      console.warn('The skin that was kept cannot be read.', error);
      return null;
    }
  }

  async #look(id: string) {
    const row = await this.#row(id);
    const sheet = row?.sheets.find((each) => each !== null);
    if (!row || !sheet) return { id, bytes: 0, whole: false, picture: null };
    const picture = await this.#reader.look(sheet).then(
      (look) => look.picture,
      () => null,
    );
    return { id, bytes: sizeOf(row), whole: row.sheets.every((each) => each !== null), picture };
  }

  /** What `UserSkins` has for an aircraft: the templates first. */
  async offers(platform: Platform): Promise<readonly Offer[]> {
    const folders = await this.#game.skins();
    const found = await Promise.all(
      folders.map(async (folder): Promise<Offer | null> => {
        try {
          const search = await skinIn(folder.name, await folder.files(), platform);
          if ('lost' in search) return { skin: { name: folder.name, sheets: [] }, picture: null, note: say('{} is not in its folder', search.lost) };
          if (!('skin' in search)) return null;
          try {
            const { side, picture } = await this.#reader.look(search.skin.sheets.find((sheet) => sheet !== null)!);
            return { skin: search.skin, picture, note: `${side} × ${side}` };
          } catch (error) {
            if (!(error instanceof SheetFileError)) throw error;
            return { skin: search.skin, picture: null, note: say('It cannot be read') };
          }
        } catch (error) {
          console.warn(`${folder.name} was not read.`, error);
          return null;
        }
      }),
    );
    const isTemplate = ({ skin }: Offer) => (/^template_/i.test(skin.name) ? 0 : 1);
    return found.filter((offer) => offer !== null).sort((a, b) => isTemplate(a) - isTemplate(b) || a.skin.name.localeCompare(b.skin.name));
  }

  /** Puts files that the user chose by hand: a folder, or its files. Says whether it did. */
  async bring(files: readonly File[], platform: Platform): Promise<boolean> {
    if (!files.length || this.#busy()) return false;
    this.#problem.set('');
    /* The folder of all the skins may have been chosen. */
    const folders = new Map<string, File[]>();
    for (const file of files) {
      const path = file.webkitRelativePath.split('/').slice(0, -1).join('/');
      folders.set(path, [...(folders.get(path) ?? []), file]);
    }
    const found: FoundSkin[] = [];
    let why = '';
    for (const [path, inside] of folders) {
      const blk = inside.find(({ name }) => /\.blk$/i.test(name));
      if (!blk) continue;
      const name = path.split('/').at(-1) || blk.name.replace(/\.blk$/i, '');
      const search = await skinIn(name, inside, platform);
      if ('skin' in search) found.push(search.skin);
      else if ('lost' in search) why ||= say('{} is not complete: {} is missing.', name, search.lost);
      else if (search.not === 'this aircraft') why ||= say('{} is for another aircraft, not for the {}.', name, platform.name);
      else why ||= say('{} does not say what the skin changes. Choose the folder of another skin.', blk.name);
    }
    if (found.length > 1) return this.#fail(say('There are {} skins for the {} in that folder. Choose the folder of one of them.', found.length, platform.name));
    if (found.length) return this.wear(found[0]);
    if (why) return this.#fail(why);
    const sheets = files.filter(({ name }) => /\.(tga|dds)$/i.test(name));
    if (files[0].webkitRelativePath) return this.#fail(say('There is no skin in that folder. Choose the one that holds its .blk and its .tga, inside UserSkins.'));
    if (sheets.length !== 1) return this.#fail(sheets.length ? say('Choose only the .tga with the paint, or all the files of the skin with its .blk.') : say('{} is not a skin. Choose its .tga.', files[0].name));
    const loose = looseSkin(sheets[0], platform, this.#others());
    if (loose === 'relief') return this.#fail(say('{} is the relief of a skin. Its paint is the one without _n.', sheets[0].name));
    if (loose === 'another aircraft') return this.#fail(say('{} is for another aircraft, not for the {}.', sheets[0].name, platform.name));
    return this.wear(loose);
  }

  /** The aircraft of the game, by the names that their files have. */
  #others(): ReadonlySet<string> {
    return new Set([...this.#catalog.aircraft().map(({ file }) => file), ...(this.#game.models()?.keys() ?? [])]);
  }

  #fail(why: string): false {
    this.#problem.set(why);
    return false;
  }

  /** Puts a skin under everything else. If it cannot be read, says why and changes nothing. */
  async wear({ name, sheets }: FoundSkin): Promise<boolean> {
    const before = this.#skin.project();
    if (!before || this.#busy()) return false;
    this.#problem.set('');
    this.#busy.set(true);
    try {
      if (!sheets.length) return this.#fail(say('{} is not complete: its .tga is missing.', name));
      for (const sheet of sheets) if (sheet) await this.#reader.look(sheet);
      const row: WornRow = { id: crypto.randomUUID(), name, sheets };
      let kept = true;
      try {
        await this.#store.saveWorn(row);
      } catch (error) {
        console.warn('The skin was not kept.', error);
        this.#unkept.set(row.id, row);
        kept = false;
      }
      if (this.#skin.project()?.id !== before.id) {
        if (kept) await this.#store.dropWorn([row.id]);
        return false;
      }
      if (isCovered(this.#skin.project()!)) this.#let.set(row.id);
      this.#skin.edit(wearSkin(name, row.id), true);
      this.#skin.selected.set('skin');
      if (!kept) this.#fail(say('This browser has no room to keep the skin. It works now, but you will have to bring it again next time.'));
      return true;
    } catch (error) {
      console.warn(`${name} was not used.`, error);
      return this.#fail(error instanceof SheetFileError ? `${name}: ${say(error.message)}` : say('{} could not be read. Try again.', name));
    } finally {
      this.#busy.set(false);
    }
  }
}
