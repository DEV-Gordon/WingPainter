import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { InstalledGame } from './installed-game';
import { T } from '../language/t';

/** Asks for the folder of the game, and says what became of it. */
@Component({
  selector: 'wp-find-game',
  imports: [T, NgTemplateOutlet],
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

  protected choose(chooser: HTMLInputElement): void {
    const files = [...(chooser.files ?? [])];
    chooser.value = '';
    if (files.length) void this.game.use(files);
  }
}
