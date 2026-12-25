import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { ProjectStore, type SavedSkin } from '../projects/project-store';

/** How a skin looked the last time, or its colours if it has not been opened since there are pictures. */
@Component({
  selector: 'wp-skin-picture',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (address()) {
      <img [src]="address()" alt="" width="320" height="180" />
    } @else {
      @for (color of skin().colors; track $index) {
        <span [style.background]="color"></span>
      }
    }`,
  styles: `
    :host { flex: none; display: flex; width: 112px; height: 63px; border-radius: 2px; overflow: hidden; background: var(--view); }
    img { width: 100%; height: 100%; }
    span { flex: 1; }
  `,
})
export class SkinPicture {
  readonly #store = inject(ProjectStore);
  readonly skin = input.required<SavedSkin>();
  protected readonly address = signal('');

  constructor() {
    effect((onCleanup) => {
      const { id } = this.skin();
      let made = '';
      let current = true;
      onCleanup(() => {
        current = false;
        URL.revokeObjectURL(made);
      });
      this.#store.loadPicture(id).then(
        (picture) => {
          if (!current) return;
          made = picture ? URL.createObjectURL(picture) : '';
          this.address.set(made);
        },
        (error: unknown) => console.warn('No picture.', error),
      );
    });
  }
}
