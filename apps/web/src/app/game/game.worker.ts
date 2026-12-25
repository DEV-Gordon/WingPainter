import { listPack, listSize, Materials, measureAircraft, PACK_HEAD, readModel, type Picture, type Resource } from '@wingpainter/game-files';
import type { GameAnswer, GameRequest, PictureFile } from './game-reader';

/* Reads the files of the user's game, away from the page. It opens them to read and nothing else. */

interface Found extends Resource {
  readonly pack: File;
}

let found: ReadonlyMap<string, Found> = new Map();
let materials: Materials | null = null;

const answer = (message: GameAnswer) => self.postMessage(message);
const bytesOf = async (file: Blob) => new Uint8Array(await file.arrayBuffer());

/** Only the start of each pack is read. One that is damaged costs only what it holds. If the folder is of no use, the one of before stays. */
const list = async (packs: readonly File[], descriptions: File): Promise<void> => {
  const described = new Materials(await bytesOf(descriptions));
  const all = new Map<string, Found>();
  const waiting = [...packs];
  const next = async (): Promise<void> => {
    for (let pack = waiting.pop(); pack; pack = waiting.pop()) {
      try {
        const size = listSize(await bytesOf(pack.slice(0, PACK_HEAD)));
        for (const resource of listPack(await bytesOf(pack.slice(0, size)))) all.set(`${resource.kind} ${resource.name}`, { ...resource, pack });
      } catch (error) {
        console.warn(`${pack.name} cannot be read.`, error);
      }
    }
  };
  await Promise.all(Array.from({ length: 16 }, next));
  materials = described;
  found = all;
};

/** Another one when the game changes the files of the aircraft. */
const stampOf = ({ pack, offset, size }: Found) => [pack.name, pack.size, pack.lastModified, offset, size].join(' ');

const pngOf = async ({ rgba, width, height }: Picture): Promise<Blob> => {
  const canvas = new OffscreenCanvas(width, height);
  const context = canvas.getContext('2d');
  if (!context) throw new Error('This browser cannot draw in a worker.');
  context.putImageData(new ImageData(rgba, width, height), 0, 0);
  return canvas.convertToBlob({ type: 'image/png' });
};

const read = async (id: number, model: string): Promise<void> => {
  const load = async (key: string) => {
    const resource = found.get(key);
    if (!resource) throw new Error(`The game has no ${key}.`);
    return bytesOf(resource.pack.slice(resource.offset, resource.offset + resource.size));
  };
  const [shape, skeleton] = await Promise.all([load(`model ${model}`), load(`skeleton ${model}_skeleton`)]);
  const list = materials?.of(model);
  if (!list) throw new Error(`The game does not list the materials of ${model}.`);
  const aircraft = measureAircraft(readModel(shape, skeleton), list, (done) => answer({ id, done: done * 0.9 }));
  const pictures = await Promise.all(
    aircraft.maps.flatMap((map, n) => {
      const end = n ? `-${n + 1}` : '';
      return (['sheet', 'texture', 'outlines'] as const).map(async (name): Promise<PictureFile> => ({ name: name + end, file: await pngOf(map[name]) }));
    }),
  );
  answer({ id, aircraft: { measures: aircraft.measures, textures: aircraft.textures, relief: aircraft.relief, shape: new Blob([aircraft.shape]), pictures } });
};

self.addEventListener('message', async ({ data }: MessageEvent<GameRequest>) => {
  const { id } = data;
  try {
    if ('model' in data) return await read(id, data.model);
    await list(data.packs, data.materials);
    const models = [...found.values()].filter(({ kind, name }) => kind === 'model' && found.has(`skeleton ${name}_skeleton`));
    answer({ id, models: new Map(models.map((model) => [model.name, stampOf(model)])) });
  } catch (error) {
    answer({ id, failure: error instanceof Error ? error.message : String(error) });
  }
});
