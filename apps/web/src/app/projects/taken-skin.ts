import { Injectable, signal } from '@angular/core';
import type { Outline, Platform, Project } from '@wingpainter/engine';
import type { Images } from './project-zip';

/** A skin on its way to another aircraft. */
export interface Taken {
  readonly project: Project;
  readonly images: Images;
  readonly from: Platform;
  /** Where the parts of that aircraft end, if the skin has shapes that go by them. */
  readonly was: Outline | null;
}

/** From the editor to the list of aircraft, while the user chooses one. */
@Injectable({ providedIn: 'root' })
export class TakenSkin {
  readonly #skin = signal<Taken | null>(null);
  readonly skin = this.#skin.asReadonly();

  take(skin: Taken): void {
    this.#skin.set(skin);
  }

  drop(): void {
    this.#skin.set(null);
  }
}
