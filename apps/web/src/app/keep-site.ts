import { isDevMode } from '@angular/core';

/** Keeps the files of the site in the browser: from then on, the editor needs no network. The build writes the worker. */
export const keepSite = (): void => {
  if (isDevMode() || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI)).catch((error: unknown) => console.warn('The site is not kept for later.', error));
};
