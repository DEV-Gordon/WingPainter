import { ChangeDetectionStrategy, Component, computed, effect, type ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { canPaint, countriesOf, findModels, fits, NO_FILTERS, RANKS, roman, stateOf, summaryOf, type Category, type Filters, type Model, type ModelAircraft, type Order } from '../catalogue/catalogue';
import { PlatformCatalog } from '../catalogue/platform-catalog';
import { FindGame } from '../game/find-game';
import { KeptAircraftRow } from '../game/kept-aircraft';
import { InstalledGame } from '../game/installed-game';
import { KeepFocus } from '../look/keep-focus';
import { LookButton } from '../look/look-button';
import { UNREADABLE } from '../projects/project-file-error';
import { ProjectFiles } from '../projects/project-files';
import { ProjectStore, type SavedSkin } from '../projects/project-store';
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
  host: { '(document:keydown.escape)': 'keepIt()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage {
  readonly #catalog = inject(PlatformCatalog);
  readonly #store = inject(ProjectStore);
  readonly #files = inject(ProjectFiles);
  readonly #router = inject(Router);

  protected readonly game = inject(InstalledGame);
  protected readonly models = this.#catalog.models;
  protected readonly problem = this.#catalog.problem;
  protected readonly fileProblem = signal('');
  protected readonly opening = signal(false);
  protected readonly filters = signal<Filters>(NO_FILTERS);
  protected readonly chosen = signal(FIRST);
  /** File of the aircraft that was picked among those of the model. */
  readonly #picked = signal('');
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

  constructor() {
    /* The question takes the keyboard, on the answer that loses nothing. */
    effect(() => this.keeper()?.nativeElement.focus());
    void this.#readSaved();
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

  protected nameOf(skin: SavedSkin): string {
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
