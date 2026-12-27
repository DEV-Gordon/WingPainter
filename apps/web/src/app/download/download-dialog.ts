import { ChangeDetectionStrategy, Component, computed, DestroyRef, type ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { Platform, Variant } from '@wingpainter/engine';
import { PlatformCatalog } from '../catalogue/platform-catalog';
import { OpenSkin } from '../editor/open-skin';
import { WornSkin } from '../editor/worn-skin';
import { InstalledGame } from '../game/installed-game';
import type { SkinPainter } from '../engine/skin-painter';
import { packSkin, saveFile } from './save';
import { atUsualSize, chosenOf, folderName, foldersOf, isToTest, LARGE, sheetsOf, sizeNote, skinFiles } from './skin-files';
import { T } from '../language/t';
import { say } from '../language/language';

/** Of the time of a first download at the large size, what getting its map ready takes. */
const READYING = 0.6;

type Step = 'ask' | 'busy' | 'done' | 'help';

/** Names the skin, paints it at full size, saves the ZIP and says how to install it. */
@Component({
  selector: 'wp-download-dialog',
  imports: [T, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './download-dialog.html',
  styleUrl: './download-dialog.css',
})
export class DownloadDialog {
  readonly #skin = inject(OpenSkin);
  readonly #catalog = inject(PlatformCatalog);
  readonly #game = inject(InstalledGame);
  protected readonly worn = inject(WornSkin);
  readonly platform = input.required<Platform>();
  readonly painter = input.required<SkinPainter>();

  /** From its source: an input would be a moment late for who types the name and downloads at once. */
  protected readonly project = computed(() => this.#skin.project()!);

  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly field = viewChild<ElementRef<HTMLInputElement>>('name');
  protected readonly step = signal<Step>('ask');
  protected readonly progress = signal(0);
  protected readonly notice = signal('');
  /** While the large map of the aircraft is made. */
  protected readonly readying = signal(false);
  /** The large size could not be had, so the usual one was downloaded. */
  protected readonly softer = signal(false);

  protected readonly chosen = computed(() => chosenOf(this.platform(), this.project().variants));
  protected readonly folder = computed(() => folderName(this.project().name));
  protected readonly folders = computed(() => (this.folder() ? foldersOf(this.project().name, this.chosen()) : []));
  protected readonly all = computed(() => this.chosen().length === this.platform().variants.length);
  protected readonly testing = computed(() => this.chosen().some(isToTest));
  protected readonly size = computed(() => {
    if (!this.softer()) return sizeNote(this.chosen());
    return say('2048 × 2048. The game has this aircraft at {}: for that size, open your War Thunder in the list of aircraft and download again.', `${LARGE} × ${LARGE}`);
  });
  /** Only the aircraft of the game were given, so nobody looked at how large its textures are. */
  protected readonly guessed = computed(() => this.#game.partial() && sheetsOf(this.chosen()).every(({ side }) => side !== LARGE));
  protected readonly unsure = computed(() => say('Some aircraft are larger in the game. To know, choose the whole War Thunder folder in the list of aircraft.'));
  protected readonly doing = computed(() => say(this.readying() ? 'Preparing the large size' : 'Painting'));
  protected readonly title = computed(() => say({ ask: 'Download your skin', busy: 'Painting your skin', done: 'Your skin is ready', help: 'How to install a skin' }[this.step()]));
  protected readonly listed = computed(() => {
    const [first, second, ...rest] = this.folders();
    if (!first) return say(this.project().name.trim() ? 'Use at least one letter from A to Z or a number.' : 'The game lists the skin by its name.');
    if (!second) return say('The game will list it as {}.', first);
    return rest.length ? say('The game will list them as {}, {} and {} more.', first, second, rest.length) : say('The game will list them as {} and {}.', first, second);
  });
  /** Said aloud by screen readers. Every quarter is enough. */
  protected readonly heard = computed(() => {
    const done = Math.floor(this.progress() * 4) * 25;
    if (this.step() === 'busy') return done < 100 ? `${this.doing()}, ${done}%` : say('Packing');
    return this.step() === 'done' ? say('Your skin is ready. {}.zip is with your downloads.', this.folder()) + (this.softer() ? ` ${this.size()}` : '') : '';
  });
  protected readonly isToTest = isToTest;

  #stop = new AbortController();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.#stop.abort());
  }

  get isOpen(): boolean {
    return this.dialog().nativeElement.open;
  }

  /** Asks for what is missing. With a name and a single variant there is nothing to ask. */
  start(): void {
    if (this.isOpen) return;
    this.notice.set('');
    this.softer.set(false);
    this.step.set('ask');
    this.dialog().nativeElement.showModal();
    if (this.folder() && this.platform().variants.length === 1) void this.download();
    /* Writing takes the place of the name it has. */
    else this.field()?.nativeElement.select();
  }

  help(): void {
    if (this.isOpen) return;
    this.step.set('help');
    this.dialog().nativeElement.showModal();
  }

  protected close(): void {
    if (this.step() === 'busy') this.stop();
    else this.dialog().nativeElement.close();
  }

  /** Browsers close it by themselves if Escape is pressed again and again. They tell it late: it may be open again. */
  protected closed(): void {
    if (!this.isOpen) this.stop();
  }

  protected stop(): void {
    this.#stop.abort();
  }

  protected escape(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected rename(name: string): void {
    this.#skin.edit((project) => ({ ...project, name }));
  }

  /** By itself, the browser ignores Enter while the button is off, and on a slow computer it is still off just after the name is written. */
  protected enter(event: Event): void {
    if ((event as KeyboardEvent).isComposing) return;
    event.preventDefault();
    void this.download();
  }

  protected nameAgain(): void {
    this.#skin.nameAgain();
  }

  protected flip(variant: Variant, box: HTMLInputElement): void {
    const chosen = this.platform().variants.filter((v) => (v === variant ? box.checked : this.chosen().includes(v)));
    /* One always stays. */
    if (chosen.length) this.#choose(chosen);
    else box.checked = true;
  }

  protected flipAll(): void {
    const { variants } = this.platform();
    this.#choose(this.all() ? variants.slice(0, 1) : variants);
  }

  protected async download(): Promise<void> {
    if (!this.folder() || this.step() === 'busy') return;
    this.#stop.abort();
    const { signal } = (this.#stop = new AbortController());
    const project = this.project();
    let variants = this.chosen();
    this.notice.set('');
    this.softer.set(false);
    this.progress.set(0);
    this.step.set('busy');
    try {
      const strips = await this.#largeMaps(variants, signal);
      if (!strips) {
        variants = atUsualSize(variants);
        this.softer.set(true);
      }
      const before = this.progress();
      const wanted = sheetsOf(variants).map(({ name, map, side }) => ({ name, map, strips: side === LARGE ? strips?.get(map) : undefined }));
      const sheets = await this.painter().exportSheets(project, wanted, (done) => this.progress.set(before + done * (1 - before)), signal);
      saveFile(await packSkin(skinFiles(project.name, variants), sheets, signal), `${this.folder()}.zip`);
      this.step.set('done');
    } catch (error) {
      /* Another one has begun, and the window is about that one. */
      if (this.#stop.signal !== signal) return;
      if (!signal.aborted) console.warn('Not downloaded.', error);
      this.notice.set(say(signal.aborted ? 'Stopped. Nothing was downloaded, and your skin is as you left it.' : 'The skin could not be painted. Your project is safe. Check your connection and try again.'));
      this.step.set('ask');
    }
  }

  /** The large maps that the variants need. Null if they cannot be had. */
  async #largeMaps(variants: readonly Variant[], signal: AbortSignal): Promise<ReadonlyMap<string, readonly string[]> | null> {
    const maps = sheetsOf(variants).filter(({ side }) => side === LARGE).map(({ map }) => map);
    if (!maps.length) return new Map();
    const progress = (done: number) => {
      if (signal.aborted) return;
      this.readying.set(true);
      this.progress.set(done * READYING);
    };
    try {
      await this.painter().makeRoom();
      return await this.#catalog.large(this.platform().id, maps, LARGE, progress, signal);
    } finally {
      this.readying.set(false);
    }
  }

  #choose(variants: readonly Variant[]): void {
    this.#skin.edit((project) => ({ ...project, variants: variants.map((v) => v.id) }));
  }
}
