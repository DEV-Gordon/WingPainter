import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import type { Lettering } from '@wingpainter/engine';
import { FONT_NAMES, fontOf } from '../engine/fonts';
import { ColorPicker, Slider } from './controls';
import { T } from '../language/t';

/** These two are wider than the rest. */
const WIDE: Readonly<Record<string, number>> = { Cockpit: 18, Marker: 18 };

/** Font, colour and outline, for numbers and for texts. */
@Component({
  selector: 'wp-lettering-settings',
  imports: [T, ColorPicker, Slider],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="part">
      <div class="choices four" role="group" [attr.aria-label]="'Font' | t">
        @for (font of fonts; track font.name) {
          <button type="button" class="choice" [attr.aria-pressed]="value().font === font.name" (click)="changed.emit({ font: font.name })">
            <span class="letters" aria-hidden="true" [style.font]="font.css" [style.-webkit-text-stroke]="stroke()">{{ shown() }}</span>
            <span>{{ font.name | t }}</span>
          </button>
        }
      </div>
    </div>
    <div class="part">
      <wp-color [label]="'Color' | t" [color]="value().ink" (changed)="changed.emit({ ink: $event })" />
      @if (value().outline) {
        <wp-color [label]="'Outline color' | t" [color]="value().edge" (changed)="changed.emit({ edge: $event })" />
      }
      <wp-slider [label]="'Outline' | t" [value]="value().outline" [start]="start()" (changed)="changed.emit({ outline: $event })" />
    </div>`,
  styleUrl: './panel.css',
  styles: '.part:last-child { border-bottom: 1px solid var(--line); } .letters { display: flex; align-items: center; justify-content: center; overflow: hidden; background: var(--view); color: #f4f4f0; paint-order: stroke fill; white-space: nowrap; }',
})
export class LetteringSettings {
  readonly value = input.required<Lettering>();
  /** The text being written: the fonts show how it starts. */
  readonly text = input.required<string>();
  /** The outline that it begins with. */
  readonly start = input(0);
  readonly changed = output<Partial<Lettering>>();

  protected readonly fonts = FONT_NAMES.map((name) => ({ name, css: fontOf(name, WIDE[name] ?? 24) }));
  protected readonly shown = computed(() => (this.text().trim().split('\n')[0] || '07').slice(0, 3));
  protected readonly stroke = computed(() => (this.value().outline ? `2px ${this.value().edge}` : '0'));
}
