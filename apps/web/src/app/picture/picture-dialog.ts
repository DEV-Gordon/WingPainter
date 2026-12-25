import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, type ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { Platform } from '@wingpainter/engine';
import { saveFile } from '../download/save';
import { chosenOf, folderName } from '../download/skin-files';
import { OpenSkin } from '../editor/open-skin';
import type { SkinPainter } from '../engine/skin-painter';
import type { AircraftView } from '../viewer/aircraft-view';
import type { Held3d } from '../viewer/viewer';
import { drawPicture, loadLetters, pngOf, type Words } from './draw';
import { ANGLES, BACKGROUNDS, colorOf, FIRST, hasSides, pixelsOf, readChoices, SIDES_OF, SIZES, slugOf, type Choices } from './layout';
import { recordTurn, TURN, videoCodec } from './whole-turn';
import { language, say } from '../language/language';
import { T } from '../language/t';

const KEY = 'wingpainter-picture';
/** Pixels of the longest side of the preview. */
const PREVIEW = 960;

const kept = (): Choices => {
  try {
    return readChoices(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return FIRST;
  }
};

/** A clean picture of the skin, to show it to other people. */
@Component({
  selector: 'wp-picture-dialog',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './picture-dialog.html',
  styleUrl: './picture-dialog.css',
})
export class PictureDialog {
  readonly #skin = inject(OpenSkin);
  readonly platform = input.required<Platform>();
  readonly painter = input.required<SkinPainter>();
  readonly view = input.required<AircraftView>();

  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly preview = viewChild.required<ElementRef<HTMLCanvasElement>>('preview');
  protected readonly choices = signal(kept());
  /** How the 3D view was when this was opened. */
  protected readonly held = signal<Held3d | null>(null);
  protected readonly shown = signal(false);
  /** The skin is on the aircraft at full size. */
  protected readonly sharp = signal(false);
  protected readonly busy = signal(false);
  /** How much of the video is made, from 0 to 1. */
  protected readonly turning = signal<number | null>(null);
  protected readonly note = signal('');
  protected readonly problem = signal('');
  protected readonly canTurn = signal(false);
  protected readonly canCopy = typeof ClipboardItem !== 'undefined' && !!navigator.clipboard?.write;

  /** The ones there are now: the view of the editor is only for the 3D mode. */
  protected readonly angles = computed(() => ANGLES.filter((angle) => angle !== 'As I have it now' || this.held()));
  protected readonly now = computed<Choices>(() => {
    const choices = this.choices();
    return choices.angle === 'As I have it now' && !this.held() ? { ...choices, angle: FIRST.angle } : choices;
  });
  protected readonly hasSides = computed(() => hasSides(this.now().angle));
  protected readonly percent = computed(() => Math.round((this.turning() ?? 0) * 100));
  protected readonly sides = SIDES_OF;
  protected readonly backgrounds = BACKGROUNDS;
  protected readonly sizes = SIZES;
  readonly #words = computed<Words>(() => {
    const project = this.#skin.project()!;
    const chosen = chosenOf(this.platform(), project.variants);
    return { skin: project.name, aircraft: chosen.length === 1 ? chosen[0].name : this.platform().name };
  });

  /** Goes on until the dialog closes. */
  #visit = new AbortController();
  #stop = new AbortController();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.closed());
    effect(() => {
      if (!this.shown()) return;
      this.now();
      this.sharp();
      language();
      untracked(() => this.#showPreview());
    });
  }

  get isOpen(): boolean {
    return this.dialog().nativeElement.open;
  }

  start(): void {
    if (this.isOpen) return;
    this.note.set('');
    this.problem.set('');
    this.sharp.set(false);
    this.held.set(this.view().held());
    this.#visit = new AbortController();
    const { signal } = this.#visit;
    this.dialog().nativeElement.showModal();
    this.shown.set(true);
    void videoCodec().then((codec) => this.canTurn.set(!!codec));
    void Promise.all([this.painter().finished(), loadLetters(this.#words())]).then(() => signal.aborted || this.sharp.set(true));
  }

  close(): void {
    this.dialog().nativeElement.close();
  }

  protected closed(): void {
    this.shown.set(false);
    this.#visit.abort();
    this.#stop.abort();
  }

  protected set(change: Partial<Choices>): void {
    this.choices.set({ ...this.now(), ...change });
    this.note.set('');
    this.problem.set('');
    try {
      localStorage.setItem(KEY, JSON.stringify(this.choices()));
    } catch {
      /* Storage is blocked: they last for this visit. */
    }
  }

  protected angleOf(value: string): Partial<Choices> {
    return { angle: ANGLES.find((angle) => angle === value) ?? FIRST.angle };
  }

  protected sizeOf(value: string): Partial<Choices> {
    return { size: SIZES.find((size) => size === value) ?? FIRST.size };
  }

  #showPreview(): void {
    const { width, height } = pixelsOf(this.now().size);
    const scale = PREVIEW / Math.max(width, height);
    const [w, h] = [Math.round(width * scale), Math.round(height * scale)];
    const picture = drawPicture(this.view(), this.now(), this.#words(), w, h, this.held());
    if (!picture) return;
    const canvas = this.preview().nativeElement;
    [canvas.width, canvas.height] = [w, h];
    canvas.getContext('2d')!.drawImage(picture, 0, 0);
    picture.width = picture.height = 0;
  }

  async #make(): Promise<Blob> {
    await Promise.all([this.painter().finished(), loadLetters(this.#words())]);
    const { width, height } = pixelsOf(this.now().size);
    const picture = drawPicture(this.view(), this.now(), this.#words(), width, height, this.held());
    if (!picture) throw new Error('There is no aircraft.');
    return pngOf(picture);
  }

  #named(what: string): string {
    return `${folderName(this.#words().skin) || 'My_skin'}_${what}`;
  }

  protected async save(): Promise<void> {
    await this.#work(say('The picture could not be made. Try a smaller size.'), async (signal) => {
      const file = `${this.#named(slugOf(this.now()))}.png`;
      const picture = await this.#make();
      if (signal.aborted) return;
      saveFile(picture, file);
      this.note.set(say('{} is with your downloads.', file));
    });
  }

  protected async copy(): Promise<void> {
    await this.#work(say('The picture could not be copied. Use Save picture.'), async () => {
      /* The browser only lets it if it is asked at once: the picture comes later. */
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': this.#make() })]);
      this.note.set(say('Copied. Paste it where you want.'));
    });
  }

  protected async turn(): Promise<void> {
    await this.#work(say('The video could not be made. Try again.'), async () => {
      this.#stop = new AbortController();
      const { signal } = this.#stop;
      this.turning.set(0);
      await Promise.all([this.painter().finished(), loadLetters(this.#words())]);
      /* A video has no transparency. */
      const choices: Choices = colorOf(this.now()) ? this.now() : { ...this.now(), background: 'Grey' };
      const file = `${this.#named('whole_turn')}.webm`;
      const video = await recordTurn(
        (around) => {
          const picture = drawPicture(this.view(), choices, this.#words(), TURN.width, TURN.height, null, around);
          if (!picture) throw new Error('There is no aircraft.');
          return picture;
        },
        (done) => this.turning.set(done),
        signal,
      );
      saveFile(video, file);
      this.note.set(say('{} is with your downloads.', file));
    });
  }

  protected cancel(): void {
    this.#stop.abort();
  }

  async #work(sorry: string, work: (signal: AbortSignal) => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.note.set('');
    this.problem.set('');
    try {
      await work(this.#visit.signal);
    } catch (error) {
      if (this.#stop.signal.aborted && this.turning() !== null) return;
      console.warn('No picture.', error);
      this.problem.set(sorry);
    } finally {
      this.turning.set(null);
      this.busy.set(false);
    }
  }
}
