/* Reads a picture of any size and makes it small, away from the page: a photo of 6000 px takes 140 MB while it is open. */
self.addEventListener('message', async ({ data }: MessageEvent<{ file: Blob; longSide: number }>) => {
  try {
    const whole = await createImageBitmap(data.file);
    const scale = Math.min(1, data.longSide / Math.max(whole.width, whole.height));
    const canvas = new OffscreenCanvas(Math.max(1, Math.round(whole.width * scale)), Math.max(1, Math.round(whole.height * scale)));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('This browser cannot draw pictures in a worker.');
    context.imageSmoothingQuality = 'high';
    context.drawImage(whole, 0, 0, canvas.width, canvas.height);
    whole.close();
    self.postMessage({ blob: await canvas.convertToBlob({ type: 'image/png' }) });
  } catch (error) {
    self.postMessage({ failure: error instanceof Error ? error.message : String(error) });
  }
});
