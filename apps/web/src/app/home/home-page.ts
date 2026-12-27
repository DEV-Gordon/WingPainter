import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, Injector, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { roman, type ListedAircraft } from '../catalogue/catalogue';
import { AircraftError, PlatformCatalog } from '../catalogue/platform-catalog';
import { NEW } from '../editor/address';
import { FindGame } from '../game/find-game';
import { InstalledGame } from '../game/installed-game';
import { KeptAircraftRow } from '../game/kept-aircraft';
import { KeepFocus } from '../look/keep-focus';
import { LookButton } from '../look/look-button';
import { UNREADABLE } from '../projects/project-file-error';
import { ProjectFiles } from '../projects/project-files';
import { ReportButton } from '../report/report-button';
import { TakenSkin } from '../projects/taken-skin';
import { AircraftView } from '../viewer/aircraft-view';
import { AircraftList } from './aircraft-list';
import { MySkins } from './my-skins';
import { SkinShelf } from './skin-shelf';
import { StageView } from './stage-view';
import { nameOf } from './words';
import { T } from '../language/t';
import { say, sayEach } from '../language/language';
import { LanguageButton } from '../language/language-button';

/** Drawings of some aircraft, for when their shape is not there. */
const DRAWINGS: Readonly<Record<string, string | undefined>> = { 'A-10': 'img/a10.webp', 'F-15A, C and J': 'img/f15.webp' };
const FIRST = 'su_25';
/** Our own Su-25, painted. It is on the site; see `own-models/source/cover.js`. */
const COVER = 'cover/su-25.glb';
/** While something is over the page, the browser says so many times a second. When it stops, it has gone. In ms. */
const HELD = 600;
const KINDS = { fighter: 'Fighter', attacker: 'Attacker', bomber: 'Bomber' } as const;

@Component({
  selector: 'wp-home-page',
  imports: [T, RouterLink, AircraftList, FindGame, KeptAircraftRow, KeepFocus, LanguageButton, LookButton, MySkins, ReportButton, AircraftView, StageView],
  providers: [SkinShelf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:dragover)': 'drag($event)', '(document:drop)': 'drop($event)' },
  templateUrl: './home-page.html',
  styleUrl: './home-page.css',
})
export class HomePage {
  readonly #catalog = inject(PlatformCatalog);
  readonly #game = inject(InstalledGame);
  readonly #files = inject(ProjectFiles);
  readonly #router = inject(Router);
  readonly #injector = inject(Injector);
  readonly #taken = inject(TakenSkin);
  protected readonly shelf = inject(SkinShelf);

  /** The skin that is going to another aircraft, if that is what the list is for. */
  protected readonly taken = this.#taken.skin;
  /** Name of the aircraft that is being opened for it. */
  protected readonly going = signal('');
  protected readonly notTaken = signal('');
  protected readonly reading = computed(() => {
    const reading = this.#catalog.reading();
    return reading ? say('Reading the {} from your game', reading.name) : say('Opening the {}', this.going());
  });
  protected readonly read = computed(() => Math.round((this.#catalog.reading()?.done ?? 0) * 100));

  protected readonly fileProblem = signal('');
  protected readonly opening = signal(false);

  protected readonly chosenTab = signal<'skins' | 'aircraft'>('skins');
  protected readonly tab = computed(() => (this.taken() || !this.shelf.skins().length ? 'aircraft' : this.chosenTab()));
  /** What the skins are searched by. */
  protected readonly search = signal('');
  protected readonly chosenSkin = signal('');
  protected readonly skin = computed(() => {
    const skins = this.shelf.skins();
    return skins.find(({ id }) => id === this.chosenSkin()) ?? skins[0] ?? null;
  });
  /** File of the aircraft that was chosen. */
  readonly #chosen = signal(FIRST);
  /** The game may not have the one that was chosen. */
  protected readonly aircraft = computed(() => {
    const all = this.#catalog.aircraft();
    return all.find(({ file }) => file === this.#chosen()) ?? all.find(({ paintedOn }) => paintedOn && paintedOn === this.taken()?.from.id) ?? all[0] ?? null;
  });
  /** It is known what there is to show. */
  protected readonly isReady = computed(() => this.shelf.isRead() && (this.#catalog.aircraft().length > 0 || !!this.#catalog.problem() || this.#game.models() !== null));

  /** What the large view has, or null if there is no shape for it. */
  protected readonly shown = computed(() => {
    if (!this.isReady()) return null;
    if (this.tab() === 'aircraft') {
      const one = this.aircraft();
      return one?.paintedOn ? { platform: one.paintedOn, skin: '', aircraft: one.name, title: one.name, about: this.aboutOf(one) } : null;
    }
    const skin = this.skin();
    if (!skin || !(this.#catalog.isKept(skin.platform) || this.#catalog.aircraft().some(({ paintedOn }) => paintedOn === skin.platform))) return null;
    const aircraft = this.#catalog.nameOf(skin.platform, skin.variant) ?? skin.platform;
    return { platform: skin.platform, skin: skin.id, aircraft, title: nameOf(skin), about: aircraft };
  });

  /** What turns on the first screen until there is a game. */
  protected readonly cover = signal<ArrayBuffer | null>(null);
  protected readonly turning = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  protected readonly drawings = DRAWINGS;
  protected readonly nameOf = nameOf;

  #left = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#left = true;
      clearTimeout(this.#still);
    });
    let asked = false;
    effect(() => {
      if (asked || !this.isReady() || this.shown()) return;
      asked = true;
      void this.#readCover();
    });
  }

  /** A folder that is over the page. */
  protected readonly dragging = signal(false);
  #still = 0;

  protected drag(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.dragging.set(true);
    clearTimeout(this.#still);
    this.#still = setTimeout(() => this.dragging.set(false), HELD);
  }

  protected drop(event: DragEvent): void {
    clearTimeout(this.#still);
    this.dragging.set(false);
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    void this.#game.drop(event.dataTransfer);
  }

  protected aboutOf({ category, whose, rank }: ListedAircraft): string {
    return say('{}, {}, rank {}', say(KINDS[category]), sayEach(whose), roman(rank));
  }

  protected choose(aircraft: ListedAircraft): void {
    if (this.taken() && aircraft.paintedOn) void this.#use(aircraft);
    else this.#chosen.set(aircraft.file);
  }

  protected showSkins({ name, paintedOn }: ListedAircraft): void {
    const those = this.shelf.skins().filter(({ platform }) => platform === paintedOn);
    /* Those that share its shape may have been painted with the name of another one. */
    const names = new Set(those.map(({ platform, variant }) => this.#catalog.nameOf(platform, variant)));
    this.search.set(names.size === 1 ? [...names][0]! : name);
    this.chosenSkin.set(those[0]?.id ?? '');
    this.chosenTab.set('skins');
  }

  /** Takes the skin to an aircraft. */
  async #use({ name, paintedOn: id }: ListedAircraft): Promise<void> {
    const skin = this.taken();
    if (!skin || !id || this.going()) return;
    this.notTaken.set('');
    this.going.set(name);
    try {
      /* Here, and not in the editor: if it cannot be read, nobody has left the skin. */
      const platform = await this.#catalog.platform(id);
      if (this.#left || this.taken() !== skin) return;
      if (!platform) throw new AircraftError(say('The {} cannot be painted here. Choose another aircraft.', name));
      this.#files.leave(skin, id);
      await this.#router.navigate(['/editor', id], { queryParams: { skin: NEW } });
    } catch (error) {
      if (!(error instanceof AircraftError)) console.error(error);
      this.notTaken.set(error instanceof AircraftError ? error.message : say('The {} could not be opened. Your skin is as it was. Try again.', name));
    } finally {
      this.going.set('');
    }
  }

  /** Goes to the editor of the aircraft that the project is for. A file with many skins stays here. */
  protected async openFile(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.fileProblem.set('');
    this.opening.set(true);
    try {
      const { AllSkins } = await import('../projects/all-skins');
      const all = this.#injector.get(AllSkins);
      if (await all.isOne(file)) {
        await all.recover(file);
        await this.shelf.read();
        this.chosenTab.set('skins');
        /* Without any skin, the list that says it is not there. */
        if (!this.shelf.skins().length) this.fileProblem.set(all.problem());
        return;
      }
      const opened = await this.#files.read(file);
      this.#files.leave(opened);
      await this.#router.navigate(['/editor', opened.project.platform], { queryParams: { skin: NEW } });
    } catch (error) {
      this.fileProblem.set(error instanceof Error ? error.message : say(UNREADABLE));
    } finally {
      this.opening.set(false);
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
}
