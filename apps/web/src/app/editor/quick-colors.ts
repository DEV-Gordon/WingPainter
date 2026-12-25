import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { T } from '../language/t';
import { RecentColors, SHOWN } from './recent-colors';

/** Colours to take with one click: those of the skin, and the last ones that painted. */
@Component({
  selector: 'wp-quick-colors',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="five" role="group" [attr.aria-label]="'Quick colors' | t">
      @for (color of colors(); track color) {
        <button type="button" [style.background]="color" [attr.aria-label]="'Use {}' | t: color" [title]="color" [attr.aria-pressed]="chosen() === color" (click)="picked.emit(color)"></button>
      }
    </div>
    @if (last().length) {
      <span class="quiet">{{ 'Recent colors' | t }}</span>
      <div class="six" role="group" [attr.aria-label]="'Recent colors' | t">
        @for (color of last(); track color) {
          <button type="button" [style.background]="color" [attr.aria-label]="'Use {}' | t: color" [title]="color" [attr.aria-pressed]="chosen() === color" (click)="picked.emit(color)"></button>
        }
      </div>
    }`,
  styles: `
    :host { display: grid; gap: 6px; }
    div { display: grid; gap: 6px; }
    .five { grid-template-columns: repeat(5, minmax(0, 1fr)); }
    .six { grid-template-columns: repeat(6, minmax(0, 1fr)); }
    button { height: 24px; padding: 0; border: 1px solid var(--line2); }
    button[aria-pressed='true'] { border: 2px solid var(--accent); }
    .quiet { color: var(--muted); }
    @media (pointer: coarse) { button { height: 36px; } }
  `,
})
export class QuickColors {
  readonly #recent = inject(RecentColors);
  readonly colors = input.required<readonly string[]>();
  readonly chosen = input('');
  readonly picked = output<string>();
  protected readonly last = computed(() => this.#recent.all().filter((color) => !this.colors().includes(color)).slice(0, SHOWN));
}
