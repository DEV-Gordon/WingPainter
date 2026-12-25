import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import type { Project } from '@wingpainter/engine';
import { AircraftError, PlatformCatalog } from '../catalogue/platform-catalog';
import { SkinArt } from '../engine/art';
import { SkinImages } from '../engine/skin-images';
import { SkinPainter } from '../engine/skin-painter';
import { ProjectStore } from '../projects/project-store';
import { AircraftView } from '../viewer/aircraft-view';
import { T } from '../language/t';
import { say } from '../language/language';

/** Going through a list with the arrows, only where it stops counts. */
const PAUSE = 120;
/** A wait shorter than this is not worth a word. */
const LONG = 400;

/** The aircraft that is chosen, large: with the paint of a skin, or without any. */
@Component({
  selector: 'wp-stage-view',
  imports: [T, AircraftView],
  providers: [SkinImages, SkinArt],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<wp-aircraft-view [class.gone]="problem()" [name]="name()" [shape]="shape()" [turning]="turning" (opened)="opened.set(true)" (failed)="fail($event)" />
    @if (problem()) {
      <p class="message" role="alert">{{ problem() }}</p>
    } @else if (isSlow()) {
      <p class="message">{{ 'Reading its shape' | t }}</p>
    }`,
  styles: `
    :host, wp-aircraft-view { position: absolute; inset: 0; }
    .gone { visibility: hidden; }
    .message { position: absolute; inset: auto 24px 45%; text-align: center; font-size: 15px; color: var(--viewink); }
  `,
})
export class StageView {
  readonly #catalog = inject(PlatformCatalog);
  readonly #store = inject(ProjectStore);
  readonly #art = inject(SkinArt);

  readonly name = input.required<string>();
  /** Id of the platform to show. */
  readonly platform = input.required<string>();
  /** Id of the skin it wears, or empty. */
  readonly skin = input('');

  protected readonly view = viewChild.required(AircraftView);
  protected readonly shape = signal<ArrayBuffer | null>(null);
  protected readonly opened = signal(false);
  protected readonly problem = signal('');
  protected readonly isSlow = signal(false);
  protected readonly turning = !matchMedia('(prefers-reduced-motion: reduce)').matches;

  readonly #paint = signal<{ readonly painter: SkinPainter; readonly project: Project } | null>(null);
  /** The platform on screen, if it is ready to be painted. */
  #shown = '';
  #isFirst = true;

  constructor() {
    effect((onCleanup) => {
      const [platform, skin] = [this.platform(), this.skin()];
      const stop = new AbortController();
      onCleanup(() => {
        stop.abort();
        this.isSlow.set(false);
        untracked(this.#paint)?.painter.dispose();
        this.#paint.set(null);
      });
      untracked(() => void this.#show(platform, skin, stop.signal));
    });
    effect(() => {
      const paint = this.#paint();
      if (paint && this.opened()) paint.painter.paint(paint.project);
    });
  }

  protected fail(error: unknown): void {
    if (!(error instanceof AircraftError)) console.warn('The aircraft is not shown.', error);
    this.#shown = '';
    this.problem.set(error instanceof AircraftError ? error.message : say('This aircraft could not be shown.'));
  }

  async #show(id: string, skin: string, signal: AbortSignal): Promise<void> {
    this.problem.set('');
    if (!this.#isFirst) await new Promise((resolve) => setTimeout(resolve, PAUSE));
    this.#isFirst = false;
    if (signal.aborted) return;
    try {
      /* One skin after another on the same aircraft: only the paint changes. */
      if (!skin || this.#shown !== id) await this.#showShape(id, signal);
      if (signal.aborted || !skin || this.#shown !== id || !this.#catalog.isKept(id)) return;
      const [platform, project, lines] = await Promise.all([this.#catalog.platform(id), this.#store.load(skin), this.#store.loadPanelFile(id)]);
      const tga = await lines?.blob.arrayBuffer();
      if (signal.aborted || !platform || !project) return;
      const painter = new SkinPainter(
        platform,
        (map) => this.#catalog.picture(id, map),
        this.#art.draw,
        async (picture) => (await this.#store.loadWorn(picture))?.sheets ?? null,
        (picture, changed) => this.view().show(picture, changed),
        (error) => console.warn('The skin is not shown.', error),
      );
      if (tga) painter.setPanelLines(tga).catch((error: unknown) => console.warn('No panel lines.', error));
      this.#paint.set({ painter, project });
    } catch (error) {
      if (!signal.aborted) this.fail(error);
    }
  }

  async #showShape(id: string, signal: AbortSignal): Promise<void> {
    this.#shown = '';
    this.opened.set(false);
    const slow = setTimeout(() => signal.aborted || this.isSlow.set(true), LONG);
    try {
      const shape = await this.#catalog.preview(id);
      if (signal.aborted || !shape) return;
      this.#shown = id;
      this.shape.set(shape);
    } finally {
      clearTimeout(slow);
      if (!signal.aborted) this.isSlow.set(false);
    }
  }
}
