import { ChangeDetectionStrategy, Component, type ElementRef, inject, output, viewChild } from '@angular/core';
import { MOST_PAINTS } from '../projects/paint-edits';
import { Marks } from './marks';
import { OpenSkin } from './open-skin';
import { Painting } from './painting';
import { T } from '../language/t';

/** What can be added to the skin. The browser closes it with Escape or a click outside. */
@Component({
  selector: 'wp-add-menu',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button #button type="button" class="icon" popovertarget="add-menu" [attr.aria-label]="'Add' | t" [title]="'Add' | t" [disabled]="!skin.project()">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"><path stroke-width="2" d="M10 3v14M3 10h14" /></svg>
    </button>
    <div #menu popover id="add-menu" role="group" [attr.aria-label]="'Add' | t" (beforetoggle)="place(button)">
      <button type="button" [disabled]="painting.full()" [title]="painting.full() ? ('Up to {} paint layers' | t: most) : ''" (click)="menu.hidePopover(); painting.addLayer()">{{ 'Paint layer' | t }} @if (painting.full()) { <kbd>{{ '{} of {}' | t: most : most }}</kbd> }</button>
      <button type="button" (click)="menu.hidePopover(); addText()">{{ 'Text' | t }}</button>
      <label>
        {{ 'Image' | t }}
        <input #file type="file" accept="image/*" multiple (change)="addImages(file)" />
      </label>
      <button type="button" (click)="menu.hidePopover(); skinWanted.emit()">{{ 'Skin from your game' | t }}</button>
    </div>`,
  styleUrl: './menu.css',
})
export class AddMenu {
  protected readonly skin = inject(OpenSkin);
  protected readonly painting = inject(Painting);
  readonly #marks = inject(Marks);
  readonly skinWanted = output();
  protected readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  protected readonly most = MOST_PAINTS;

  protected place(button: HTMLElement): void {
    const { right, bottom } = button.getBoundingClientRect();
    const { style } = this.menu().nativeElement;
    style.left = `${Math.max(4, right - 150)}px`;
    style.top = `${bottom + 2}px`;
  }

  protected addText(): void {
    this.skin.selected.set('marks');
    this.#marks.addText();
  }

  protected addImages(input: HTMLInputElement): void {
    const files = [...(input.files ?? [])];
    /* So that the same file can be chosen again. */
    input.value = '';
    this.menu().nativeElement.hidePopover();
    this.skin.selected.set('marks');
    void this.#marks.addFiles(files);
  }
}
