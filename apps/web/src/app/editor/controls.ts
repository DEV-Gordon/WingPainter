import { ChangeDetectionStrategy, Component, computed, effect, type ElementRef, input, output, viewChild } from '@angular/core';
import { MAX_SEED, randomSeed } from '../projects/edits';
import { readNumber } from '../projects/measures';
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

/** Name, slider and value: a percentage, unless `text` says otherwise. The value can be written too. */
@Component({
  selector: 'wp-slider',
  imports: [T],
  changeDetection: OnPush,
  template: `<label [for]="id">{{ label() }}</label>
    <input #slider type="range" [id]="id" [min]="min()" [max]="max()" [step]="step()" [value]="value()" [attr.aria-valuetext]="shown()" [title]="start() === undefined ? '' : ('Double click: back to the start' | t)" (input)="changed.emit(+slider.value)" (dblclick)="restart(slider)" />
    <input #exact type="text" class="exact" autocomplete="off" spellcheck="false" maxlength="12" [attr.aria-label]="'{}, exact value' | t: label()" [value]="shown()" (focus)="exact.select()" (keydown.enter)="accept(exact); exact.select()" (keydown.escape)="exact.value = shown(); exact.select()" (blur)="accept(exact)" />`,
  styleUrl: './controls.css',
})
export class Slider {
  readonly label = input.required<string>();
  readonly value = input.required<number>();
  readonly min = input(0);
  readonly max = input(100);
  readonly step = input(1);
  readonly text = input<string>();
  /** The value that it begins with. A double click goes back to it. */
  readonly start = input<number>();
  /** The value that a text says, next to what was shown. Null if it makes no sense. */
  readonly read = input<(text: string, shown: string) => number | null>((text) => {
    const value = readNumber(text);
    return value === null ? null : Math.round(value / this.step()) * this.step();
  });
  readonly changed = output<number>();
  protected readonly shown = computed(() => this.text() ?? `${this.value()}%`);
  protected readonly id = nextId();

  protected restart(slider: HTMLInputElement): void {
    const start = this.start();
    if (start === undefined) return;
    /* The clicks moved it, and it may be told a value that it already had. */
    slider.value = `${start}`;
    this.changed.emit(start);
  }

  protected accept(field: HTMLInputElement): void {
    const written = field.value;
    /* If nothing changes, or not to what was written, it says what there is. */
    field.value = this.shown();
    if (written.trim() === this.shown()) return;
    const value = this.read()(written, this.shown());
    if (value !== null) this.changed.emit(Math.min(this.max(), Math.max(this.min(), value)));
  }
}

/** The number a design comes from, and a button for another one. */
@Component({
  selector: 'wp-variation',
  imports: [T],
  changeDetection: OnPush,
  template: `<label [for]="id">{{ label() || ('Variation' | t) }}</label>
    <input #field type="number" class="field" [id]="id" min="0" [max]="most" [value]="seed()" (input)="read(field)" (blur)="field.value = '' + seed()" />
    <button type="button" class="button" [attr.aria-label]="shuffle()" [title]="shuffle() + hint()" (click)="changed.emit(random())">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"><path d="M2 5h3c5 0 5 10 10 10h3M2 15h3c2 0 3-1.5 4-3.5M11 8.5C12 6.5 13 5 15 5h3M15.5 2.5L18 5l-2.5 2.5M15.5 12.5L18 15l-2.5 2.5" /></svg>
    </button>`,
  styleUrl: './controls.css',
})
export class Variation {
  readonly seed = input.required<number>();
  readonly label = input('');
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
    <input #picker type="color" [attr.aria-label]="label()" [value]="color()" (input)="changed.emit(picker.value)" (change)="chosen.emit(picker.value)" />@if (!quiet()) {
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
  /** The one that was looked for. */
  readonly chosen = output<string>();
}
