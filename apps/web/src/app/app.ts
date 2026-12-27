import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ReportDialog } from './report/report-dialog';
import { Reports } from './report/reports';

@Component({
  selector: 'wp-root',
  imports: [RouterOutlet, ReportDialog],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet />
    @if (reports.asked()) {
      @defer (on immediate) {
        <wp-report-dialog />
      }
    }`,
})
export class App {
  protected readonly reports = inject(Reports);

  constructor() {
    this.reports.listen();
  }
}
