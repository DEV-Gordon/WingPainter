import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { brushId, type Mark, type Project } from '@wingpainter/engine';
import { strFromU8, unzipSync } from 'fflate';
import { expect, keep, manyStrokes, openEditor, painted, projectOf, test } from './site';

const id = (n: number) => `00000000-0000-4000-8000-${`${n}`.padStart(12, '0')}`;
const cover = Buffer.alloc(128 * 128, 90).toString('base64');
const tip = { id: brushId(cover), name: 'My tip', cover };
const marks = (images: readonly string[]) => ({
  kind: 'marks' as const,
  id: 'marks',
  items: images.map((image, i): Mark => ({ id: `mark-${i}`, places: [], image: { source: `file:${image}`, shape: 'Original' } })),
});
const list = (page: Page) => page.locator('wp-my-skins .list li strong');
const said = (page: Page) => page.locator('wp-keep-skins').getByRole('status');

/** Puts images of noise, which do not shrink, and a tip. */
const addImages = (page: Page, images: readonly string[], side: number) =>
  page.evaluate(
    async ({ images, side, tip }) => {
      const pictures: Blob[] = [];
      for (let i = 0; i < images.length; i++) {
        const picture = new ImageData(side, side);
        for (let at = 0; at < picture.data.length; at += 65536) crypto.getRandomValues(picture.data.subarray(at, at + 65536));
        const canvas = new OffscreenCanvas(side, side);
        canvas.getContext('2d')!.putImageData(picture, 0, 0);
        pictures.push(await canvas.convertToBlob());
      }
      const db = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('wingpainter');
        request.onsuccess = () => resolve(request.result);
      });
      const change = db.transaction(['images', 'brushes'], 'readwrite');
      images.forEach((id, i) => change.objectStore('images').put({ id, blob: pictures[i] }));
      change.objectStore('brushes').put({ ...tip, added: 1 });
      await new Promise((resolve) => (change.oncomplete = resolve));
      db.close();
    },
    { images, side, tip },
  );

/** Everything that is kept of the skins, to compare. */
const allOf = (page: Page) =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('wingpainter');
      request.onsuccess = () => resolve(request.result);
    });
    const rows = <T>(name: string) => new Promise<T[]>((resolve) => {
      const request = db.transaction(name).objectStore(name).getAll();
      request.onsuccess = () => resolve(request.result as T[]);
    });
    const skins = await rows<{ id: string; updated: number; project: Project }>('skins');
    const images: { id: string; sum: string }[] = [];
    for (const { id, blob } of await rows<{ id: string; blob: Blob }>('images')) {
      images.push({ id, sum: [...new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer()))].join() });
    }
    const brushes = (await rows<{ id: string; name: string; cover: string }>('brushes')).map(({ id, name, cover }) => ({ id, name, cover }));
    db.close();
    return { skins, images, brushes };
  });

const saveAll = async (page: Page) => {
  const saved = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Save all my skins' }).click();
  const download = await saved;
  await expect(said(page)).toContainText('is with your downloads');
  return { name: download.suggestedFilename(), path: await download.path() };
};

/** As when somebody clears the data of the browser. */
const clear = async (page: Page) => {
  await page.goto('#/credits');
  await page.evaluate(async () => {
    localStorage.clear();
    for (const { name } of await indexedDB.databases()) {
      await new Promise((resolve) => {
        const request = indexedDB.deleteDatabase(name!);
        request.onsuccess = resolve;
        request.onblocked = resolve;
      });
    }
  });
};

const THREE = [
  projectOf(id(1), 'toy', 'Tiburón #1', [marks(['one', 'both'])]),
  projectOf(id(2), 'toy', 'Same name', [marks(['both'])]),
  projectOf(id(3), 'toy', 'Same name'),
];
/* A tip goes with the strokes that use it. */
const withTip: Project = { ...THREE[0], brushes: [tip], layers: [{ kind: 'paint', id: 'p1', name: 'Paint 1', strokes: [{ ...manyStrokes(2)[1], own: { brush: tip.id, spacing: 0.25, turn: 'Along' } }] }, ...THREE[0].layers] };

test('AC-028-1 AC-028-2 save all, delete the data, recover: the same skins, once', async ({ page }) => {
  await keep(page, THREE);
  await addImages(page, ['one', 'both'], 60);
  const before = await allOf(page);
  const { name, path } = await saveAll(page);
  expect(name).toMatch(/^WingPainter_skins_\d{4}-\d\d-\d\d\.zip$/);
  const inside = unzipSync(await readFile(path));
  expect(Object.keys(inside)).toEqual(['Same_name.wingpainter', 'Same_name_2.wingpainter', 'Tiburon_1.wingpainter', 'skins.json']);
  expect(strFromU8(inside['skins.json'])).toContain('Tiburón #1');

  await clear(page);
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'Choose an aircraft' })).toBeVisible();
  /* Who has nothing has no list of skins: the button of always takes this file too. */
  await page.getByLabel('Open project file').setInputFiles(path);
  await expect(said(page)).toHaveText('3 skins recovered.');
  await expect(list(page)).toHaveCount(3);
  expect(await allOf(page)).toEqual(before);

  /* Again, with one that is changed and another one with another name. */
  await page.getByRole('button', { name: 'More for Tiburón #1' }).click();
  await page.getByRole('group', { name: 'Tiburón #1' }).getByRole('button', { name: 'Rename' }).click();
  await page.getByRole('textbox', { name: 'Skin name' }).fill('Renamed');
  await page.keyboard.press('Enter');
  await expect(list(page).filter({ hasText: 'Renamed' })).toHaveCount(1);
  const recover = () => page.getByLabel('Recover skins').setInputFiles(path);
  await recover();
  await expect(said(page)).toHaveText('3 were already here.');

  const changed = { ...THREE[1], layers: [THREE[1].layers[0], { ...THREE[1].layers[1], color: '#123456' }] } as Project;
  await keep(page, [changed]);
  for (const words of ['1 skin recovered. 2 were already here.', '3 were already here.', '3 were already here.']) {
    await recover();
    await expect(said(page)).toHaveText(words);
  }
  const last = (await allOf(page)).skins;
  expect(last).toHaveLength(4);
  expect(last.find((skin) => skin.id === id(2))!.project).toEqual(changed);
  await expect(list(page).filter({ hasText: 'Same name copy' })).toHaveCount(1);
});

test('AC-028-1 a tip of a skin comes back with it', async ({ page }) => {
  await keep(page, [withTip]);
  await addImages(page, ['one', 'both'], 20);
  const { path } = await saveAll(page);
  await clear(page);
  await page.goto('');
  await page.getByLabel('Open project file').setInputFiles(path);
  await expect(said(page)).toHaveText('1 skin recovered.');
  const { skins, brushes } = await allOf(page);
  expect(skins[0].project.brushes).toEqual([tip]);
  expect(brushes).toEqual([tip]);
});

test('AC-028-3 a damaged skin is named, and the others are recovered', async ({ page, errors }) => {
  await keep(page, THREE);
  await addImages(page, ['one', 'both'], 60);
  const { path } = await saveAll(page);
  const bytes = await readFile(path);
  bytes[bytes.indexOf('Tiburon_1.wingpainter') + 300] ^= 0xff;
  await clear(page);
  await page.goto('');
  await page.getByLabel('Open project file').setInputFiles({ name: 'skins.zip', mimeType: '', buffer: bytes });
  await expect(said(page)).toHaveText('2 skins recovered.');
  await expect(page.locator('wp-keep-skins').getByRole('alert')).toHaveText('Damaged, so not recovered: Tiburón #1.');
  await expect(list(page)).toHaveCount(2);

  for (const file of [bytes.subarray(0, 900), Buffer.from('nothing')]) {
    await page.getByLabel('Recover skins').setInputFiles({ name: 'skins.zip', mimeType: '', buffer: file });
    await expect(page.locator('wp-keep-skins').getByRole('alert')).toContainText('This file is damaged');
  }
  await expect(list(page)).toHaveCount(2);

  /* From the editor it says where it goes. */
  await openEditor(page);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByLabel('Open project file').setInputFiles(path);
  await expect(page.getByRole('banner').getByRole('alert')).toContainText('This file has many skins.');
  errors.length = 0;
});

test('AC-028-4 a hundred skins with large images, without having them all in memory', async ({ page }) => {
  test.slow();
  const many = Array.from({ length: 100 }, (_, i) => projectOf(id(i + 1), 'toy', `Skin ${i + 1}`, [marks([`image-${i}`])]));
  await keep(page, many);
  await addImages(page, many.map((_, i) => `image-${i}`), 500);
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('HeapProfiler.collectGarbage');
  /* What scripts hold, with the bytes that are out of the heap. */
  const inUse = async () => {
    const { usedSize, backingStorageSize = 0 } = (await devtools.send('Runtime.getHeapUsage')) as { usedSize: number; backingStorageSize?: number };
    return usedSize + backingStorageSize;
  };
  const start = await inUse();
  const { path } = await saveAll(page);
  const { length } = await readFile(path);
  expect(length).toBeGreaterThan(70_000_000);
  await devtools.send('HeapProfiler.collectGarbage');
  expect((await inUse()) - start).toBeLessThan(20_000_000);
  await clear(page);
  await page.goto('');
  await page.getByLabel('Open project file').setInputFiles(path);
  await expect(said(page)).toHaveText('100 skins recovered.', { timeout: 60_000 });
  expect((await allOf(page)).images).toHaveLength(100);
});

test('AC-028-5 the browser is asked to keep the data, and a no bothers nobody', async ({ page }) => {
  await page.addInitScript(() => {
    navigator.storage.persisted = () => Promise.resolve(false);
    navigator.storage.persist = () => {
      sessionStorage['asked'] = Number(sessionStorage['asked'] ?? 0) + 1;
      return Promise.resolve(false);
    };
  });
  const asked = () => page.evaluate(() => Number(sessionStorage['asked'] ?? 0));
  await page.goto('');
  await expect(page.getByRole('heading', { name: 'Choose an aircraft' })).toBeVisible();
  expect(await asked()).toBe(0);
  await openEditor(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Mine');
  await expect.poll(asked).toBe(1);
  await expect(page.getByRole('alert')).toHaveCount(0);
  await page.reload();
  await painted(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Mine too');
  await page.waitForTimeout(1500);
  expect(await asked()).toBe(1);
});

test('AC-028-1 after some work a copy is offered, in one line that can be closed', async ({ page }) => {
  await keep(page, THREE);
  const line = page.getByText('Your skins are only in this browser.');
  await expect(line).toBeVisible();
  await page.locator('wp-keep-skins').getByRole('button', { name: 'Close' }).click();
  await expect(line).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Save all my skins' })).toBeVisible();
  await expect(line).toHaveCount(0);
});
