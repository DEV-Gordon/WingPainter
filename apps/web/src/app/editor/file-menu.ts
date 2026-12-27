import { ChangeDetectionStrategy, Component, type ElementRef, inject, input, output, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { T } from '../language/t';
import { Reports } from '../report/reports';

/** New skin, project files, the list of keys, the quick guide, the questions in a tab of their own, a report, and the way to another aircraft. The browser closes it with Escape or a click outside. */
@Component({
  selector: 'wp-file-menu',
  imports: [T, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button #button type="button" class="file" popovertarget="file-menu" [disabled]="disabled()">{{ 'File' | t }}</button>
    <div #menu popover id="file-menu" role="group" [attr.aria-label]="'File' | t" (beforetoggle)="place(button)">
      <button type="button" (click)="menu.hidePopover(); started.emit()">{{ 'New skin' | t }}</button>
      <label>
        {{ 'Open project file' | t }}
        <input #file type="file" accept=".wingpainter,.zip" (change)="open(file)" />
      </label>
      <button type="button" (click)="menu.hidePopover(); saved.emit()">{{ 'Save project file' | t }} <kbd>Ctrl+S</kbd></button>
      <button type="button" (click)="menu.hidePopover(); copied.emit()">{{ 'Duplicate this skin' | t }}</button>
      <button type="button" (click)="menu.hidePopover(); taken.emit()">{{ 'Use on another aircraft' | t }}</button>
      <a routerLink="/" (click)="menu.hidePopover()">{{ 'My skins' | t }}</a>
      <button type="button" (click)="menu.hidePopover(); keysAsked.emit()">{{ 'Keys' | t }} <kbd>?</kbd></button>
      <button type="button" (click)="menu.hidePopover(); guided.emit()">{{ 'Quick guide' | t }}</button>
      <a routerLink="/questions" target="_blank" (click)="menu.hidePopover()">{{ 'Questions' | t }}</a>
      <button type="button" (click)="menu.hidePopover(); reports.asked.set(true)">{{ 'Report a problem' | t }}</button>
    </div>`,
  styles: `
    .file { height: 30px; padding: 0 8px; border: 0; background: transparent; }
    [popover] > * { min-width: 210px; }
    @media (pointer: coarse) { .file { min-height: 40px; } }
  `,
  styleUrl: './menu.css',
})
export class FileMenu {
  protected readonly reports = inject(Reports);
  readonly disabled = input(false);
  readonly started = output<void>();
  readonly opened = output<File>();
  readonly saved = output<void>();
  readonly taken = output<void>();
  readonly copied = output<void>();
  readonly keysAsked = output<void>();
  readonly guided = output<void>();
  protected readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');

  protected place(button: HTMLElement): void {
    const { left, bottom } = button.getBoundingClientRect();
    const { style } = this.menu().nativeElement;
    style.left = `${left}px`;
    style.top = `${bottom + 2}px`;
  }

  protected open(input: HTMLInputElement): void {
    const file = input.files?.[0];
    /* So that the same file can be opened again. */
    input.value = '';
    this.menu().nativeElement.hidePopover();
    if (file) this.opened.emit(file);
  }
}
