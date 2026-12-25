import { computed, signal } from '@angular/core';

export type Language = 'en' | 'es';
type Texts = Readonly<Record<string, string>>;
/** The Spanish of each text, or null in English. Whoever reads in English does not download it. */
const texts = signal<Texts | null>(null);
export const language = computed<Language>(() => (texts() ? 'es' : 'en'));
/** For dates. */
export const locale = computed(() => (texts() ? 'es' : 'en-US'));

/** Changes everything at once. */
export const speak = (spanish: Texts | null): void => texts.set(spanish);

/** What follows a bar only tells two uses of a word apart: `Turn|tip`. */
const plain = (text: string) => text.replace(/\|[a-z ]+$/, '');

const filled = (text: string, values: readonly unknown[]): string => {
  let n = 0;
  return values.length ? text.replace(/\{\}/g, () => String(values[n++])) : text;
};

/**
 * A text of the app in the language of the page. The English one is its name; `{}` are the places of the values. Read
 * inside a template, a `computed` or an effect, it changes with the language.
 */
export const say = (text: string, ...values: readonly unknown[]): string => {
  const spanish = texts();
  if (!spanish) return filled(plain(text), values);
  const found = spanish[text];
  /* A test looks for these. */
  if (found === undefined && /\p{L}{2}/u.test(text)) console.debug(`No translation: ${text}`);
  return filled(found ?? plain(text), values);
};

/** A text that may be of the app or of the user, such as the name of an image. */
export const sayIfKnown = (text: string): string => texts()?.[text] ?? text;

/** The same for each part of a list: "USA (Australia)". */
export const sayEach = (text: string): string => text.replace(/[^,()]+/g, (part) => part.replace(part.trim(), () => sayIfKnown(part.trim())));
