import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { recall, remember } from '../look/remember';

const KEY = 'wingpainter-copied-colors';
const MOST = 8;
/** How long it says that they were copied. */
const SAID = 4000;

const read = (): readonly string[] => {
  const found = recall(KEY);
  return Array.isArray(found) ? found.filter((color) => typeof color === 'string' && /^#[0-9a-f]{6}$/.test(color)).slice(0, MOST) : [];
};

/** The colours of a camouflage, to paste them in another one. This browser keeps them, also for other tabs. */
@Injectable({ providedIn: 'root' })
export class CopiedColors {
  readonly #colors = signal(read());
  readonly colors = this.#colors.asReadonly();
  /** A moment ago. */
  readonly just = signal(false);
  #said = 0;

  constructor() {
    const hear = (event: StorageEvent) => void (event.key === KEY && this.#colors.set(read()));
    window.addEventListener('storage', hear);
    inject(DestroyRef).onDestroy(() => window.removeEventListener('storage', hear));
  }

  copy(colors: readonly string[]): void {
    this.#colors.set(colors);
    remember(KEY, colors);
    this.just.set(true);
    clearTimeout(this.#said);
    this.#said = window.setTimeout(() => this.just.set(false), SAID);
  }
}
