import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { bareShape, listPack, listSize, Materials, measureAircraft, PACK_HEAD, readModel, type Aircraft, type Resource } from '../../src/index';
import { sortParts } from '../../src/measure/sort';

const folder = process.env['WAR_THUNDER'] ?? '';
const resources = join(folder, 'content/base/res');
export const isInstalled = folder !== '' && existsSync(join(resources, 'dynModelDesc.bin'));
if (!isInstalled) console.warn('Skipped: put the folder of the game in WAR_THUNDER to run these tests.');

const cut = (path: string, from: number, size: number): Uint8Array => {
  const file = openSync(path, 'r');
  const bytes = new Uint8Array(size);
  const read = readSync(file, bytes, 0, size, from);
  closeSync(file);
  return bytes.subarray(0, read);
};

/** What the game has, read once. */
export const openGame = () => {
  const list = new Map<string, Resource & { readonly path: string }>();
  for (const place of [resources, join(resources, 'aircrafts')])
    for (const name of readdirSync(place).filter((file) => file.endsWith('.grp'))) {
      const path = join(place, name);
      for (const resource of listPack(cut(path, 0, listSize(cut(path, 0, PACK_HEAD))))) list.set(`${resource.kind} ${resource.name}`, { ...resource, path });
    }
  const materials = new Materials(new Uint8Array(readFileSync(join(resources, 'dynModelDesc.bin'))));
  const read = (key: string) => {
    const found = list.get(key);
    if (!found) throw new Error(`The game has no ${key}.`);
    return cut(found.path, found.offset, found.size);
  };
  const modelOf = (model: string) => readModel(read(`model ${model}`), read(`skeleton ${model}_skeleton`));
  const measure = (model: string): Aircraft => measureAircraft(modelOf(model), materials.of(model) ?? []);
  /** The names of the parts that wear the skin. */
  const partsOf = (model: string) => sortParts(modelOf(model), materials.of(model) ?? []).skin.flat().map(({ name }) => name.toLowerCase());
  /** What its materials call its textures, the main one first. */
  const texturesOf = (model: string) => sortParts(modelOf(model), materials.of(model) ?? []).textures;
  const shapeOf = (model: string) => bareShape(modelOf(model), materials.of(model) ?? []);
  return Object.assign(measure, { shapeOf, partsOf, texturesOf });
};

/** The catalogue leaves out what follows from the rest: a model with the name of the file, and textures with the name of the model. */
interface Catalogue {
  readonly platforms: readonly { readonly aircraft: readonly { readonly name: string; readonly file: string; readonly model?: string; readonly textures?: readonly string[] }[] }[];
}
export const aircraft = (JSON.parse(readFileSync(new URL('../../../../data/catalog.json', import.meta.url), 'utf8')) as Catalogue).platforms
  .flatMap((entry) => entry.aircraft)
  .map(({ model, textures, ...one }) => ({ ...one, model: model ?? one.file, textures: textures ?? [`${model ?? one.file}_c*`] }));
