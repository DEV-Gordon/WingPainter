import { ChangeDetectionStrategy, Component, type ElementRef, output, viewChild, viewChildren } from '@angular/core';
import type { Quaternion } from 'three';
import { SIDES, type Side } from './viewer';
import { T } from '../language/t';

const NAMES: readonly { readonly side: Side; readonly name: string; readonly cube?: string }[] = [
  { side: 'nose', name: 'Nose' },
  { side: 'tail', name: 'Tail' },
  { side: 'left', name: 'Left', cube: 'Left|cube' },
  { side: 'right', name: 'Right', cube: 'Right|cube' },
  { side: 'top', name: 'Top' },
  { side: 'bottom', name: 'Belly' },
];
/** Half of its width, in pixels. */
const HALF = 22;

/** Says which side of the aircraft is in front, and goes to another one. A click on a face goes there; the keyboard gets a list. */
@Component({
  selector: 'wp-side-cube',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button #button type="button" class="cube" [attr.aria-label]="'Look from a side' | t" [title]="'Look from a side' | t" popovertarget="side-menu" (click)="press($event)">
      @for (face of faces; track face.side) {
        <span #face aria-hidden="true" [attr.data-side]="face.side" [attr.data-name]="(face.cube ?? face.name) | t"></span>
      }
    </button>
    <div #menu popover id="side-menu" role="group" [attr.aria-label]="'Look from' | t" (beforetoggle)="place(button)">
      @for (face of faces; track face.side) {
        <button type="button" (click)="menu.hidePopover(); look.emit(face.side)">{{ face.name | t }}</button>
      }
    </div>`,
  styleUrls: ['../editor/menu.css', './side-cube.css'],
})
export class SideCube {
  readonly look = output<Side>();
  protected readonly faces = NAMES;
  protected readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  protected readonly sides = viewChildren<ElementRef<HTMLElement>>('face');

  /** As the camera sees the aircraft. It changes with every picture, so it does not go through Angular. */
  turn(held: Quaternion): void {
    const back = held.clone().invert();
    for (const [i, { nativeElement }] of this.sides().entries()) {
      const { from, up } = SIDES[NAMES[i].side];
      const out = from.clone().applyQuaternion(back);
      const above = up.clone().applyQuaternion(back);
      const right = above.clone().cross(out);
      const shows = out.z > 0.02;
      nativeElement.hidden = !shows;
      /* On the page, y goes down. */
      if (shows) nativeElement.style.transform = `matrix(${[right.x, -right.y, -above.x, above.y, out.x * HALF, -out.y * HALF].map((n) => n.toFixed(4)).join()})`;
    }
  }

  protected press(event: MouseEvent): void {
    const side = event.detail && event.target instanceof HTMLElement ? event.target.dataset['side'] : undefined;
    if (!side) return;
    event.preventDefault();
    this.look.emit(side as Side);
  }

  protected place(button: HTMLElement): void {
    const { right, bottom } = button.getBoundingClientRect();
    const { style } = this.menu().nativeElement;
    style.left = `${Math.max(4, right - 110)}px`;
    style.top = `${bottom + 2}px`;
  }
}
