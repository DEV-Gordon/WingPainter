import { computed, inject, Injectable, linkedSignal } from '@angular/core';
import { editUnderside } from '../projects/edits';
import { heightAt } from '../projects/underside';
import type { Pick } from '../viewer/shape';
import { OpenSkin } from './open-skin';

/** Puts the edge of the underside where the user clicks on the aircraft, to match that of the skin of the game. */
@Injectable()
export class UndersideMark {
  readonly #skin = inject(OpenSkin);
  /** The next click on the aircraft says where. Another skin or another layer forgets it. */
  readonly #waiting = linkedSignal({ source: () => `${this.#skin.project()?.id} ${this.#skin.selected()}`, computation: () => false });
  readonly waiting = computed(() => this.#waiting());

  flip(): void {
    this.#waiting.update((waiting) => !waiting);
  }

  stop(): void {
    this.#waiting.set(false);
  }

  /** Outside the aircraft, it goes on waiting. */
  click(pick: Pick | null): void {
    const platform = this.#skin.platform();
    if (!pick || !platform) return;
    this.#skin.edit(editUnderside({ height: heightAt(platform.edge, pick.point[1]) }), true);
    this.stop();
  }
}
