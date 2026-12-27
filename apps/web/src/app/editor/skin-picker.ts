import { ChangeDetectionStrategy, Component, computed, effect, type ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { Platform } from '@wingpainter/engine';
import { chosenOf } from '../download/skin-files';
import { SMALL } from '../engine/sheet-reader';
import { FindGame } from '../game/find-game';
import { InstalledGame } from '../game/installed-game';
import { Swatch } from './controls';
import type { FoundSkin } from './found-skins';
import { OpenSkin } from './open-skin';
import { WornSkin, type Offer } from './worn-skin';
import { T } from '../language/t';

/** Lists the skins of the user's own folder for the open aircraft. The first time, it says whose they are. */
@Component({
  selector: 'wp-skin-picker',
  imports: [T, FindGame, Swatch],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './skin-picker.html',
  styleUrl: './skin-picker.css',
})
export class SkinPicker {
  readonly #skin = inject(OpenSkin);
  protected readonly game = inject(InstalledGame);
  protected readonly worn = inject(WornSkin);
  readonly platform = input.required<Platform>();

  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  readonly #open = signal(false);
  /** Null while they are looked for. */
  protected readonly offers = signal<readonly Offer[] | null>(null);
  /** The template that the user can make. */
  protected readonly variant = computed(() => chosenOf(this.platform(), this.#skin.project()?.variants)[0]);
  protected readonly small = SMALL;
  #looking = 0;

  constructor() {
    effect(() => {
      const ready = this.#open() && this.worn.accepted() && this.game.state() === 'ready' && !this.game.partial();
      this.platform();
      if (ready) untracked(() => void this.look());
    });
  }

  get isOpen(): boolean {
    return this.dialog().nativeElement.open;
  }

  start(): void {
    if (this.isOpen) return;
    this.worn.forgetProblem();
    this.offers.set(null);
    this.dialog().nativeElement.showModal();
    this.#open.set(true);
  }

  protected closed(): void {
    this.#open.set(false);
  }

  protected close(): void {
    this.dialog().nativeElement.close();
  }

  protected async look(): Promise<void> {
    const mine = ++this.#looking;
    this.offers.set(null);
    const offers = await this.worn.offers(this.platform());
    if (mine === this.#looking) this.offers.set(offers);
  }

  protected async wear(skin: FoundSkin): Promise<void> {
    if (await this.worn.wear(skin)) this.close();
  }

  protected async bring(chooser: HTMLInputElement): Promise<void> {
    const files = [...(chooser.files ?? [])];
    /* So that the same file can be chosen again. */
    chooser.value = '';
    if (await this.worn.bring(files, this.platform())) this.close();
  }
}
