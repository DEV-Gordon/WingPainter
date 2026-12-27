import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import type { Page } from '@playwright/test';
import { materialsFile, modelFile, packFile, skeletonFile, texturesFile, type InventedPart } from '../../../packages/game-files/test/support/files';
import { flash, jet, materialsOf } from '../../../packages/game-files/test/support/invented';

/* A folder like that of the game, with invented aircraft that have the names of real ones. */

const pack = (aircraft: Readonly<Record<string, readonly InventedPart[]>>) =>
  packFile(Object.entries(aircraft).flatMap(([name, parts]) => [{ name, kind: 'model' as const, bytes: modelFile(parts) }, { name: `${name}_skeleton`, kind: 'skeleton' as const, bytes: skeletonFile(parts) }]));

export type Files = Readonly<Record<string, Uint8Array>>;
const RESOURCES = 'content/base/res/';
const NAMES = ['su_25', 'a_10a_late', 'a_10c', 'f_15a', 'f_4c', 'spitfire_ix'];

/** The Su-25, two A-10 with a shape each, an F-15A without an intake and with the same paint on both wings, an F-86 that is damaged and one of rank IV. */
export const gameFiles = (): Files => {
  const su25 = [...jet(), flash('flare01', 4.5, 0.62, 0.25)];
  const damaged = pack({ f_4c: jet() });
  damaged.fill(0xee, damaged.length - 60_000);
  return {
    [`${RESOURCES}dynModelDesc.bin`]: materialsFile(new Map(NAMES.map((name) => [name, materialsOf(name)]))),
    [`${RESOURCES}aircrafts/su_25.grp`]: pack({ su_25: su25 }),
    [`${RESOURCES}aircrafts/a_10.grp`]: pack({ a_10a_late: jet(), a_10c: jet({ tail: false }) }),
    [`${RESOURCES}aircrafts/f_15a.grp`]: pack({ f_15a: jet({ intake: false, sameWings: true }) }),
    [`${RESOURCES}aircrafts/f_4c.grp`]: damaged,
    [`${RESOURCES}props.grp`]: pack({ spitfire_ix: jet() }),
    [`${RESOURCES}broken.grp`]: new Uint8Array(40).fill(255),
    'UserSkins/template_su_25/su_25_n.tga': new Uint8Array(30),
    'win64/aces.exe': new Uint8Array(4),
  };
};

/** The same game with a bomber that has propellers: neither a nozzle nor a gun. */
export const withPropellers = (files: Files): Files => ({
  ...files,
  [`${RESOURCES}dynModelDesc.bin`]: materialsFile(new Map([...NAMES, 'tu_4'].map((name) => [name, materialsOf(name)]))),
  [`${RESOURCES}aircrafts/tu_4.grp`]: pack({ tu_4: jet().filter(({ name }) => name !== 'jet_flame01') }),
});

/** The same game with its large textures: the Su-25 wears 4096, and a pack is damaged. */
export const withLargeTextures = (files: Files): Files => ({
  ...files,
  'content.hq/hq_tex/res/hq_tex_aircrafts/su_25.dxp.bin': texturesFile({ 'su_25_c$hq*': [4096, 4096], 'su_25_n$hq*': [4096, 4096], 'su_25_wing_c$hq*': [2048, 2048] }),
  'content.hq/hq_tex/res/hq_tex_aircrafts/broken.dxp.bin': new Uint8Array(40).fill(255),
});

/** Writes the folder on the disk, and gives its path. */
export const onDisk = (files: Files): string => {
  const folder = join(mkdtempSync(join(tmpdir(), 'wingpainter-')), 'War Thunder');
  for (const [name, bytes] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), bytes);
  }
  return folder;
};

/**
 * Puts the folder in the storage of the browser, and makes the folder chooser give it: the chooser of the system cannot
 * be used in a test. `open` is the path of the folder that is chosen. The page keeps in `window.wrote` any try to write.
 */
export const chooserGives = async (page: Page, files: Files, open = 'War Thunder'): Promise<void> => {
  await page.addInitScript((open) => {
    const page = window as unknown as { chosen: string; wrote: string[] };
    page.chosen = open;
    page.wrote = [];
    window.showDirectoryPicker = async () => {
      let folder = await navigator.storage.getDirectory();
      for (const name of page.chosen.split('/').filter(Boolean)) folder = await folder.getDirectoryHandle(name);
      return folder;
    };
  }, open);
  await page.goto('');
  await page.evaluate(async (list) => {
    for (const [path, text] of list) {
      const names = ['War Thunder', ...path.split('/')];
      let folder = await navigator.storage.getDirectory();
      for (const name of names.slice(0, -1)) folder = await folder.getDirectoryHandle(name, { create: true });
      const file = await (await folder.getFileHandle(names.at(-1)!, { create: true })).createWritable();
      await file.write(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
      await file.close();
    }
  }, Object.entries(files).map(([path, bytes]) => [path, Buffer.from(bytes).toString('base64')] as const));
  /* From here on, nobody may write. */
  await page.addInitScript(() => {
    const { wrote } = window as unknown as { wrote: string[] };
    const spy = (owner: object, name: string, isWrite: (args: unknown[]) => boolean) => {
      const real = (owner as Record<string, (...args: unknown[]) => unknown>)[name];
      (owner as Record<string, unknown>)[name] = function (this: unknown, ...args: unknown[]) {
        if (isWrite(args)) wrote.push(name);
        return real.apply(this, args);
      };
    };
    const creates = ([, options]: unknown[]) => !!(options as { create?: boolean } | undefined)?.create;
    spy(FileSystemFileHandle.prototype, 'createWritable', () => true);
    spy(FileSystemDirectoryHandle.prototype, 'removeEntry', () => true);
    spy(FileSystemDirectoryHandle.prototype, 'getFileHandle', creates);
    spy(FileSystemDirectoryHandle.prototype, 'getDirectoryHandle', creates);
  });
  await page.reload();
};

export const written = (page: Page) => page.evaluate(() => (window as unknown as { wrote: string[] }).wrote);
