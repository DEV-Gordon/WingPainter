import { ChangeDetectionStrategy, Component, type ElementRef, viewChild } from '@angular/core';
import { T } from '../language/t';

const PARTS: readonly { readonly name: string; readonly keys: readonly (readonly [key: string, does: string])[] }[] = [
  {
    name: 'Skin',
    keys: [
      ['Ctrl+Z', 'Undo'],
      ['Ctrl+Y', 'Redo'],
      ['Ctrl+S', 'Save project file'],
      ['Ctrl+E', 'Download'],
      ['Ctrl+D', 'Duplicate the shape, the image or the paint layer'],
      ['Del', 'Delete the layer, the shape or the mark'],
      ['R', 'Another variation of the pattern or of the weathering'],
    ],
  },
  {
    name: 'View',
    keys: [
      ['1', '3D'],
      ['2', 'Views'],
      ['3', 'Texture'],
      ['D', 'Day or flat light'],
      ['C', 'Hold it: without the layer in use'],
      ['H', 'Hide or show the panels'],
      ['+ −', 'Zoom'],
      ['?', 'This list'],
    ],
  },
  {
    name: 'Paint layers',
    keys: [
      ['B', 'Brush'],
      ['A', 'Airbrush'],
      ['L', 'Line'],
      ['E', 'Eraser'],
      ['S', 'Shapes'],
      ['F', 'Fill'],
      ['I', 'Pick color'],
      ['[ ]', 'Brush size'],
    ],
  },
];

/** The list of keys. */
@Component({
  selector: 'wp-keys-dialog',
  imports: [T],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<dialog #dialog aria-labelledby="keys-title">
    <div class="top">
      <h1 id="keys-title">{{ 'Keys' | t }}</h1>
      <button type="button" class="icon" [attr.aria-label]="'Close' | t" (click)="dialog.close()">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 20 20"><path d="M3 3l14 14M17 3L3 17" /></svg>
      </button>
    </div>
    <div class="parts" tabindex="0" role="group" aria-labelledby="keys-title">
      @for (part of parts; track part.name) {
        <section>
          <h2>{{ part.name | t }}</h2>
          <dl>
            @for (key of part.keys; track key[0]) {
              <div><dt><kbd>{{ key[0] === 'Del' ? ('Del' | t) : key[0] }}</kbd></dt><dd>{{ key[1] | t }}</dd></div>
            }
          </dl>
        </section>
      }
    </div>
  </dialog>`,
  styles: `
    dialog { width: min(760px, calc(100vw - 24px)); max-height: calc(100dvh - 24px); padding: 0; border: 1px solid var(--line2); border-radius: 2px; background: var(--panel); color: var(--ink); }
    dialog::backdrop { background: rgb(0 0 0 / 55%); }
    .top { display: flex; align-items: center; justify-content: space-between; padding: 12px 13px 12px 20px; border-bottom: 1px solid var(--line); }
    h1 { font-size: 17px; }
    h2 { margin-bottom: 6px; font-size: 12px; }
    .parts { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 20px; padding: 16px 20px 20px; overflow: auto; }
    dl { margin: 0; }
    dl div { display: grid; grid-template-columns: 56px 1fr; gap: 8px; padding: 3px 0; }
    dd { margin: 0; }
    kbd { font: inherit; color: var(--muted); white-space: nowrap; }
  `,
})
export class KeysDialog {
  protected readonly parts = PARTS;
  protected readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  get isOpen(): boolean {
    return this.dialog().nativeElement.open;
  }

  open(): void {
    if (!this.isOpen) this.dialog().nativeElement.showModal();
  }
}
