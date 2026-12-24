import { ChangeDetectionStrategy, Component, type ElementRef, input, output, viewChild } from '@angular/core';

/** New skin, and project files. The browser closes it with Escape or a click outside. */
@Component({
  selector: 'wp-file-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button #button type="button" class="file" popovertarget="file-menu" [disabled]="disabled()">File</button>
    <div #menu popover id="file-menu" role="group" aria-label="File" (beforetoggle)="place(button)">
      <button type="button" (click)="menu.hidePopover(); started.emit()">New skin</button>
      <label>
        Open project file
        <input #file type="file" accept=".wingpainter,.zip" (change)="open(file)" />
      </label>
      <button type="button" (click)="menu.hidePopover(); saved.emit()">Save project file <kbd>Ctrl+S</kbd></button>
    </div>`,
  styles: `
    .file { height: 30px; padding: 0 8px; border: 0; background: transparent; }
    [popover] { position: fixed; inset: auto; margin: 0; padding: 4px 0; border: 1px solid var(--line2); border-radius: 2px; background: var(--panel); color: var(--ink); }
    [popover] > * { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 24px; width: 100%; min-width: 210px; min-height: 32px; padding: 0 12px; border: 0; background: transparent; cursor: pointer; }
    [popover] > *:is(:hover, :focus-visible, :focus-within) { background: var(--rowsel); }
    label:has(:focus-visible) { outline: 2px solid var(--ink); outline-offset: -2px; }
    input { position: absolute; inset: 0; width: 100%; opacity: 0; cursor: pointer; }
    input::file-selector-button { cursor: pointer; }
    kbd { font: inherit; color: var(--muted); }
    @media (pointer: coarse) { .file, [popover] > * { min-height: 40px; } }
  `,
})
export class FileMenu {
  readonly disabled = input(false);
  readonly started = output<void>();
  readonly opened = output<File>();
  readonly saved = output<void>();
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
