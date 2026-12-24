/** Long side of the images that are kept. More would not show: on the aircraft they get a few hundred texels. */
const LONG_SIDE = 768;

/** A PNG of a picture, reduced. Fails if the file is not one. */
export const shrink = (file: Blob): Promise<Blob> => {
  const worker = new Worker(new URL('./shrink.worker', import.meta.url), { type: 'module' });
  return new Promise<Blob>((resolve, reject) => {
    worker.addEventListener('message', ({ data }: MessageEvent<{ blob: Blob } | { failure: string }>) => ('blob' in data ? resolve(data.blob) : reject(new Error(data.failure))));
    worker.addEventListener('error', (event) => reject(new Error(event.message || 'The picture could not be read.')));
    worker.postMessage({ file, longSide: LONG_SIDE });
  }).finally(() => worker.terminate());
};
