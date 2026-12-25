import { measureAircraft, readModel } from '@wingpainter/game-files';
import type { AircraftFiles, LargeAnswer, LargeMaps } from './game-reader';
import { pngOf } from './png';

/* Makes the large maps of one aircraft. It is closed when it ends: what it leaves behind is hundreds of megabytes, and
   the browser takes its time to collect them. */

/** Rows of the sheet in each strip. */
const STRIP = 512;
/** Of the time, what finding the parts of the aircraft takes. */
const FINDING = 0.3;

const answer = (message: LargeAnswer) => self.postMessage(message);
const bytesOf = async (file: Blob) => new Uint8Array(await file.arrayBuffer());

self.addEventListener('message', async ({ data }: MessageEvent<AircraftFiles & LargeMaps>) => {
  const { shape, skeleton, materials, textures, side } = data;
  try {
    const aircraft = measureAircraft(readModel(await bytesOf(shape), await bytesOf(skeleton)), materials, (done) => answer({ done: done * FINDING }), { maps: false });
    const strips: Blob[][] = textures.map(() => []);
    const all = (textures.length * side) / STRIP;
    let made = 0;
    for (const [n, texture] of textures.entries())
      for (const strip of aircraft.large(texture, side, STRIP)) {
        strips[n].push(await pngOf(strip));
        answer({ done: FINDING + (++made / all) * (1 - FINDING) });
      }
    answer({ strips });
  } catch (error) {
    answer({ failure: error instanceof Error ? error.message : String(error) });
  }
});
