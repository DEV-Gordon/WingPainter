export const STEPS = 60;
/** Changes of the same thing that come this close, in milliseconds, are one step. */
const CLOSE = 900;

/** What there was before each step, and what was undone. */
export class History<T> {
  #past: readonly T[] = [];
  #future: readonly T[] = [];
  #gesture: unknown = null;
  #at = 0;

  get canUndo(): boolean {
    return this.#past.length > 0;
  }

  get canRedo(): boolean {
    return this.#future.length > 0;
  }

  /**
   * Notes a change. Those of one gesture are one step: while it lasts (`held`), or if they come close together.
   * Without a gesture, the change is a step by itself.
   */
  record(before: T, gesture: unknown = null, held = false, now = Date.now()): void {
    const same = gesture !== null && gesture === this.#gesture && (held || now - this.#at < CLOSE);
    if (!same) this.#past = [...this.#past, before].slice(-STEPS);
    this.#future = [];
    this.#gesture = gesture;
    this.#at = now;
  }

  /** Gives what there was, or null. */
  undo(now: T): T | null {
    const before = this.#past.at(-1);
    if (before === undefined) return null;
    this.#past = this.#past.slice(0, -1);
    this.#future = [...this.#future, now];
    this.#gesture = null;
    return before;
  }

  redo(now: T): T | null {
    const after = this.#future.at(-1);
    if (after === undefined) return null;
    this.#future = this.#future.slice(0, -1);
    this.#past = [...this.#past, now];
    this.#gesture = null;
    return after;
  }

  clear(): void {
    this.#past = this.#future = [];
    this.#gesture = null;
  }
}
