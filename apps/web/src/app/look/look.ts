import { Injectable, signal } from '@angular/core';

const KEY = 'wingpainter-look';

/** Dark or light. `index.html` sets the attribute before the first paint; this keeps it. */
@Injectable({ providedIn: 'root' })
export class Look {
  readonly #dark = signal(document.documentElement.dataset['look'] !== 'light');
  readonly dark = this.#dark.asReadonly();

  flip(): void {
    this.#dark.update((dark) => !dark);
    const look = this.#dark() ? 'dark' : 'light';
    document.documentElement.dataset['look'] = look;
    try {
      localStorage.setItem(KEY, look);
    } catch {
      /* Storage is blocked: it lasts for this visit. */
    }
  }
}
