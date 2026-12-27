import { test as base, expect, type Locator, type Page } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Layer, PathStroke, Platform, Project } from '@wingpainter/engine';
import sharp from 'sharp';
import { toy, toyFiles } from './toy-files';
import { wholeSkin } from './whole-skin';

/** Serves the invented aircraft instead of whatever `public/platforms` has, and fails on any error in the console. */
export const test = base.extend<{ errors: string[]; toy: void; guided: boolean }>({
  /** Whether the quick guide has still not been seen. It stays out of the other tests. */
  guided: [false, { option: true }],
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => void (message.type() === 'error' && errors.push(message.text())));
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
  toy: [
    async ({ context, guided }, use) => {
      if (!guided) await context.addInitScript(() => void (location.protocol.startsWith('http') && localStorage.setItem('wingpainter-guide', 'true')));
      const files = await toyFiles;
      await context.route('**/platforms/**', (route) => {
        const file = files.get(new URL(route.request().url()).pathname.split('/platforms/')[1]);
        return file ? route.fulfill(file) : route.fulfill({ status: 404, body: '' });
      });
      await use();
    },
    { auto: true },
  ],
});
export { expect };

/** Finds what a text of the app is on the page, when it is in another language. */
export type Say = (text: string) => string;

/** The editor as anybody finds it: a new skin has only its base. */
export const openNew = async (page: Page, id = 'toy', say?: Say) => {
  await page.goto(`#/editor/${id}`);
  await painted(page, say);
};

/** The editor with a skin that has one of each layer, unless there already is a skin to go on with. */
export const openEditor = async (page: Page, id = 'toy', say?: Say) => {
  await openNew(page, id, say);
  if (new URL(page.url()).hash.includes('skin=new')) await wearAll(page, id, say);
};

/** Adds the layers that a new skin does not have, as anybody would. */
export const addLayers = async (page: Page, names: readonly string[] = ['Camouflage', 'Numbers', 'Weathering']) => {
  const layers = page.getByRole('region', { name: 'Layers' });
  for (const name of names) {
    await layers.getByRole('button', { name: 'Add', exact: true }).click();
    await layers.getByRole('group', { name: 'Add' }).getByRole('button', { name, exact: true }).click();
  }
};

/** An image from a file, also in a skin that has none. */
export const addImage = async (page: Page, file: { readonly name: string; readonly mimeType: string; readonly buffer: Buffer }) => {
  const layers = page.getByRole('region', { name: 'Layers' });
  await layers.getByRole('button', { name: 'Add', exact: true }).click();
  await layers.getByRole('group', { name: 'Add' }).locator('input').setInputFiles(file);
};

const wearAll = async (page: Page, id: string, say?: Say) => {
  const platform = id === 'toy' ? toy : (JSON.parse(await readFile(join(import.meta.dirname, '../../../public/platforms', id, 'platform.json'), 'utf8')) as Platform);
  const project = wholeSkin(platform);
  await page.evaluate(async (project) => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('wingpainter');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const change = db.transaction('skins', 'readwrite');
    change.objectStore('skins').put({ id: project.id, platform: project.platform, updated: Date.now(), project });
    await new Promise((resolve) => (change.oncomplete = resolve));
    db.close();
    location.replace(`#/editor/${project.platform}?skin=${project.id}`);
  }, project);
  await expect(page.getByRole('banner').getByRole('textbox')).toHaveValue(project.name);
  await painted(page, say);
};

/** Waits until the skin is on the aircraft. */
export const painted = async (page: Page, say: Say = (text) => text) => {
  await expect(page.getByRole('banner').getByLabel(say('Skin name'))).toBeVisible();
  await expect(page.getByText(new RegExp(`^(${say('Opening the aircraft')}|${say('Painting')})$`))).toHaveCount(0);
  await page.waitForTimeout(200);
};

/** A time limit, in ms. The computers of GitHub are shared and slow: there it only sees that nothing takes far too long. */
export const within = (ms: number) => (process.env['CI'] ? ms * 4 : ms);

/** Leaves one of the four views alone, and waits until it has its new size: a point measured before would be of another place. */
export const enlarge = async (page: Page, view: string) => {
  await page.getByRole('button', { name: `Enlarge the ${view} view` }).click();
  await expect(page.getByRole('button', { name: 'Show the four views' })).toBeVisible();
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
};

/** Colours of what an element shows, by a fraction of its width and height. */
/** For pictures that are compared: the help over the aircraft goes away by itself. */
export const PLAIN = { style: '.hints { visibility: hidden }' };

/** What is painted there, without what is written over it. */
export const pixelsOf = async (locator: Locator) => {
  const { data, info } = await sharp(await locator.screenshot({ style: '.hints, .sheet { visibility: hidden }' })).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => {
    const i = (Math.floor(y * info.height) * info.width + Math.floor(x * info.width)) * 3;
    return [data[i], data[i + 1], data[i + 2]] as const;
  };
  /** Middle of the pixels that pass, by fractions, and how many there are. */
  const where = (test: (r: number, g: number, b: number) => boolean) => {
    let count = 0;
    let x = 0;
    let y = 0;
    for (let i = 0; i < data.length; i += 3)
      if (test(data[i], data[i + 1], data[i + 2])) {
        count++;
        x += (i / 3) % info.width;
        y += Math.floor(i / 3 / info.width);
      }
    return { count, x: x / count / info.width, y: y / count / info.height };
  };
  return { at, where };
};

export const projectOf = (id: string, platform: string, name: string, layers: readonly Layer[] = []): Project => ({
  format: 'wingpainter',
  version: 4,
  id,
  platform,
  name,
  layers: [
    ...layers,
    { kind: 'base', id: 'base', color: '#3060c0', underside: { on: false, color: '#ffffff', edge: 'Straight', height: 0, depth: 0, length: 100, softness: 0, seed: 1 } },
  ],
});

/** Puts skins and images in the browser's storage, as the site keeps them. */
export const keep = async (page: Page, projects: readonly Project[], images: readonly string[] = []) => {
  await page.goto('');
  await expect(page.getByRole('status')).toContainText(/aircraft|skin/);
  await page.evaluate(
    async ({ projects, images }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('wingpainter');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const change = db.transaction(['skins', 'images'], 'readwrite');
      projects.forEach((project, i) => change.objectStore('skins').put({ id: project.id, platform: project.platform, updated: i + 1, project }));
      for (const id of images) change.objectStore('images').put({ id, blob: new Blob([id]) });
      await new Promise((resolve) => (change.oncomplete = resolve));
      db.close();
    },
    { projects, images },
  );
  await page.reload();
};

export const kept = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('wingpainter');
      request.onsuccess = () => resolve(request.result);
    });
    const keys = (name: string) => new Promise<string[]>((resolve) => {
      const request = db.transaction(name).objectStore(name).getAllKeys();
      request.onsuccess = () => resolve(request.result as string[]);
    });
    const found = { skins: await keys('skins'), images: await keys('images') };
    db.close();
    return found;
  });

/** From the editor to the list of aircraft of the first screen. */
export const home = async (page: Page) => {
  await page.getByRole('link', { name: 'WingPainter' }).click();
  await showAircraft(page);
};

/** The list of aircraft, also when there are skins to go on with. */
export const showAircraft = async (page: Page) => {
  await expect(page.getByRole('heading', { name: /^(My skins|Choose an aircraft)$/ })).toBeVisible();
  const tab = page.getByRole('group', { name: 'List' }).getByRole('button', { name: 'Aircraft' });
  if (await tab.count()) await tab.click();
  await expect(page.getByRole('heading', { name: 'Choose an aircraft' })).toBeVisible();
};

/** What can be done with a skin of the list. */
export const skinMenu = async (page: Page, name: string, what: string) => {
  await page.getByRole('button', { name: `More for ${name}`, exact: true }).click();
  await page.getByRole('group', { name, exact: true }).getByRole('button', { name: what, exact: true }).click();
};

/** Short strokes all over the wings of the invented aircraft. */
export const manyStrokes = (count: number): PathStroke[] =>
  Array.from({ length: count }, (_, i) => {
    const [x, z] = [((i * 7) % 40) / 10 - 2, (i % 2 ? 1 : -1) * (1 + ((i * 13) % 38) / 10)];
    const path = Array.from({ length: 24 }, (_, n) => [Math.round((x + n * 0.02) * 1000) / 1000 + 0, 0.15, z, 1, 0, n ? 0 : 1]).flat();
    return { tool: i % 9 ? 'brush' : 'eraser', color: ['#d3222a', '#f5c400', '#26292b'][i % 3], radius: 0.05 + (i % 4) * 0.02, softness: 0.1, strength: 0.9, bothSides: false, path };
  });
