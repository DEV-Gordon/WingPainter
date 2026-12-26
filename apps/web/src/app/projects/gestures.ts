/** The longest between the two presses of a double click, in milliseconds, and the farthest, in pixels. */
const DOUBLE = 500;
const NEAR = 5;

/**
 * Tells which changes belong together, from what the hand is doing: dragging a slider or a mark, writing in a field,
 * holding a key. It listens before anybody else on the page, so whoever makes a change finds the gesture ready.
 */
export class Gestures {
  /** The same object for as long as it is the same gesture. */
  current: unknown = null;
  /** The button is down, or a colour is being picked: no pause ends it. */
  held = false;

  /** What is being written, dragged or picked in a field, until the field says that it is done. */
  #field: { readonly target: EventTarget | null } | null = null;

  /** The last press that was a click so far. Two in the same place of a slider, one right after the other, are one gesture. */
  #press: { readonly target: EventTarget | null; readonly x: number; readonly y: number; readonly at: number; readonly gesture: object } | null = null;

  constructor(signal: AbortSignal) {
    const listen = (type: string, hear: (event: Event) => void) => document.addEventListener(type, hear, { capture: true, signal });
    listen('pointerdown', (event) => {
      const { target, timeStamp: at, clientX: x, clientY: y } = event as PointerEvent;
      const again = this.#press?.target === target && at - this.#press.at < DOUBLE && this.#near(x, y) && target instanceof HTMLInputElement && target.type === 'range';
      const gesture = again ? this.#press!.gesture : {};
      this.#press = { target, x, y, at, gesture };
      this.current = gesture;
      this.held = true;
    });
    for (const end of ['pointerup', 'pointercancel']) listen(end, () => (this.held = false));
    /* A drag is no click. */
    listen('pointerup', (event) => {
      if (!this.#near((event as PointerEvent).clientX, (event as PointerEvent).clientY)) this.#press = null;
    });
    listen('keydown', (event) => {
      const { key, repeat, target } = event as KeyboardEvent;
      this.held = false;
      /* Arrows pressed one after another on the same thing go together. */
      if (key.startsWith('Arrow')) this.current = target;
      else if (!repeat) this.current = {};
    });
    listen('input', ({ target }) => {
      if (this.held || this.current === target) return;
      if (this.#field?.target !== target) this.#field = { target };
      this.current = this.#field;
      this.held = target instanceof HTMLInputElement && target.type === 'color';
    });
    listen('change', ({ target }) => {
      this.#field = null;
      this.held = false;
      if (this.current !== target) this.current = null;
    });
  }

  #near(x: number, y: number): boolean {
    return !!this.#press && Math.hypot(x - this.#press.x, y - this.#press.y) < NEAR;
  }
}
