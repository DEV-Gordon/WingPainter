import type { SkinFile } from './skin-files';
import { zipSkin, type Sheets } from './zip';

self.addEventListener('message', ({ data }: MessageEvent<{ files: readonly SkinFile[]; sheets: Sheets }>) => {
  try {
    const zip = zipSkin(data.files, data.sheets);
    self.postMessage({ zip }, { transfer: [zip.buffer] });
  } catch (error) {
    self.postMessage({ failure: error instanceof Error ? error.message : String(error) });
  }
});
