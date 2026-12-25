import { ChangeDetectionStrategy, Component, computed, effect, type ElementRef, input, output, viewChild } from '@angular/core';
import { MAX_SEED, randomSeed } from '../projects/edits';
import { T } from '../language/t';

const OnPush = ChangeDetectionStrategy.OnPush;

/** A small picture drawn by the engine. */
@Component({
  selector: 'wp-swatch',
  changeDetection: OnPush,
  template: '<canvas #canvas aria-hidden="true"></canvas>',
  styles: ':host { display: block; overflow: hidden; } canvas { display: block; width: 100%; height: 100%; object-fit: cover; }',
})
export class Swatch {
  readonly rgba = input.required<Uint8ClampedArray<ArrayBuffer>>();
  readonly width = input.required<number>();
  protected readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');

  constructor() {
    effect(() => {
      const picture = new ImageData(this.rgba(), this.width());
      const canvas = this.canvas().nativeElement;
      canvas.width = picture.width;
      canvas.height = picture.height;
      canvas.getContext('2d')?.putImageData(picture, 0, 0);
    });
  }
}

let last = 0;
const nextId = () => `wp-control-${++last}`;

/** Name, slider and value: a percentage, unless `text` says otherwise. */
@Component({
  selector: 'wp-slider',
  changeDetection: OnPush,
  template: `<label [for]="id">{{ label() }}</label>
    <input #slider type="range" [id]="id" [min]="min()" [max]="max()" [step]="step()" [value]="value()" [attr.aria-valuetext]="shown()" (input)="changed.emit(+slider.value)" />
    <output [for]="id">{{ shown() }}</output>`,
  styleUrl: './controls.css',
})
export class Slider {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly min = input(0);
  readonly max = input(100);
  readonly step = input(1);
  readonly text = input<string>();
  readonly changed = output<number>();
  protected readonly shown = computed(() => this.text() ?? `${this.value()}%`);
  protected readonly id = nextId();
}

/** The number a design comes from, and a button for another one. */
@Component({
  selector: 'wp-variation',
  imports: [T],
  changeDetection: OnPush,
  template: `<label [for]="id">{{ 'Variation' | t }}</label>
    <input #field type="number" class="field" [id]="id" min="0" [max]="most" [value]="seed()" (input)="read(field)" (blur)="field.value = '' + seed()" />
    <button type="button" class="button" [attr.aria-label]="shuffle()" [title]="shuffle() + hint()" (click)="changed.emit(random())">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"><path d="M2 5h3c5 0 5 10 10 10h3M2 15h3c2 0 3-1.5 4-3.5M11 8.5C12 6.5 13 5 15 5h3M15.5 2.5L18 5l-2.5 2.5M15.5 12.5L18 15l-2.5 2.5" /></svg>
    </button>`,
  styleUrl: './controls.css',
})
export class Variation {
  readonly seed = input.required<number>();
  /** Name of the button. */
  readonly shuffle = input.required<string>();
  readonly hint = input('');
  readonly changed = output<number>();
  protected readonly id = nextId();
  protected readonly most = MAX_SEED;
  protected readonly random = randomSeed;

  protected read({ valueAsNumber }: HTMLInputElement): void {
    if (Number.isFinite(valueAsNumber)) this.changed.emit(Math.min(MAX_SEED, Math.max(0, Math.floor(valueAsNumber))));
  }
}

/** A colour to pick, with its name and its code. */
@Component({
  selector: 'wp-color',
  changeDetection: OnPush,
  template: `<label>
    <input #picker type="color" [attr.aria-label]="label()" [value]="color()" (input)="changed.emit(picker.value)" />@if (!quiet()) {
      <span>{{ label() }}</span>
    }
    <code>{{ color() }}</code>
  </label>`,
  styleUrl: './controls.css',
})
export class ColorPicker {
  readonly label = input.required<string>();
  readonly color = input.required<string>();
  /** The label is only for screen readers. */
  readonly quiet = input(false);
  readonly changed = output<string>();
}
