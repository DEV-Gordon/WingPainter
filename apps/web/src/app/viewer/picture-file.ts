/** The pixels as a file. Browsers that do not write the first type write PNG. */
export const fileOf = async (pixels: ImageData, type: 'image/webp' | 'image/png'): Promise<Blob> => {
  const canvas = document.createElement('canvas');
  canvas.width = pixels.width;
  canvas.height = pixels.height;
  canvas.getContext('2d')!.putImageData(pixels, 0, 0);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be written.'))), type, 0.9));
};
