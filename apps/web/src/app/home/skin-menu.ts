import { ChangeDetectionStrategy, Component, type ElementRef, input, output, viewChild } from '@angular/core';
import { T } from '../language/t';

const GAP = 2;

/** What can be done with a skin of the list. The browser closes it with Escape or a click outside. */
@Component({
  selector: 'wp-skin-menu',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button #button type="button" class="icon" [attr.popovertarget]="'menu-' + id()" [attr.aria-label]="'More for {}' | t: name()">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 20 20"><path stroke-width="2.6" stroke-linecap="round" d="M4 10h.01M10 10h.01M16 10h.01" /></svg>
    </button>
    <div #menu popover [id]="'menu-' + id()" role="group" [attr.aria-label]="name()" (toggle)="place(button)">
      <button type="button" (click)="menu.hidePopover(); renamed.emit()">{{ 'Rename' | t }}</button>
      <button type="button" (click)="menu.hidePopover(); duplicated.emit()">{{ 'Duplicate' | t }}</button>
      <button type="button" (click)="menu.hidePopover(); saved.emit()">{{ 'Save project file' | t }}</button>
      <button type="button" (click)="menu.hidePopover(); deleted.emit()">{{ 'Delete' | t }}</button>
    </div>`,
  styleUrl: '../editor/menu.css',
})
export class SkinMenu {
  readonly id = input.required<string>();
  readonly name = input.required<string>();
  readonly renamed = output<void>();
  readonly duplicated = output<void>();
  readonly saved = output<void>();
  readonly deleted = output<void>();
  protected readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');

  /** Under its button, or over it where there is no room. */
  protected place(button: HTMLElement): void {
    const { right, top, bottom } = button.getBoundingClientRect();
    const { style, offsetWidth, offsetHeight } = this.menu().nativeElement;
    style.left = `${Math.max(GAP, right - offsetWidth)}px`;
    style.top = `${bottom + GAP + offsetHeight > innerHeight ? top - GAP - offsetHeight : bottom + GAP}px`;
  }
}
