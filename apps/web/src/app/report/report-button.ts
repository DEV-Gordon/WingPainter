import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { T } from '../language/t';
import { Reports } from './reports';

/** Next to an error. */
@Component({
  selector: 'wp-report-button',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button type="button" (click)="reports.asked.set(true)">{{ 'Report a problem' | t }}</button>`,
  styles: `
    button { padding: 2px 0; border: 0; background: transparent; color: var(--ink); font: inherit; text-decoration: underline; cursor: pointer; }
    @media (pointer: coarse) { button { min-height: 36px; } }
  `,
})
export class ReportButton {
  protected readonly reports = inject(Reports);
}
