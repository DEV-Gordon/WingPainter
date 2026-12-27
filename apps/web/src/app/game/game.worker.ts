import { bareShape, listPack, listSize, listTextures, Materials, measureAircraft, nameAtFullSize, PACK_HEAD, readModel, TEXTURES_HEAD, texturesSize, type Resource } from '@wingpainter/game-files';
import type { AircraftFiles, GameAnswer, GameRequest, PictureFile } from './game-reader';
import { pngOf } from './png';

/* Reads the files of the user's game, away from the page. It opens them to read and nothing else. */

interface Found extends Resource {
  readonly pack: File;
}

let found: ReadonlyMap<string, Found> = new Map();
let materials: Materials | null = null;

const answer = (message: GameAnswer, transfer: Transferable[] = []) => self.postMessage(message, { transfer });
const bytesOf = async (file: Blob) => new Uint8Array(await file.arrayBuffer());

/** Most lists of a pack fit here, so one read is enough: on a slow disk each one counts. In bytes. */
const LIKELY = 65_536;

/** Several at a time. One that is damaged costs only what it holds. */
const eachPack = async (packs: readonly File[], work: (pack: File) => Promise<void>): Promise<void> => {
  const waiting = [...packs];
  const next = async (): Promise<void> => {
    for (let pack = waiting.pop(); pack; pack = waiting.pop()) await work(pack).catch((error: unknown) => console.warn(`${pack?.name} cannot be read.`, error));
  };
  await Promise.all(Array.from({ length: 16 }, next));
};

/** Only the start of each pack is read. If the folder is of no use, the one of before stays. */
const list = async (packs: readonly File[], descriptions: File): Promise<void> => {
  const described = new Materials(await bytesOf(descriptions));
  const all = new Map<string, Found>();
  await eachPack(packs, async (pack) => {
    const start = await bytesOf(pack.slice(0, LIKELY));
    const size = listSize(start.subarray(0, PACK_HEAD));
    for (const resource of listPack(size <= start.length ? start.subarray(0, size) : await bytesOf(pack.slice(0, size)))) all.set(`${resource.kind} ${resource.name}`, { ...resource, pack });
  });
  materials = described;
  found = all;
};

/** How large each texture is, without its picture. */
const sizesOf = async (packs: readonly File[]): Promise<ReadonlyMap<string, number>> => {
  const sizes = new Map<string, number>();
  await eachPack(packs, async (pack) => {
    const head = await bytesOf(pack.slice(0, TEXTURES_HEAD));
    const list = await bytesOf(pack.slice(TEXTURES_HEAD, TEXTURES_HEAD + texturesSize(head)));
    for (const [name, side] of listTextures(head, list)) {
      const plain = nameAtFullSize(name);
      if (plain) sizes.set(plain, side);
    }
  });
  return sizes;
};

/** Another one when the game changes the files of the aircraft. */
const stampOf = ({ pack, offset, size }: Found) => [pack.name, pack.size, pack.lastModified, offset, size].join(' ');

/** The files of an aircraft, not read yet. */
const filesOf = (model: string): AircraftFiles => {
  const load = (key: string) => {
    const resource = found.get(key);
    if (!resource) throw new Error(`The game has no ${key}.`);
    return resource.pack.slice(resource.offset, resource.offset + resource.size);
  };
  const list = materials?.of(model);
  if (!list) throw new Error(`The game does not list the materials of ${model}.`);
  return { shape: load(`model ${model}`), skeleton: load(`skeleton ${model}_skeleton`), materials: list };
};

const read = async (id: number, model: string): Promise<void> => {
  const { shape, skeleton, materials } = filesOf(model);
  const aircraft = measureAircraft(readModel(await bytesOf(shape), await bytesOf(skeleton)), materials, (done) => answer({ id, done: done * 0.9 }));
  const pictures = await Promise.all(
    aircraft.maps.flatMap((map, n) => {
      const end = n ? `-${n + 1}` : '';
      return (['sheet', 'texture', 'outlines'] as const).map(async (name): Promise<PictureFile> => ({ name: name + end, file: await pngOf(map[name]) }));
    }),
  );
  answer({ id, aircraft: { measures: aircraft.measures, textures: aircraft.textures, relief: aircraft.relief, shape: new Blob([aircraft.shape]), pictures } });
};

const readShape = async (id: number, model: string): Promise<void> => {
  const { shape, skeleton, materials } = filesOf(model);
  const { buffer } = bareShape(readModel(await bytesOf(shape), await bytesOf(skeleton)), materials);
  answer({ id, shape: buffer }, [buffer]);
};

self.addEventListener('message', async ({ data }: MessageEvent<GameRequest>) => {
  const { id } = data;
  try {
    if ('model' in data) return await read(id, data.model);
    if ('bare' in data) return await readShape(id, data.bare);
    if ('filesOf' in data) return answer({ id, files: filesOf(data.filesOf) });
    if ('texturePacks' in data) return answer({ id, sizes: await sizesOf(data.texturePacks) });
    await list(data.packs, data.materials);
    const models = [...found.values()].filter(({ kind, name }) => kind === 'model' && found.has(`skeleton ${name}_skeleton`));
    answer({ id, models: new Map(models.map((model) => [model.name, stampOf(model)])) });
  } catch (error) {
    answer({ id, failure: error instanceof Error ? error.message : String(error) });
  }
});
