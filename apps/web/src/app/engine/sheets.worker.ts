import { openSheet, rowsAt, SheetError, smallPicture, type Sheet } from '@wingpainter/game-files';
import type { SheetAnswer, SheetRequest } from './sheet-reader';

/* Reads the sheets of a skin, away from the page: one can take 268 MB, or be damaged. */

/** The last ones. A packed one is undone whole, so it is not opened again for each strip. */
const open = new Map<number, Promise<Sheet>>();
const MOST = 2;

const sheetOf = (key: number, file: Blob): Promise<Sheet> => {
  const sheet = open.get(key) ?? openSheet({ size: file.size, read: async (from, to) => new Uint8Array(await file.slice(from, to).arrayBuffer()) });
  open.delete(key);
  open.set(key, sheet);
  for (const old of [...open.keys()].slice(0, -MOST)) open.delete(old);
  return sheet;
};

self.addEventListener('message', async ({ data }: MessageEvent<SheetRequest>) => {
  const { id, key, file } = data;
  const answer = (message: SheetAnswer, transfer: Transferable[] = []) => self.postMessage(message, { transfer });
  try {
    const sheet = await sheetOf(key, file);
    if ('look' in data) return answer({ id, side: sheet.side, picture: await smallPicture(sheet, data.look) });
    const rgba = await rowsAt(sheet, data.side, data.first, data.count);
    answer({ id, rgba }, [rgba.buffer]);
  } catch (error) {
    open.delete(key);
    answer({ id, failure: error instanceof Error ? error.message : String(error), known: error instanceof SheetError });
  }
});
