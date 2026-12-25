import { LONGEST } from '../projects/names';
import { locale, say } from '../language/language';

export const nameOf = (skin: { readonly name: string }): string => skin.name || say('Untitled skin');

/** "Red Devil copy", then "Red Devil copy 2". */
export const copyName = (name: string, others: readonly string[]): string => {
  if (!name) return '';
  const stem = name.replace(/ copy( \d+)?$/, '');
  for (let n = 1; ; n++) {
    const end = n > 1 ? ` copy ${n}` : ' copy';
    const copy = stem.slice(0, LONGEST - end.length).trimEnd() + end;
    if (!others.includes(copy)) return copy;
  }
};

const DAY = 86_400_000;

/** "Today, 14:05", "Yesterday, 9:30" or "Dec 3, 2026". */
export const dateOf = (when: number, now = Date.now()): string => {
  const midnight = new Date(now).setHours(0, 0, 0, 0);
  if (when < midnight - DAY) return new Date(when).toLocaleDateString(locale(), { dateStyle: 'medium' });
  return `${say(when < midnight ? 'Yesterday' : 'Today')}, ${new Date(when).toLocaleTimeString('en-GB', { timeStyle: 'short' })}`;
};
