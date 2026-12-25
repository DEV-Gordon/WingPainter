import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { Look } from './look';
import { say } from '../language/language';

const SUN = 'M10 6.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7zM10 1.5v2M10 16.5v2M1.5 10h2M16.5 10h2M4 4l1.4 1.4M14.6 14.6L16 16M16 4l-1.4 1.4M5.4 14.6L4 16';
const MOON = 'M16.5 12A7 7 0 018 3.5 7 7 0 1016.5 12z';

@Component({
  selector: 'wp-look-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button" class="icon" [attr.aria-label]="label()" [title]="label()" (click)="look.flip()">
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20" stroke-linecap="round"><path [attr.d]="icon()" /></svg>
  </button>`,
})
export class LookButton {
  protected readonly look = inject(Look);
  protected readonly label = computed(() => (say(this.look.dark() ? 'Switch to light' : 'Switch to dark')));
  protected readonly icon = computed(() => (this.look.dark() ? SUN : MOON));
}
