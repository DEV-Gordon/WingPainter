import { ChangeDetectionStrategy, Component, computed, DestroyRef, type ElementRef, inject, input, signal, viewChild } from '@angular/core';
import type { Platform, Variant } from '@wingpainter/engine';
import { OpenSkin } from '../editor/open-skin';
import type { SkinPainter } from '../engine/skin-painter';
import { packSkin, saveFile } from './save';
import { chosenOf, folderName, foldersOf, isToTest, sheetsOf, skinFiles } from './skin-files';

type Step = 'ask' | 'busy' | 'done' | 'help';

/** Names the skin, paints it at full size, saves the ZIP and says how to install it. */
@Component({
  selector: 'wp-download-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './download-dialog.html',
  styleUrl: './download-dialog.css',
})
export class DownloadDialog {
  readonly #skin = inject(OpenSkin);
  readonly platform = input.required<Platform>();
  readonly painter = input.required<SkinPainter>();

  /** From its source: an input would be a moment late for who types the name and downloads at once. */
  protected readonly project = computed(() => this.#skin.project()!);

  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly step = signal<Step>('ask');
  protected readonly progress = signal(0);
  protected readonly notice = signal('');

  protected readonly chosen = computed(() => chosenOf(this.platform(), this.project().variants));
  protected readonly folder = computed(() => folderName(this.project().name));
  protected readonly folders = computed(() => (this.folder() ? foldersOf(this.project().name, this.chosen()) : []));
  protected readonly all = computed(() => this.chosen().length === this.platform().variants.length);
  protected readonly testing = computed(() => this.chosen().some(isToTest));
  protected readonly title = computed(() => ({ ask: 'Download your skin', busy: 'Painting your skin', done: 'Your skin is ready', help: 'How to install a skin' })[this.step()]);
  protected readonly listed = computed(() => {
    const [first, second, ...rest] = this.folders();
    if (!first) return this.project().name.trim() ? 'Use at least one letter from A to Z or a number.' : 'The game lists the skin by its name.';
    if (!second) return `The game will list it as ${first}.`;
    return `The game will list them as ${first}${rest.length ? `, ${second} and ${rest.length} more` : ` and ${second}`}.`;
  });
  /** Said aloud by screen readers. Every quarter is enough. */
  protected readonly heard = computed(() => {
    const done = Math.floor(this.progress() * 4) * 25;
    if (this.step() === 'busy') return done < 100 ? `Painting, ${done}%` : 'Packing';
    return this.step() === 'done' ? `Your skin is ready. ${this.folder()}.zip is with your downloads.` : '';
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
    this.step.set('ask');
    this.dialog().nativeElement.showModal();
    if (this.folder() && this.platform().variants.length === 1) void this.download();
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
    const variants = this.chosen();
    this.notice.set('');
    this.progress.set(0);
    this.step.set('busy');
    try {
      const sheets = await this.painter().exportSheets(project, sheetsOf(variants), (done) => this.progress.set(done), signal);
      saveFile(await packSkin(skinFiles(project.name, variants), sheets, signal), `${this.folder()}.zip`);
      this.step.set('done');
    } catch (error) {
      /* Another one has begun, and the window is about that one. */
      if (this.#stop.signal !== signal) return;
      if (!signal.aborted) console.warn('Not downloaded.', error);
      this.notice.set(signal.aborted ? 'Stopped. Nothing was downloaded, and your skin is as you left it.' : 'The skin could not be painted. Your project is safe. Check your connection and try again.');
      this.step.set('ask');
    }
  }

  #choose(variants: readonly Variant[]): void {
    this.#skin.edit((project) => ({ ...project, variants: variants.map((v) => v.id) }));
  }
}
