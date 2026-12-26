import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { PARTS, partsOf, type Areas } from '@wingpainter/engine';
import { withPart } from '../projects/edits';
import { T } from '../language/t';

/** The parts of the aircraft that something goes on: as many as they want, and one at least. */
@Component({
  selector: 'wp-parts',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="zones" role="group" [attr.aria-label]="'Where' | t">
    @for (part of parts(); track part.name) {
      <label class="button" [class.on]="part.on" [title]="part.last ? ('Choose another one first' | t) : ''">
        <input #on type="checkbox" [checked]="part.on" [disabled]="part.last" (change)="changed.emit(withPart(area(), part.name, on.checked))" />
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 14 14">
          <rect x=".5" y=".5" width="13" height="13" rx="2" />
          @if (part.on) {
            <path d="M3 7.5l3 3 5.5-7" />
          }
        </svg>
        {{ part.name | t }}
      </label>
    }
  </div>`,
  /* As in the places of the numbers. The box itself is over all of it, and is not seen. */
  styles: `
    :host { display: block; }
    .zones { display: flex; gap: 6px; }
    .button { position: relative; flex: 1 1 auto; justify-content: flex-start; gap: 6px; padding: 0 6px; white-space: nowrap; cursor: pointer; }
    .button:has(:disabled) { cursor: default; }
    .button:has(:focus-visible) { outline: 2px solid var(--accent); outline-offset: 2px; }
    input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: inherit; }
    svg { flex: none; }
    rect { fill: var(--btn); }
    path { stroke: var(--selink); stroke-width: 2; }
    .on { background: var(--rowsel); }
    .on rect { fill: var(--sel); }
  `,
})
export class Parts {
  readonly area = input.required<Areas>();
  readonly changed = output<Areas>();
  protected readonly parts = computed(() => {
    const chosen = partsOf(this.area());
    return PARTS.map((name) => ({ name, on: chosen.includes(name), last: chosen.length === 1 && chosen[0] === name }));
  });
  protected readonly withPart = withPart;
}
