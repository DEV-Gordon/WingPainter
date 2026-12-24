/* Downloads a map and reads its pixels as they are: no premultiplied alpha, no change of colour. Away from the page,
   because a sheet of 2048 has 50 MB of them. */
self.addEventListener('message', async ({ data }: MessageEvent<{ id: number; url: string }>) => {
  const { id, url } = data;
  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
    const bitmap = await createImageBitmap(await response.blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const { width, height } = bitmap;
    const context = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('This browser cannot read pictures in a worker.');
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const rgba = context.getImageData(0, 0, width, height).data;
    self.postMessage({ id, rgba, width, height }, { transfer: [rgba.buffer] });
  } catch (error) {
    self.postMessage({ id, failure: error instanceof Error ? error.message : String(error) });
  }
});
