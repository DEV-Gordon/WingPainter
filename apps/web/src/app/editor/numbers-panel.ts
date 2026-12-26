import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import type { NumbersLayer } from '@wingpainter/engine';
import { setOpacity } from '../projects/edits';
import { editNumbers, LONGEST_NUMBER } from '../projects/mark-edits';
import { Slider } from './controls';
import { LetteringSettings } from './lettering-settings';
import { OpenSkin } from './open-skin';
import { Where } from './where';
import { T } from '../language/t';

@Component({
  selector: 'wp-numbers-panel',
  imports: [T, LetteringSettings, Slider, Where],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="part">
      <label class="row">
        {{ 'Text' | t }}
        <input #text type="text" class="field text" autocomplete="off" [maxLength]="longest" [value]="layer().text" (input)="skin.edit(editNumbers({ text: text.value }))" />
      </label>
    </div>
    <wp-lettering-settings [value]="layer()" [text]="layer().text" [start]="skin.platform()?.start?.outline ?? 0" (changed)="skin.edit(editNumbers($event))" />
    <wp-where />
    <div class="part">
      <wp-slider [label]="'Opacity' | t" [value]="layer().opacity ?? 100" [start]="100" (changed)="skin.edit(setOpacity(layer().id, $event))" />
    </div>`,
  styleUrl: './panel.css',
  styles: '.row .text { height: 30px; padding: 0 8px; font-size: 14px; font-weight: 700; }',
})
export class NumbersPanel {
  protected readonly skin = inject(OpenSkin);
  readonly layer = input.required<NumbersLayer>();
  protected readonly longest = LONGEST_NUMBER;
  protected readonly editNumbers = editNumbers;
  protected readonly setOpacity = setOpacity;
}
