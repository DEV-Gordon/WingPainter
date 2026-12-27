import { ChangeDetectionStrategy, Component, computed, effect, type ElementRef, inject, input, model, output, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { plain } from '../catalogue/catalogue';
import { PlatformCatalog } from '../catalogue/platform-catalog';
import { InstalledGame } from '../game/installed-game';
import type { SavedSkin } from '../projects/project-store';
import { KeepSkins } from './keep-skins';
import { SkinMenu } from './skin-menu';
import { SkinPicture } from './skin-picture';
import { SkinShelf } from './skin-shelf';
import { dateOf, nameOf } from './words';
import { T } from '../language/t';
import { say } from '../language/language';

/** The skins of the user, to go on with one. */
@Component({
  selector: 'wp-my-skins',
  imports: [T, RouterLink, KeepSkins, SkinMenu, SkinPicture],
  host: { '(document:keydown.escape)': 'keepIt()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './my-skins.html',
  styleUrls: ['./list.css', './my-skins.css'],
})
export class MySkins {
  readonly #catalog = inject(PlatformCatalog);
  readonly #router = inject(Router);
  protected readonly shelf = inject(SkinShelf);
  protected readonly game = inject(InstalledGame);
  /** The one that is chosen. */
  readonly skin = input<SavedSkin | null>(null);
  readonly search = model('');
  readonly chosen = output<string>();
  readonly started = output<void>();

  protected readonly naming = signal('');
  protected readonly asking = signal('');
  protected readonly problem = signal('');
  protected readonly note = signal('');
  protected readonly found = computed(() => {
    const key = plain(this.search());
    return this.shelf.skins().filter((skin) => !key || plain(nameOf(skin)).includes(key) || plain(this.aircraftOf(skin)).includes(key));
  });
  protected readonly nameOf = nameOf;
  protected readonly dateOf = dateOf;

  protected readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  protected readonly keeper = viewChild<ElementRef<HTMLElement>>('keeper');

  constructor() {
    effect(() => {
      const field = this.field()?.nativeElement;
      field?.focus();
      field?.select();
    });
    /* The question takes the keyboard, on the answer that loses nothing. */
    effect(() => this.keeper()?.nativeElement.focus());
  }

  protected aircraftOf(skin: SavedSkin): string {
    return this.#catalog.nameOf(skin.platform, skin.variant) ?? skin.platform;
  }

  protected canOpen({ platform }: SavedSkin): boolean {
    return this.#catalog.isKept(platform) || this.#catalog.aircraft().some(({ paintedOn }) => paintedOn === platform);
  }

  protected choose(skin: SavedSkin): void {
    if (skin.id !== this.asking()) this.asking.set('');
    this.problem.set('');
    this.note.set('');
    this.chosen.emit(skin.id);
  }

  protected open(skin: SavedSkin): void {
    if (this.canOpen(skin)) void this.#router.navigate(['/editor', skin.platform], { queryParams: { skin: skin.id } });
  }

  protected startNaming(skin: SavedSkin): void {
    this.choose(skin);
    this.naming.set(skin.id);
  }

  protected async rename(skin: SavedSkin, name: string): Promise<void> {
    if (this.naming() !== skin.id) return;
    this.naming.set('');
    /* Without a name there is nothing to find it by. */
    if (name.trim() && name.trim() !== skin.name) await this.#try(() => this.shelf.rename(skin.id, name), say('The skin could not be renamed. Try again.'));
  }

  protected async duplicate(skin: SavedSkin): Promise<void> {
    this.choose(skin);
    await this.#try(async () => {
      const copy = await this.shelf.duplicate(skin);
      if (copy) this.chosen.emit(copy);
    }, say('The skin could not be duplicated. Try again.'));
  }

  protected async saveFile(skin: SavedSkin): Promise<void> {
    this.choose(skin);
    await this.#try(async () => this.note.set(say('{} is with your downloads.', await this.shelf.saveFile(skin.id))), say('The project file could not be saved. Try again.'));
  }

  protected ask(skin: SavedSkin): void {
    this.choose(skin);
    this.asking.set(skin.id);
  }

  protected keepIt(): void {
    this.asking.set('');
  }

  protected async erase(skin: SavedSkin): Promise<void> {
    await this.#try(async () => {
      await this.shelf.remove(skin.id);
      this.asking.set('');
    }, say('It could not be deleted. Reload the page and try again.'));
  }

  async #try(work: () => Promise<void>, problem: string): Promise<void> {
    this.problem.set('');
    try {
      await work();
    } catch (error) {
      console.warn(problem, error);
      this.problem.set(problem);
    }
  }
}
