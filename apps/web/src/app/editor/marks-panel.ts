import { afterNextRender, ChangeDetectionStrategy, Component, type ElementRef, inject, Injector, input, signal, viewChild } from '@angular/core';
import type { Mark, MarkImage, MarksLayer } from '@wingpainter/engine';
import { SAMPLES } from '../engine/samples';
import { setOpacity } from '../projects/edits';
import { editImage, editItem, editText, labelOf, LONGEST_TEXT, MOST_LINES, moveItem } from '../projects/mark-edits';
import { ColorPicker, Slider } from './controls';
import { LetteringSettings } from './lettering-settings';
import { MarkPicture } from './mark-picture';
import { Marks } from './marks';
import { OpenSkin } from './open-skin';
import { Where } from './where';
import { T } from '../language/t';
import { say } from '../language/language';
import { placeName } from '../language/names';

@Component({
  selector: 'wp-marks-panel',
  imports: [T, ColorPicker, LetteringSettings, MarkPicture, Slider, Where],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './marks-panel.html',
  styleUrls: ['./panel.css', './marks-panel.css'],
})
export class MarksPanel {
  readonly #injector = inject(Injector);
  protected readonly skin = inject(OpenSkin);
  protected readonly marks = inject(Marks);
  readonly layer = input.required<MarksLayer>();

  protected readonly words = viewChild<ElementRef<HTMLTextAreaElement>>('words');
  protected readonly over = signal(false);
  protected readonly samples = SAMPLES.map(({ id, name }) => ({ id, name, mark: { id: `sample-${id}`, places: [], image: { source: `sample:${id}`, shape: 'Original' } } satisfies Mark }));
  protected readonly shapes: readonly MarkImage['shape'][] = ['Original', 'Square', 'Circle'];
  protected readonly longest = LONGEST_TEXT;
  protected readonly labelOf = labelOf;
  protected readonly moveItem = moveItem;
  protected readonly editItem = editItem;
  protected readonly editImage = editImage;
  protected readonly editText = editText;
  protected readonly setOpacity = setOpacity;

  protected noteOf({ places }: Mark): string {
    return places.length === 0 ? say('Not placed') : places.length === 1 ? placeName(places[0].name) : say('{} places', places.length);
  }

  /** Ready to be written over. */
  protected addText(): void {
    this.marks.addText();
    afterNextRender(
      () => {
        const words = this.words()?.nativeElement;
        words?.focus();
        words?.select();
      },
      { injector: this.#injector },
    );
  }

  /** A new line in the middle would push the last one out. */
  protected enter(event: Event, { value }: HTMLTextAreaElement): void {
    if (value.split('\n').length >= MOST_LINES) event.preventDefault();
  }

  protected write(item: Mark, area: HTMLTextAreaElement): void {
    this.skin.edit(editText(item.id, { value: area.value }));
    /* Of a longer text that is pasted, the first six lines stay. */
    const kept = this.marks.item()?.text?.value;
    if (kept !== undefined && kept !== area.value) area.value = kept;
  }

  protected chosen(input: HTMLInputElement): File[] {
    const files = [...(input.files ?? [])];
    /* So that the same file can be chosen again. */
    input.value = '';
    return files;
  }

  protected drag(event: DragEvent): void {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    this.over.set(true);
  }

  protected drop(event: DragEvent): void {
    this.over.set(false);
    const files = [...(event.dataTransfer?.files ?? [])];
    if (!files.length) return;
    event.preventDefault();
    void this.marks.addFiles(files);
  }
}
