import { speak, type Language } from './language';

const KEY = 'wingpainter-language';

/** The one that was chosen, or else the one of the browser. */
const wanted = (): Language => {
  try {
    const chosen = localStorage.getItem(KEY);
    if (chosen === 'en' || chosen === 'es') return chosen;
  } catch {
    /* Storage is blocked: the browser decides. */
  }
  return /^es\b/i.test(navigator.language) ? 'es' : 'en';
};

const go = async (to: Language): Promise<void> => {
  speak(to === 'es' ? (await import('./es')).ES : null);
  document.documentElement.lang = to;
};

/** Before the first page. If the Spanish does not arrive, the page is in English. */
export const startLanguage = (): Promise<void> => go(wanted()).catch((error: unknown) => console.warn('The language could not be loaded.', error));

export const setLanguage = async (to: Language): Promise<void> => {
  await go(to);
  try {
    localStorage.setItem(KEY, to);
  } catch {
    /* Storage is blocked: it lasts for this visit. */
  }
};
