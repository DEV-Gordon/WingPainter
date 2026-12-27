import { afterRenderEffect, ChangeDetectionStrategy, Component, effect, type ElementRef, inject, input, viewChildren } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { LanguageButton } from '../language/language-button';
import { say } from '../language/language';
import { T } from '../language/t';
import { LookButton } from '../look/look-button';
import { ReportButton } from '../report/report-button';
import { QUESTIONS } from './questions';

@Component({
  selector: 'wp-questions-page',
  imports: [T, RouterLink, LanguageButton, LookButton, ReportButton],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './questions-page.html',
  styleUrls: ['../credits/credits-page.css', './questions-page.css'],
})
export class QuestionsPage {
  readonly #router = inject(Router);
  /** The question of the address. */
  readonly id = input<string>();
  protected readonly groups = QUESTIONS;
  protected readonly all = viewChildren<ElementRef<HTMLDetailsElement>>('question');

  constructor() {
    effect(() => (document.title = say('Questions, WingPainter')));
    afterRenderEffect(() => {
      const asked = this.all().find(({ nativeElement }) => nativeElement.id === this.id())?.nativeElement;
      /* If it is open, it was opened here, in sight. */
      if (!asked || asked.open) return;
      asked.open = true;
      asked.scrollIntoView({ block: 'center' });
      asked.querySelector('summary')?.focus({ preventScroll: true });
    });
  }

  /** The address follows the last one that was opened, to paste it to somebody. */
  protected follow(id: string, open: boolean): void {
    if (open === (this.id() === id)) return;
    void this.#router.navigate(['/questions', ...(open ? [id] : [])], { replaceUrl: true });
  }
}
