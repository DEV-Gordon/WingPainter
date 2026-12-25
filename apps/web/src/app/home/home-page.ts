import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, type ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { canPaint, countriesOf, findModels, fits, NO_FILTERS, RANKS, roman, stateOf, summaryOf, type Category, type Filters, type Model, type ModelAircraft, type Order } from '../catalogue/catalogue';
import { AircraftError, PlatformCatalog } from '../catalogue/platform-catalog';
import { FindGame } from '../game/find-game';
import { KeptAircraftRow } from '../game/kept-aircraft';
import { InstalledGame } from '../game/installed-game';
import { KeepFocus } from '../look/keep-focus';
import { LookButton } from '../look/look-button';
import { UNREADABLE } from '../projects/project-file-error';
import { ProjectFiles } from '../projects/project-files';
import { imagesOf, ProjectStore, type SavedSkin } from '../projects/project-store';
import { TakenSkin } from '../projects/taken-skin';
import { AircraftView } from '../viewer/aircraft-view';

/** Drawings of some aircraft, for when their shape is not there. */
const DRAWINGS: Readonly<Record<string, string>> = { 'A-10': 'img/a10.webp', 'F-15A, C and J': 'img/f15.webp' };
const FIRST = 'Su-25';
/** Our own Su-25, painted. It is on the site; see `own-models/source/cover.js`. */
const COVER = 'cover/su-25.glb';
const CATEGORIES: readonly { readonly id: Category | ''; readonly name: string }[] = [
  { id: '', name: 'All' },
  { id: 'fighter', name: 'Fighters' },
  { id: 'attacker', name: 'Attackers' },
  { id: 'bomber', name: 'Bombers' },
];

@Component({
  selector: 'wp-home-page',
  imports: [RouterLink, FindGame, KeptAircraftRow, KeepFocus, LookButton, AircraftView],
  host: { '(document:keydown.escape)': 'keepIt(); cancel()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage {
  readonly #catalog = inject(PlatformCatalog);
  readonly #store = inject(ProjectStore);
  readonly #files = inject(ProjectFiles);
  readonly #router = inject(Router);

  readonly #taken = inject(TakenSkin);

  /** The skin that is going to another aircraft, if that is what the list is for. */
  protected readonly taken = this.#taken.skin;
  /** The aircraft it goes to, when its own skin is in the way. */
  protected readonly inTheWay = signal<{ readonly aircraft: ModelAircraft; readonly skin: SavedSkin; readonly note: string } | null>(null);
  /** Name of the aircraft that is being opened for it. */
  protected readonly going = signal('');
  protected readonly notTaken = signal('');
  protected readonly reading = computed(() => {
    const reading = this.#catalog.reading();
    return reading ? `Reading the ${reading.name} from your game` : `Opening the ${this.going()}`;
  });
  protected readonly read = computed(() => Math.round((this.#catalog.reading()?.done ?? 0) * 100));
  /** What had the focus before the question. */
  #before: Element | null = null;

  protected readonly game = inject(InstalledGame);
  protected readonly models = this.#catalog.models;
  protected readonly problem = this.#catalog.problem;
  protected readonly fileProblem = signal('');
  protected readonly opening = signal(false);
  protected readonly filters = signal<Filters>(NO_FILTERS);
  protected readonly chosen = signal(FIRST);
  /** File of the aircraft that was picked among those of the model. */
  readonly #picked = signal('');
  readonly #savedRead: Promise<void>;
  /** The newest skin of each platform. */
  protected readonly saved = signal<ReadonlyMap<string, SavedSkin>>(new Map());
  protected readonly asking = signal(false);
  protected readonly notDeleted = signal(false);
  protected readonly shape = signal<ArrayBuffer | null>(null);
  /** What turns on the first screen until there is a game. */
  protected readonly cover = signal<ArrayBuffer | null>(null);
  protected readonly turning = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  protected readonly found = computed(() => findModels(this.models(), this.filters()));
  /** The game may not have the one that was chosen. */
  protected readonly now = computed(() => this.models().find((m) => m.name === this.chosen()) ?? this.found()[0]?.model ?? null);
  /** The aircraft to paint: the picked one, or the one with the newest skin, or the first that can be. */
  protected readonly aircraft = computed(() => {
    const all = this.now()?.aircraft.filter(({ paintedOn }) => paintedOn) ?? [];
    const when = (a: ModelAircraft) => this.saved().get(a.paintedOn ?? '')?.updated ?? 0;
    return all.find(({ file }) => file === this.#picked()) ?? all.reduce<ModelAircraft | null>((best, a) => (!best || when(a) > when(best) ? a : best), null);
  });
  protected readonly target = computed(() => this.aircraft()?.paintedOn ?? null);
  /** Whether the aircraft of the model are painted apart. */
  protected readonly isChoice = computed(() => new Set(this.now()?.aircraft.map(({ paintedOn }) => paintedOn)).size > 1);
  protected readonly count = computed(() => {
    const models = this.found().length;
    return `${models} ${models === 1 ? 'model' : 'models'}, ${this.found().reduce((sum, f) => sum + f.matches.length, 0)} aircraft`;
  });
  protected readonly about = computed(() => {
    const model = this.now();
    if (!model) return '';
    const kind = { fighter: 'Fighter', attacker: 'Attacker', bomber: 'Bomber' }[model.category];
    return [model.platform?.kind ?? kind, ...countriesOf([model])].join(', ');
  });
  protected readonly facts = computed(() => {
    const model = this.now();
    if (!model) return [];
    const { span, length } = model.platform ?? {};
    return [...(span ? [{ what: 'Span', is: span }] : []), ...(length ? [{ what: 'Length', is: length }] : []), { what: 'Aircraft', is: String(model.aircraft.length) }];
  });
  protected readonly skin = computed(() => this.saved().get(this.target() ?? '') ?? null);
  protected readonly countries = computed(() => countriesOf(this.models()).sort());

  protected readonly categories = CATEGORIES;
  protected readonly ranks = RANKS;
  protected readonly drawings = DRAWINGS;
  protected readonly roman = roman;
  protected readonly summaryOf = summaryOf;
  protected readonly stateOf = stateOf;
  protected readonly fits = fits;
  protected readonly canPaint = canPaint;

  protected readonly eraser = viewChild<ElementRef<HTMLElement>>('eraser');
  protected readonly keeper = viewChild<ElementRef<HTMLElement>>('keeper');
  protected readonly canceller = viewChild<ElementRef<HTMLElement>>('canceller');

  #left = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.#left = true));
    /* The question takes the keyboard, on the answer that loses nothing. */
    effect(() => this.keeper()?.nativeElement.focus());
    effect(() => this.canceller()?.nativeElement.focus());
    const taken = this.taken();
    if (taken) this.chosen.set(taken.from.entry);
    this.#savedRead = this.#readSaved();
    let asked = false;
    effect(() => {
      if (asked || !this.now() || this.target()) return;
      asked = true;
      void this.#readCover();
    });
    effect((onCleanup) => {
      const id = this.target();
      let current = true;
      onCleanup(() => (current = false));
      this.shape.set(null);
      if (!id) return;
      this.#catalog.preview(id).then(
        (shape) => current && this.shape.set(shape),
        /* The list still works without the picture. */
        (error: unknown) => current && console.warn('The model was not loaded.', error),
      );
    });
  }

  protected set(change: Partial<Filters>): void {
    this.filters.update((filters) => ({ ...filters, ...change }));
  }

  protected setOrder(value: string): void {
    this.set({ order: value as Order });
  }

  protected clear(): void {
    this.filters.update(({ order }) => ({ ...NO_FILTERS, order }));
  }

  protected choose(model: Model): void {
    this.chosen.set(model.name);
    this.#picked.set('');
    this.asking.set(false);
  }

  protected pick(aircraft: ModelAircraft): void {
    this.#picked.set(aircraft.file);
    this.asking.set(false);
  }

  /** The aircraft of a model that the skin can go to: one for each shape, without its own. */
  protected waysOf(model: Model): readonly ModelAircraft[] {
    const seen = new Set([this.taken()?.from.id]);
    return model.aircraft.filter(({ paintedOn }) => paintedOn && !seen.has(paintedOn) && seen.add(paintedOn));
  }

  /** The skin is already on the only shape of this model. */
  protected isHere(model: Model): boolean {
    const { from } = this.taken() ?? {};
    return !!from && !this.waysOf(model).length && model.aircraft.some(({ paintedOn }) => paintedOn === from.id);
  }

  /** The only aircraft it can mean, so that a click is enough. */
  protected onlyWay(model: Model): ModelAircraft | null {
    const { from } = this.taken() ?? {};
    const ways = this.waysOf(model);
    return from && ways.length === 1 && !model.aircraft.some(({ paintedOn }) => paintedOn === from.id) ? ways[0] : null;
  }

  protected press(model: Model): void {
    const way = this.onlyWay(model);
    if (way) void this.use(way);
    else this.choose(model);
  }

  /** Takes the skin to an aircraft, once it is known that nothing is lost. */
  protected async use(aircraft: ModelAircraft): Promise<void> {
    if (this.going()) return;
    this.notTaken.set('');
    this.#before = document.activeElement;
    await this.#savedRead;
    const skin = this.saved().get(aircraft.paintedOn ?? '');
    if (skin) this.inTheWay.set({ aircraft, skin, note: '' });
    else await this.go(aircraft);
  }

  protected async go(aircraft: ModelAircraft): Promise<void> {
    const skin = this.taken();
    const id = aircraft.paintedOn;
    if (!skin || !id || this.going()) return;
    this.inTheWay.set(null);
    this.going.set(aircraft.name);
    try {
      /* Here, and not in the editor: if it cannot be read, nobody has left the skin. */
      const platform = await this.#catalog.platform(id);
      if (this.#left || this.taken() !== skin) return;
      if (!platform) throw new AircraftError(`The ${aircraft.name} cannot be painted here. Choose another aircraft.`);
      this.#files.leave(skin, id);
      await this.#router.navigate(['/editor', id]);
    } catch (error) {
      if (!(error instanceof AircraftError)) console.error(error);
      this.notTaken.set(error instanceof AircraftError ? error.message : `The ${aircraft.name} could not be opened. Your skin is as it was. Try again.`);
    } finally {
      this.going.set('');
    }
  }

  protected cancel(): void {
    if (!this.inTheWay()) return;
    this.inTheWay.set(null);
    if (this.#before instanceof HTMLElement) this.#before.focus();
  }

  /** The skin that would be replaced, as a project file. */
  protected async saveFirst(): Promise<void> {
    const asked = this.inTheWay();
    if (!asked) return;
    const say = (note: string) => this.inTheWay() === asked && this.inTheWay.set({ ...asked, note });
    try {
      const [project, { packProject }, { saveFile }, { folderName }] = await Promise.all([this.#store.load(asked.skin.id), import('../projects/project-zip'), import('../download/save'), import('../download/skin-files')]);
      if (!project) throw new Error('The skin is gone.');
      const images = new Map<string, Uint8Array<ArrayBuffer>>();
      for (const id of new Set(imagesOf(project))) {
        const blob = await this.#store.loadImage(id);
        if (blob) images.set(id, new Uint8Array(await blob.arrayBuffer()));
      }
      const name = `${folderName(project.name) || 'My_skin'}.wingpainter`;
      saveFile(new Blob([packProject(project, images)], { type: 'application/octet-stream' }), name);
      say(`${name} is with your downloads.`);
    } catch (error) {
      console.warn('No project file.', error);
      say('The project file could not be saved. Try again.');
    }
  }

  /** Goes to the editor of the aircraft that the project is for. */
  protected async openFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.fileProblem.set('');
    this.opening.set(true);
    try {
      const opened = await this.#files.read(file);
      this.#files.leave(opened);
      await this.#router.navigate(['/editor', opened.project.platform]);
    } catch (error) {
      this.fileProblem.set(error instanceof Error ? error.message : UNREADABLE);
    } finally {
      this.opening.set(false);
    }
  }

  protected nameOf(skin: { readonly name: string }): string {
    return skin.name || 'Untitled skin';
  }

  protected ask(): void {
    this.asking.update((asking) => !asking);
    this.notDeleted.set(false);
  }

  protected keepIt(): void {
    if (!this.asking()) return;
    this.asking.set(false);
    this.eraser()?.nativeElement.focus();
  }

  protected async erase(skin: SavedSkin): Promise<void> {
    try {
      await this.#store.remove(skin.id);
      await this.#readSaved();
      this.asking.set(false);
    } catch (error) {
      console.warn('Not deleted.', error);
      this.notDeleted.set(true);
    }
  }

  async #readCover(): Promise<void> {
    try {
      const response = await fetch(COVER);
      if (response.ok) this.cover.set(await response.arrayBuffer());
    } catch (error) {
      /* The words say the same. */
      console.warn('No aircraft for the first screen.', error);
    }
  }

  async #readSaved(): Promise<void> {
    try {
      const newest = new Map<string, SavedSkin>();
      for (const skin of await this.#store.list()) if (!newest.has(skin.platform)) newest.set(skin.platform, skin);
      this.saved.set(newest);
    } catch (error) {
      /* Storage is blocked: there is nothing to continue. */
      console.warn('Saved skins cannot be read.', error);
    }
  }
}
