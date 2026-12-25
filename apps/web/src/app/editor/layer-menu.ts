import { ChangeDetectionStrategy, Component, computed, type ElementRef, inject, input, output, viewChild } from '@angular/core';
import type { Layer } from '@wingpainter/engine';
import { mergeTarget } from '../projects/paint-edits';
import { T } from '../language/t';
import { OpenSkin } from './open-skin';
import { Painting } from './painting';

const GAP = 2;

/** What can be done with a layer. The browser closes it with Escape or a click outside. */
@Component({
  selector: 'wp-layer-menu',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button #button type="button" class="icon" [attr.popovertarget]="'layer-' + layer().id" [attr.aria-label]="'More for {}' | t: name()" [title]="'More' | t">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"><path stroke-width="2.6" stroke-linecap="round" d="M4 10h.01M10 10h.01M16 10h.01" /></svg>
    </button>
    <div #menu popover [id]="'layer-' + layer().id" role="group" [attr.aria-label]="name()" (toggle)="place()">
      @if (layer().kind === 'paint') {
        <button type="button" (click)="menu.hidePopover(); renamed.emit()">{{ 'Rename' | t }}</button>
        <button type="button" [disabled]="painting.full()" (click)="menu.hidePopover(); choose(); painting.duplicate()">{{ 'Duplicate' | t }}</button>
        <button type="button" [disabled]="!below()" (click)="menu.hidePopover(); choose(); painting.merge()">{{ 'Merge down' | t }}</button>
      }
      <button type="button" (click)="menu.hidePopover(); choose(); skin.alone.set(true)">{{ 'Show only this layer' | t }}</button>
      @if (layer().kind !== 'base') {
        <button type="button" (click)="menu.hidePopover(); skin.remove(layer().id)">{{ 'Delete' | t }} <kbd>{{ 'Del' | t }}</kbd></button>
      }
    </div>`,
  styleUrl: './menu.css',
})
export class LayerMenu {
  protected readonly skin = inject(OpenSkin);
  protected readonly painting = inject(Painting);
  readonly layer = input.required<Layer>();
  readonly name = input.required<string>();
  readonly renamed = output();
  protected readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  protected readonly button = viewChild.required<ElementRef<HTMLElement>>('button');
  protected readonly below = computed(() => {
    const project = this.skin.project();
    return !!project && !!mergeTarget(project, this.layer().id);
  });
  /** Where the right button was pressed. Null for its own button. */
  #at: { readonly x: number; readonly y: number } | null = null;

  /** Opens it where the mouse is. */
  open(at: { readonly x: number; readonly y: number }): void {
    this.#at = at;
    this.menu().nativeElement.showPopover();
    this.menu().nativeElement.querySelector('button')?.focus();
  }

  protected choose(): void {
    this.skin.selected.set(this.layer().id);
  }

  /** Under its button or the mouse, or over it where there is no room. */
  protected place(): void {
    if (!this.menu().nativeElement.matches(':popover-open')) return void (this.#at = null);
    this.#put(this.#at ? { left: this.#at.x, top: this.#at.y, bottom: this.#at.y } : this.button().nativeElement.getBoundingClientRect());
  }

  #put({ left, top, bottom }: Pick<DOMRect, 'left' | 'top' | 'bottom'>): void {
    const { style, offsetWidth, offsetHeight } = this.menu().nativeElement;
    style.left = `${Math.max(GAP, Math.min(left, innerWidth - offsetWidth - GAP))}px`;
    style.top = `${bottom + GAP + offsetHeight > innerHeight ? Math.max(GAP, top - GAP - offsetHeight) : bottom + GAP}px`;
  }
}
