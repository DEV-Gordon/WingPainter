import { Injectable, signal } from '@angular/core';
import { asWritten } from '../language/language';

/** How many of the last errors are remembered. */
const MOST = 3;

/**
 * A text of an error without what belongs to the user: paths, names of files, and whatever it quotes. Those of the app
 * are known, and go as they are written, with `{}` in the place of each name.
 */
export const withoutNames = (text: string): string =>
  asWritten(text) ??
  text
    .replace(/https?:\/\/\S*?([\w-]+\.js)(\?[^\s:]*)?/g, '$1')
    .replace(/(https?|blob|file|data):\S+/g, '…')
    .replace(/"[^"]*"|'[^']*'|“[^”]*”|`[^`]*`/g, '…')
    .replace(/([A-Za-z]:)?[\\/][^\s:]*[\\/][^\n:]*/g, '…')
    .replace(/^.*(?= (was|were) not \w+\.?$)/, 'Something')
    .replace(/[^\s…]+\.(?!js\b)[a-z][a-z0-9]{1,11}\b/gi, '…');

const lineOf = (error: unknown): string => {
  if (!(error instanceof Error)) return typeof error === 'string' ? withoutNames(error) : '';
  /* Where in the code: only our own files. */
  const where = [...(error.stack ?? '').matchAll(/([\w-]+\.js:\d+:\d+)/g)].slice(0, 3).map(([, place]) => place);
  return `${error.name}: ${withoutNames(error.message)}${where.length ? ` (${where.join(', ')})` : ''}`;
};

/** What a report needs to know. It is kept in memory, and goes nowhere by itself. */
@Injectable({ providedIn: 'root' })
export class Reports {
  readonly #errors: string[] = [];
  /** What the game calls the aircraft that is open. */
  readonly aircraft = signal('');
  /** The report is on screen. */
  readonly asked = signal(false);

  /** Hears what the app already says to the console, and what nobody caught. */
  listen(): void {
    for (const kind of ['warn', 'error'] as const) {
      const say = console[kind].bind(console);
      console[kind] = (...what: unknown[]) => {
        say(...what);
        this.note(what);
      };
    }
    window.addEventListener('error', ({ error }) => this.note([error]));
    window.addEventListener('unhandledrejection', ({ reason }) => this.note([reason]));
  }

  note(what: readonly unknown[]): void {
    const line = what.map(lineOf).filter(Boolean).join(' ').slice(0, 600);
    if (line && this.#errors.at(-1) !== line) this.#errors.push(line);
    if (this.#errors.length > MOST) this.#errors.shift();
  }

  /** The last ones, the newest first. */
  errors(): readonly string[] {
    return this.#errors.toReversed();
  }
}
