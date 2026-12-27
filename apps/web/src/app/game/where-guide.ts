import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { T } from '../language/t';

/* Drawings of our own, on 64 × 44. */
const LIST = { fill: 'M4 4h56v36H4z', line: 'M4 14h56M12 9h14M12 33h22', mark: 'M10 19h30v8H10z', hand: true };
const ICON = { fill: 'M4 4h56v36H4z', line: 'M12 32h12M36 14h16M36 20h10', mark: 'M12 12h12v14H12z', hand: true };
const MENU = { fill: 'M14 3h36v38H14z', line: 'M20 10h18M20 34h14', mark: 'M18 17h28v10H18z', hand: true };
const FOLDER = { fill: 'M10 38V8h16l5 6h23v24z', line: 'M10 19h44', mark: 'M25 29l5 5 10-10', hand: false };

const WAYS = [
  { name: 'Steam', steps: [{ ...LIST, text: 'In your library, right click War Thunder.' }, { ...MENU, text: 'Press Manage, and then Browse local files.' }] },
  { name: 'Launcher of Gaijin', steps: [{ ...ICON, text: 'On the desktop, right click the icon of War Thunder.' }, { ...MENU, text: 'Press Open file location.' }] },
] as const;

/** Where the folder of the game is. The button that asks for it goes right after. */
@Component({
  selector: 'wp-where-guide',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="segments" role="group" [attr.aria-label]="'How you play' | t">
      @for (way of ways; track way.name) {
        <button type="button" [attr.aria-pressed]="chosen() === way" (click)="chosen.set(way)">{{ way.name | t }}</button>
      }
    </div>
    <ol>
      @for (step of [...chosen().steps, last]; track step.text) {
        <li>
          <svg aria-hidden="true" width="64" height="44" viewBox="0 0 64 44"><path class="fill" [attr.d]="step.fill" /><path [attr.d]="step.line" /><path class="mark" [attr.d]="step.mark" />@if (step.hand) {<path class="hand" d="M40 22l11 5-5 2-2 5z" />}</svg>
          <span>{{ step.text | t }}</span>
        </li>
      }
    </ol>`,
  styles: `
    .segments button { flex: 1; }
    ol { margin: 10px 0; padding: 0; list-style: none; }
    li { display: flex; align-items: center; gap: 12px; }
    li + li { margin-top: 8px; }
    svg { flex: none; fill: none; stroke: currentColor; stroke-width: 1.5; }
    .fill { fill: var(--rowsel); }
    .mark { stroke: var(--accent); stroke-width: 2; }
    .hand { fill: var(--ink); stroke: var(--panel); stroke-width: 1; }
  `,
})
export class WhereGuide {
  protected readonly ways = WAYS;
  protected readonly last = { ...FOLDER, text: 'The folder that opens is the one. Come back here and choose it.' };
  protected readonly chosen = signal<(typeof WAYS)[number]>(WAYS[0]);
}
