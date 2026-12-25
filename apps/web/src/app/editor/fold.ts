import { ChangeDetectionStrategy, Component, computed, inject, Injectable, input, signal } from '@angular/core';
import { recall, remember } from '../look/remember';

const KEY = 'wingpainter-folded';

/** Which parts of the panels are folded in this browser. */
@Injectable({ providedIn: 'root' })
export class Folded {
  readonly #ids = signal<readonly string[]>(((found) => (Array.isArray(found) ? found.filter((id) => typeof id === 'string') : []))(recall(KEY)));

  has(id: string): boolean {
    return this.#ids().includes(id);
  }

  flip(id: string): void {
    this.#ids.update((ids) => (ids.includes(id) ? ids.filter((each) => each !== id) : [...ids, id]));
    remember(KEY, this.#ids());
  }
}

/** A part of a panel that folds with its title. What goes next to the title has the class `aside`. */
@Component({
  selector: 'wp-fold',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="head">
      <h3><button type="button" [attr.aria-expanded]="open()" (click)="folded.flip(part())"><svg aria-hidden="true" width="8" height="8" viewBox="0 0 8 8"><path [attr.d]="open() ? 'M1 2.5l3 3 3-3' : 'M2.5 1l3 3-3 3'" /></svg>{{ name() }}</button></h3>
      @if (open()) {
        <ng-content select=".aside" />
      }
    </div>
    @if (open()) {
      <ng-content />
    }`,
  styles: `
    .head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 4px 10px; min-height: 26px; }
    h3 { min-width: 0; font-size: 12px; }
    button { display: flex; align-items: center; gap: 7px; min-height: 26px; padding: 0; border: 0; background: transparent; font-weight: 700; text-align: left; }
    svg { flex: none; fill: none; stroke: currentColor; stroke-width: 1.5; }
    @media (pointer: coarse) { button { min-height: 36px; } }
  `,
})
export class Fold {
  protected readonly folded = inject(Folded);
  /** What it is remembered by. */
  readonly part = input.required<string>();
  readonly name = input.required<string>();
  protected readonly open = computed(() => !this.folded.has(this.part()));
}
