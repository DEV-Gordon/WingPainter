import { Directive, ElementRef, inject } from '@angular/core';

/**
 * When a key presses a button that then goes away, or that turns off, the browser starts again from the top of the page.
 * With this, whoever uses the keyboard goes on from the same place.
 */
@Directive({ selector: '[wpKeepFocus]', host: { tabindex: '-1', '(click)': 'keep($event)' } })
export class KeepFocus {
  readonly #place = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  protected keep({ detail }: MouseEvent): void {
    /* Zero is a key. The second frame comes after what the click changed. */
    if (detail) return;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        const at = document.activeElement;
        if (this.#place.isConnected && (!at || at === document.body || at.matches(':disabled'))) this.#place.focus();
      }),
    );
  }
}
