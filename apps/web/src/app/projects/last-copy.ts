import type { SavedSkin } from './project-store';

const KEY = 'wingpainter-copy';
const ASKED = 'wingpainter-keep';
const DAY = 86_400_000;
/** As many skins as this without a copy, or one for this long, are some work. */
const MANY = 3;
const LONG = 7 * DAY;
const AGAIN = 30 * DAY;

const read = (key: string): number => {
  try {
    return Number(localStorage.getItem(key)) || 0;
  } catch {
    return 0;
  }
};
const write = (key: string): void => {
  try {
    localStorage.setItem(key, `${Date.now()}`);
  } catch {
    /* Storage is blocked: there is nothing to keep either. */
  }
};

/** When there was a copy of everything, or the user did not want one. Zero if never. */
export const lastCopy = (): number => read(KEY);
export const noteCopy = (): void => write(KEY);

/** Whether there is some work that only this browser has. */
export const isWorthCopying = (skins: readonly SavedSkin[], since: number, now = Date.now()): boolean => {
  const newer = skins.filter(({ updated }) => updated > since);
  return newer.length >= MANY || newer.some(({ updated }) => now - updated > LONG);
};

/** Asks the browser not to delete the skins when it needs room. Some ask the user, so it is once a month at most. */
export const askToKeep = async (): Promise<void> => {
  const now = Date.now();
  if (now - read(ASKED) < AGAIN) return;
  write(ASKED);
  try {
    if (!(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    /* It is a wish. The skins are kept as before. */
  }
};
