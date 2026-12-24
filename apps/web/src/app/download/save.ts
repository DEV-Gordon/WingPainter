import type { SkinFile } from './skin-files';
import type { Sheets } from './zip';

type Answer = { readonly zip: Uint8Array<ArrayBuffer> } | { readonly failure: string };

/** Packs the files away from the page. The sheets are handed over: do not use them again. */
export const packSkin = (files: readonly SkinFile[], sheets: Sheets, signal: AbortSignal): Promise<Blob> => {
  const worker = new Worker(new URL('./zip.worker', import.meta.url), { type: 'module' });
  return new Promise<Blob>((resolve, reject) => {
    signal.throwIfAborted();
    signal.addEventListener('abort', () => reject(signal.reason));
    worker.addEventListener('message', ({ data }: MessageEvent<Answer>) => {
      if ('zip' in data) resolve(new Blob([data.zip], { type: 'application/zip' }));
      else reject(new Error(data.failure));
    });
    worker.addEventListener('error', (event) => reject(new Error(event.message || 'The ZIP could not be made.')));
    worker.postMessage({ files, sheets }, [...sheets.values()].map((sheet) => sheet.buffer));
  }).finally(() => worker.terminate());
};

/** Hands a file to the browser, which saves it where the user keeps downloads. */
export const saveFile = (blob: Blob, name: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  /* The browser reads it after the click. */
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
};
