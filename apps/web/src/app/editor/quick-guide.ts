import { ChangeDetectionStrategy, Component, computed, effect, ElementRef, inject, input, signal, untracked } from '@angular/core';
import type { Quaternion } from 'three';
import { fingers } from '../look/fingers';
import { recall, remember } from '../look/remember';
import { T } from '../language/t';
import { OpenSkin } from './open-skin';
import { Painting } from './painting';

const KEY = 'wingpainter-guide';
/** Less than this, in radians, is not turning it. */
const TURNED = 0.2;

/** Four short steps for who has never made a skin, each beside what it is about. Doing what one says goes on to the next. */
@Component({
  selector: 'wp-quick-guide',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (step(); as step) {
    <div class="card" role="group" [attr.aria-label]="'Quick guide' | t" [attr.data-step]="step">
      <div role="status">
        <strong>{{ '{} of {}' | t: step : 4 }}</strong>
        @switch (step) {
          @case (1) { <p>{{ 'Add a layer: a camouflage, paint, an image. The top one covers the others.' | t }}</p> }
          @case (2) { <p>{{ 'Here you change the layer you chose. Try a color or a slider.' | t }}</p> }
          @case (3) { <p>{{ turn() | t }}</p> }
          @case (4) { <p>{{ 'When you like it, press Download. It then says how to put it in the game.' | t }}</p> }
        }
      </div>
      <div class="ways">
        @if (step < 4) {
          <button type="button" class="plain" (click)="end($event)">{{ 'Skip' | t }}</button>
        }
        <button type="button" class="button" (click)="step < 4 ? next() : end($event)">{{ (step < 4 ? 'Next' : 'Got it') | t }}</button>
      </div>
    </div>
  }`,
  styleUrl: './quick-guide.css',
})
export class QuickGuide {
  readonly #skin = inject(OpenSkin);
  readonly #painting = inject(Painting);
  readonly #place = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  /** The aircraft is there with its paint. */
  readonly ready = input(false);
  /** From 1 to 4, or 0 when it is not there. */
  protected readonly step = signal(0);
  protected readonly turn = computed(() => {
    const painting = !!this.#painting.layer();
    if (fingers()) return painting ? 'Turn the aircraft with three fingers. With two, bring it closer.' : 'Turn the aircraft with one finger. With two, bring it closer.';
    return painting ? 'Drag with the right button to turn the aircraft. The wheel brings it closer.' : 'Drag to turn the aircraft. The wheel brings it closer.';
  });
  /** How the aircraft was held when the step came. */
  #held: Quaternion | null = null;

  constructor() {
    effect(() => {
      if (!this.ready() || recall(KEY)) return;
      remember(KEY, true);
      untracked(() => this.start());
    });
    /* What the layers were when the step came, or when another skin was opened. */
    let before: { readonly step: number; readonly skin: string; readonly layers: readonly { readonly id: string }[] } | null = null;
    effect(() => {
      const [step, project] = [this.step(), this.#skin.project()];
      if (!step || !project) return void (before = null);
      const { id: skin, layers } = project;
      if (before?.step !== step || before.skin !== skin) return void (before = { step, skin, layers });
      const was = before.layers;
      const ids = (list: typeof was) => list.map(({ id }) => id).join();
      if (step === 1 && layers.length > was.length) this.next();
      else if (step === 2 && layers !== was && ids(layers) === ids(was)) this.next();
      /* Another layer came or went: that is not changing one. */
      else before = { step, skin, layers };
    });
  }

  start(): void {
    this.#go(1);
  }

  /** The aircraft is seen from another side. */
  turned(held: Quaternion): void {
    if (this.step() !== 3) return;
    this.#held ??= held.clone();
    if (this.#held.angleTo(held) > TURNED) this.next();
  }

  /** The skin is being downloaded: there is nothing left to say. */
  done(): void {
    this.#go(0);
  }

  protected next(): void {
    this.#go(this.step() + 1);
  }

  protected end({ detail }: MouseEvent): void {
    this.#go(0);
    /* Zero is a key: it goes on from the aircraft, not from the top of the page. */
    if (!detail) this.#place.parentElement?.querySelector<HTMLElement>('.pane')?.focus({ preventScroll: true });
  }

  #go(step: number): void {
    this.#held = null;
    this.step.set(step);
  }
}
