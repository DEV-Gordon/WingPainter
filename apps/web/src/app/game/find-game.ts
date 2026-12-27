import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, linkedSignal } from '@angular/core';
import { InstalledGame } from './installed-game';
import { WhereGuide } from './where-guide';
import { ReportButton } from '../report/report-button';
import { T } from '../language/t';

type More = '' | 'where' | 'safe' | 'ways';

/** Asks for the folder of the game, and says what became of it. */
@Component({
  selector: 'wp-find-game',
  imports: [T, NgTemplateOutlet, ReportButton, WhereGuide],
  host: { '[class.main]': 'main()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './find-game.html',
  styleUrl: './find-game.css',
})
export class FindGame {
  protected readonly game = inject(InstalledGame);
  /** A phone or a tablet, where the game cannot be. An iPad says it is a Mac, but no Mac has a touch screen. */
  protected readonly away = /Android|iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
  /** It is what the user has to do next. */
  readonly main = input(false);
  /** Whether a folder can be dropped on the page where this is. */
  readonly drops = input(false);
  /** What is open under the links. A folder that was no good opens the other ways. */
  protected readonly open = linkedSignal<More>(() => (this.game.problem() ? 'ways' : ''));

  protected flip(what: More): void {
    this.open.update((open) => (open === what ? '' : what));
  }

  protected choose(chooser: HTMLInputElement): void {
    const files = [...(chooser.files ?? [])];
    chooser.value = '';
    if (files.length) void this.game.use(files);
  }
}
