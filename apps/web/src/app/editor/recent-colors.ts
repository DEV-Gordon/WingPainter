import { Injectable, signal } from '@angular/core';
import { recall, remember } from '../look/remember';

const KEY = 'wingpainter-colors';
/** Of these, the last ones that are not already at hand are shown. */
const MOST = 16;
export const SHOWN = 6;

const read = (): readonly string[] => {
  const found = recall(KEY);
  return Array.isArray(found) ? found.filter((color) => typeof color === 'string' && /^#[0-9a-f]{6}$/.test(color)).slice(0, MOST) : [];
};

/** The last colours that painted something in this browser, the newest first. */
@Injectable({ providedIn: 'root' })
export class RecentColors {
  readonly #all = signal(read());
  readonly all = this.#all.asReadonly();

  use(color: string | null | undefined): void {
    if (!color) return;
    const used = color.toLowerCase();
    if (this.#all()[0] === used) return;
    this.#all.update((all) => [used, ...all.filter((each) => each !== used)].slice(0, MOST));
    remember(KEY, this.#all());
  }
}
