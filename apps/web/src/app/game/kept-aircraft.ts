import { ChangeDetectionStrategy, Component, effect, type ElementRef, inject, signal, viewChild } from '@angular/core';
import { PlatformCatalog } from '../catalogue/platform-catalog';

/** Says how much room the aircraft read from the game take, and frees it. */
@Component({
  selector: 'wp-kept-aircraft',
  host: { '(document:keydown.escape)': 'keepThem()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './kept-aircraft.html',
  styleUrl: './kept-aircraft.css',
})
export class KeptAircraftRow {
  readonly #catalog = inject(PlatformCatalog);
  protected readonly text = signal('');
  protected readonly asking = signal(false);
  protected readonly problem = signal(false);
  protected readonly opener = viewChild<ElementRef<HTMLElement>>('opener');
  protected readonly keeper = viewChild<ElementRef<HTMLElement>>('keeper');

  constructor() {
    /* The question takes the keyboard, on the answer that loses nothing. */
    effect(() => this.keeper()?.nativeElement.focus());
    void this.#look();
  }

  async #look(): Promise<void> {
    try {
      const { count, bytes } = await this.#catalog.keptSize();
      this.text.set(count ? `${count} aircraft from your game ${count === 1 ? 'is' : 'are'} kept in this browser: ${Math.max(1, Math.round(bytes / 1e6))} MB.` : '');
    } catch (error) {
      console.warn('The aircraft that are kept cannot be counted.', error);
    }
  }

  protected ask(): void {
    this.problem.set(false);
    this.asking.set(true);
  }

  protected keepThem(): void {
    if (!this.asking()) return;
    this.asking.set(false);
    setTimeout(() => this.opener()?.nativeElement.focus());
  }

  protected async drop(): Promise<void> {
    try {
      await this.#catalog.dropKept();
      this.asking.set(false);
      await this.#look();
    } catch (error) {
      console.warn('Not deleted.', error);
      this.problem.set(true);
    }
  }
}
