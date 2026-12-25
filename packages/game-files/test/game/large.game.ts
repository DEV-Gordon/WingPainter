import { closeSync, existsSync, openSync, readdirSync, readFileSync, readSync } from 'node:fs';
import { join } from 'node:path';
import { prepare, type Platform, type Project } from '@wingpainter/engine';
import { describe, expect, test } from 'vitest';
import { fullProject } from '../../../../apps/web/src/app/projects/new-project';
import { toyProject } from '../../../engine/test/support/toy';
import { listTextures, nameAtFullSize, TEXTURES_HEAD, texturesSize } from '../../src/index';
import { compare, paintLarge, paintUsual } from '../support/large';
import { isInstalled, openGame } from './installed';

const game = process.env['WAR_THUNDER'] ?? '';
const textures = join(game, 'content.hq/hq_tex/res/hq_tex_aircrafts');
const skins = join(game, 'UserSkins');

const startOf = (path: string, from: number, size: number): Uint8Array => {
  const file = openSync(path, 'r');
  const bytes = new Uint8Array(size);
  const read = readSync(file, bytes, 0, size, from);
  closeSync(file);
  return bytes.subarray(0, read);
};

const sizesOfGame = (): Map<string, number> => {
  const sizes = new Map<string, number>();
  for (const name of readdirSync(textures).filter((file) => file.endsWith('.dxp.bin'))) {
    const path = join(textures, name);
    const head = startOf(path, 0, TEXTURES_HEAD);
    for (const [texture, side] of listTextures(head, startOf(path, TEXTURES_HEAD, texturesSize(head)))) {
      const plain = nameAtFullSize(texture);
      if (plain) sizes.set(plain, side);
    }
  }
  return sizes;
};

interface Catalogue {
  readonly platforms: readonly { readonly aircraft: readonly { readonly file: string; readonly model: string; readonly textures: readonly string[] }[] }[];
}
const aircraft = (JSON.parse(readFileSync(new URL('../../../../data/catalog.json', import.meta.url), 'utf8')) as Catalogue).platforms.flatMap((entry) => entry.aircraft);

describe.skipIf(!isInstalled || !existsSync(textures))('The large textures of the installed game', () => {
  const game = isInstalled ? openGame() : null;

  test('AC-016-2 At least 400 of the 405 aircraft give a size, and the templates have it', () => {
    const sizes = sizesOfGame();
    const sideOf = ({ model, textures: [main] }: (typeof aircraft)[number]) => sizes.get((main ?? game!.texturesOf(model)[0] ?? '').toLowerCase());
    const unknown = aircraft.filter((one) => !sideOf(one)).map(({ file }) => file);
    console.log(`Without a size: ${unknown.join(', ')}`);
    expect(aircraft.length - unknown.length).toBeGreaterThanOrEqual(400);
    for (const name of existsSync(skins) ? readdirSync(skins).filter((folder) => folder.startsWith('template_')) : []) {
      const one = aircraft.find(({ file }) => `template_${file}` === name);
      const sheet = readdirSync(join(skins, name)).find((file) => /_c\.tga$/i.test(file));
      if (!one || !sheet) continue;
      const head = startOf(join(skins, name, sheet), 0, 18);
      expect([name, head[12] + head[13] * 256]).toEqual([name, sideOf(one)]);
    }
  });

  /* The skin that each one opens with, and one of many small patches of strong colours. What differs grows with the edges. */
  const START = { East: { scheme: 'Tactical', text: '07', face: 'Condensed', outline: 50, ink: '#f4f4f0', edge: '#1e2224' }, West: { scheme: 'Ghost grey', text: '105', face: 'Slim', outline: 0, ink: '#5b6469', edge: '#1e2224' } } as const;
  test.each([['f_35a', 'West'], ['fa_18a', 'West'], ['su_27', 'East'], ['b_52h', 'West']] as const)('AC-016-5 The large sheet of %s, halved, looks like the usual one', (model, side) => {
    const plane = game!(model);
    const { measures } = plane;
    const platform: Platform = { ...measures, id: model, entry: model, name: model, side, start: START[side], variants: [] };
    const shareOf = (project: Project) => {
      const recipe = prepare(project, platform, { art: new Map() });
      const { differ, skin } = compare(plane, paintLarge(plane, recipe), paintUsual(plane, recipe));
      return differ.length / skin;
    };
    const share = shareOf(fullProject(platform));
    const start = toyProject();
    const hard = shareOf({ ...start, platform: model, layers: start.layers.filter(({ kind }) => kind !== 'paint') });
    console.log(`${model}: ${(share * 100).toFixed(2)} % of the skin differs, ${(hard * 100).toFixed(2)} % with a hard design`);
    expect(share).toBeLessThan(0.02);
    expect(hard).toBeLessThan(0.05);
  });
});
