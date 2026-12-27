import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { T } from '../language/t';
import { AllSkins } from '../projects/all-skins';
import { isWorthCopying, lastCopy, noteCopy } from '../projects/last-copy';
import { SkinShelf } from './skin-shelf';

/** Under the list of skins: all of them to a file, and back. */
@Component({
  selector: 'wp-keep-skins',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (offers()) {
      <p class="offer">
        <span>{{ 'Your skins are only in this browser. Save a copy.' | t }}</span>
        <button type="button" class="icon" [attr.aria-label]="'Close' | t" (click)="close()">
          <svg aria-hidden="true" width="12" height="12" viewBox="0 0 20 20"><path d="M3 3l14 14M17 3L3 17" /></svg>
        </button>
      </p>
    }
    <div class="does">
      <button type="button" class="button" [disabled]="!!all.busy()" (click)="save()">{{ 'Save all my skins' | t }}</button>
      <label class="button file" [class.off]="all.busy()">
        {{ 'Recover skins' | t }}
        <input #file type="file" accept=".zip,.wingpainter" [disabled]="!!all.busy()" (change)="recover(file)" />
      </label>
    </div>
    <p role="status" [class.none]="!all.busy() && !all.note()">{{ all.busy() || all.note() }}</p>
    @if (all.problem()) {
      <p class="bad" role="alert">{{ all.problem() }}</p>
    }`,
  styleUrl: './keep-skins.css',
})
export class KeepSkins {
  protected readonly all = inject(AllSkins);
  readonly #shelf = inject(SkinShelf);
  readonly #since = signal(lastCopy());
  protected readonly offers = computed(() => !this.all.busy() && isWorthCopying(this.#shelf.skins(), this.#since()));

  protected close(): void {
    noteCopy();
    this.#since.set(lastCopy());
  }

  protected async save(): Promise<void> {
    await this.all.save();
    this.#since.set(lastCopy());
  }

  protected async recover(input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    await this.all.recover(file);
    await this.#shelf.read();
    this.#since.set(lastCopy());
  }
}
