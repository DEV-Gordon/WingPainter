import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { chooserGives, gameFiles, withLargeTextures, written, type Files } from './invented-game';
import { expect, painted, test } from './site';

const files = gameFiles();
const dialog = (page: Page) => page.getByRole('dialog');
const banner = (page: Page) => page.getByRole('banner');
const BYTES = { 2048: 18 + 2048 * 2048 * 4, 4096: 18 + 4096 * 4096 * 4 } as const;

/** Without the maps of this copy: like the published site. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']));
});

const openSu25 = async (page: Page, game: Files) => {
  await chooserGives(page, game);
  await page.getByRole('button', { name: 'Find my War Thunder' }).click();
  await expect(page.getByRole('status')).toHaveText('4 models, 5 aircraft');
  await page.getByRole('button', { name: /^Su-25/ }).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await banner(page).getByLabel('Skin name').fill('Sharp');
};

/** The bytes of each `.tga`, and how large the pictures say they are. */
const download = async (page: Page, press: () => Promise<void>) => {
  const file = page.waitForEvent('download');
  await press();
  const skin = unzipSync(await readFile(await (await file).path()));
  return Object.entries(skin).filter(([name]) => name.endsWith('.tga')).map(([name, bytes]) => ({ name, length: bytes.length, side: bytes[12] + bytes[13] * 256, bytes }));
};

test('AC-016-3 AC-016-6 an aircraft of 4096 downloads at that size, says so, and the second time its map is there', async ({ page }) => {
  test.setTimeout(240_000);
  await openSu25(page, withLargeTextures(files));
  const first = download(page, () => page.keyboard.press('Control+e'));
  await expect(dialog(page)).toContainText('4096 × 4096');
  await expect(dialog(page).getByRole('progressbar', { name: 'Preparing the large size' })).toBeVisible();
  await expect(dialog(page).getByRole('progressbar', { name: 'Painting' })).toBeVisible({ timeout: 90_000 });
  const [body] = await first;
  expect([body.side, body.length]).toEqual([4096, BYTES[4096]]);
  await expect(dialog(page)).toContainText('4096 × 4096, the size of this aircraft in the game.');
  let prepared = false;
  void dialog(page).getByRole('progressbar', { name: 'Preparing the large size' }).waitFor({ timeout: 60_000 }).then(() => (prepared = true), () => {});
  const again = await download(page, () => dialog(page).getByRole('button', { name: 'Download again' }).click());
  expect(prepared).toBe(false);
  expect(Buffer.compare(again[0].bytes, body.bytes)).toBe(0);
  expect(await written(page)).toEqual([]);
  /* On another visit, without the folder, the map is still there. */
  await expect(page.getByText('Saved in this browser', { exact: true })).toBeVisible();
  await page.addInitScript(() => (FileSystemHandle.prototype.queryPermission = async () => 'prompt'));
  await page.reload();
  await painted(page);
  const [later] = await download(page, () => page.keyboard.press('Control+e'));
  expect(Buffer.compare(later.bytes, body.bytes)).toBe(0);
});

test('AC-016-6 cancelling while the large map is made leaves everything as it was', async ({ page }) => {
  test.setTimeout(180_000);
  await openSu25(page, withLargeTextures(files));
  await page.keyboard.press('Control+e');
  await expect(dialog(page).getByRole('progressbar', { name: 'Preparing the large size' })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page).getByRole('alert')).toContainText('Stopped');
  await expect(dialog(page).getByLabel('Skin name')).toHaveValue('Sharp');
  const kept = () =>
    page.evaluate(
      () =>
        new Promise<string[]>((resolve) => {
          const open = indexedDB.open('wingpainter-game');
          open.onsuccess = () => {
            const all = open.result.transaction('aircraft').objectStore('aircraft').getAll();
            all.onsuccess = () => {
              open.result.close();
              resolve((all.result as { pictures: { name: string }[] }[]).flatMap(({ pictures }) => pictures.map(({ name }) => name)));
            };
          };
        }),
    );
  await page.waitForTimeout(1500);
  expect((await kept()).filter((name) => name.includes('4096'))).toEqual([]);
  const [body] = await download(page, () => dialog(page).getByRole('button', { name: 'Download', exact: true }).click());
  expect(body.length).toBe(BYTES[4096]);
});

test('AC-016-9 without the large textures the download is 2048, and the dialog does not promise more', async ({ page }) => {
  await openSu25(page, files);
  const sheets = await download(page, () => page.keyboard.press('Control+e'));
  expect(sheets.map(({ length }) => length)).toEqual([BYTES[2048]]);
  await expect(dialog(page)).toContainText('2048 × 2048.');
  await expect(dialog(page)).not.toContainText('in the game.');
});

test('AC-016-9 an aircraft kept from before works without its folder: at 2048, and it says how to get more', async ({ page }) => {
  await openSu25(page, withLargeTextures(files));
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  await page.addInitScript(() => (FileSystemHandle.prototype.queryPermission = async () => 'prompt'));
  await page.reload();
  await painted(page);
  const sheets = await download(page, () => page.keyboard.press('Control+e'));
  expect(sheets.map(({ length }) => length)).toEqual([BYTES[2048]]);
  await expect(dialog(page)).toContainText('2048 × 2048. The game has this aircraft at 4096 × 4096: for that size, open your War Thunder in the list of aircraft and download again.');
});
