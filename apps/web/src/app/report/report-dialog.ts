import { afterNextRender, ChangeDetectionStrategy, Component, computed, type ElementRef, inject, signal, viewChild } from '@angular/core';
import { say } from '../language/language';
import { T } from '../language/t';
import { browserOf, issueOf, reportOf } from './report-text';
import { Reports } from './reports';
import { VERSION } from './version';

/** A report that the user reads, changes and sends, or not. */
@Component({
  selector: 'wp-report-dialog',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<dialog #dialog aria-labelledby="report-title" (close)="reports.asked.set(false)">
    <div class="top">
      <h1 id="report-title">{{ 'Report a problem' | t }}</h1>
      <button type="button" class="icon" [attr.aria-label]="'Close' | t" (click)="dialog.close()">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"><path d="M3 3l14 14M17 3L3 17" /></svg>
      </button>
    </div>
    <div class="inside">
      <p id="report-about">{{ 'This is all the report says, and you can change it. Nothing is sent until you send it in GitHub, where anybody can read it.' | t }}</p>
      <textarea #field class="field" rows="13" spellcheck="false" [attr.aria-label]="'The report' | t" aria-describedby="report-about" [value]="start" (input)="text.set(field.value)"></textarea>
      <p class="quiet">{{ 'In GitHub you can add a picture of the problem, or the project file.' | t }}</p>
      <p role="status" [class.none]="!note()">{{ note() }}</p>
    </div>
    <div class="bottom">
      <button type="button" class="button" (click)="copy(field)">{{ 'Copy' | t }}</button>
      <a class="button main" [href]="issue().href" target="_blank" rel="noopener noreferrer">{{ 'Open in GitHub' | t }}</a>
    </div>
  </dialog>`,
  styleUrl: './report-dialog.css',
})
export class ReportDialog {
  protected readonly reports = inject(Reports);
  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  protected readonly start = reportOf({ version: VERSION, browser: browserOf(navigator), aircraft: this.reports.aircraft(), errors: this.reports.errors() }, say);
  protected readonly text = signal(this.start);
  protected readonly issue = computed(() => issueOf(this.text(), say('Problem in WingPainter'), say('(The rest did not fit. Copy the report and paste it here.)')));
  readonly #copied = signal('');
  protected readonly note = computed(() => (this.issue().whole ? '' : `${say('It is too long for GitHub to open it whole: copy it, and paste it there.')} `) + (this.#copied() === this.text() ? say('Copied.') : ''));

  constructor() {
    afterNextRender(() => {
      this.dialog().nativeElement.showModal();
      const field = this.dialog().nativeElement.querySelector('textarea')!;
      field.focus();
      /* Right under the question. */
      const place = this.start.indexOf('\n') + 2;
      field.setSelectionRange(place, place);
      field.scrollTop = 0;
    });
  }

  protected async copy(field: HTMLTextAreaElement): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.text());
      this.#copied.set(this.text());
    } catch {
      /* The browser does not let the page copy: it is ready for Ctrl+C. */
      field.focus();
      field.select();
    }
  }
}
