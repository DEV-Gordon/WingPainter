import type { Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import { toyTga } from '../../../packages/engine/test/support/toy';
import { chooserGives, gameFiles, type Files } from './invented-game';
import { addLayers, expect, home, openEditor, painted, showAircraft, test } from './site';

const name = (page: Page) => page.getByRole('banner').getByLabel('Skin name');
const settings = (page: Page) => page.getByRole('region', { name: 'Layer settings' });
const layer = (page: Page, title: string) => page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: new RegExp(`^${title}`) }).first();

test('AC-020-1 from an aircraft to its folder in three clicks, without writing anything', async ({ page }) => {
  await page.goto('');
  await page.getByRole('button', { name: /^B-52/ }).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  const file = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download', exact: true }).click();
  const zip = unzipSync(await readFile(await (await file).path()));
  expect(new Set(Object.keys(zip).map((path) => path.split('/')[0]))).toEqual(new Set(['Toy']));
});

test('AC-020-2 AC-020-4 the name follows the skin until the user writes one, and an empty one comes back', async ({ page }) => {
  await openEditor(page);
  await expect(name(page)).toHaveValue('Toy Tactical');
  await settings(page).getByRole('group', { name: 'Pattern' }).getByRole('button', { name: 'Tiger' }).click();
  await expect(name(page)).toHaveValue('Toy Tiger');
  /* One step of undo for both. */
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(name(page)).toHaveValue('Toy Tactical');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect(name(page)).toHaveValue('Toy Tiger');

  await name(page).fill('');
  await page.waitForTimeout(700);
  await expect(name(page)).toHaveValue('');
  await layer(page, 'Base').click();
  await expect(name(page)).toHaveValue('Toy Tiger');

  await name(page).fill('Mine');
  await layer(page, 'Camouflage').click();
  await settings(page).getByRole('group', { name: 'Pattern' }).getByRole('button', { name: 'Splinter' }).click();
  await expect(name(page)).toHaveValue('Mine');
});

test('AC-020-3 a second skin of the same aircraft counts', async ({ page }) => {
  await openEditor(page);
  const size = page.getByRole('slider', { name: 'Size' });
  await size.fill('130');
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New skin' }).click();
  await expect(name(page)).toHaveValue('Toy');
  await addLayers(page, ['Camouflage']);
  await expect(name(page)).toHaveValue('Toy Tactical 2');
  await size.fill('140');
  await expect(name(page)).toHaveValue('Toy Tactical 2');
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  await home(page);
  await showAircraft(page);
  await page.getByRole('button', { name: /^B-52/ }).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await addLayers(page, ['Camouflage']);
  await expect(name(page)).toHaveValue('Toy Tactical 3');
});

test.describe('panel lines', () => {
  const without = (path: string): Files => Object.fromEntries(Object.entries(gameFiles()).filter(([file]) => !file.startsWith(path)));
  /** What the wand of the game does. */
  const wand = (page: Page) =>
    page.evaluate(async (text) => {
      const { getDirectoryHandle, getFileHandle } = Object.fromEntries(['getDirectoryHandle', 'getFileHandle'].map((key) => [key, (FileSystemDirectoryHandle.prototype as unknown as Record<string, (...args: unknown[]) => unknown>)[key]]));
      let folder = await navigator.storage.getDirectory();
      for (const name of ['War Thunder', 'UserSkins', 'template_su_25']) folder = (await getDirectoryHandle.call(folder, name, { create: true })) as FileSystemDirectoryHandle;
      const file = await ((await getFileHandle.call(folder, 'su_25_n.tga', { create: true })) as FileSystemFileHandle).createWritable();
      await file.write(Uint8Array.from(atob(text), (c) => c.charCodeAt(0)));
      await file.close();
    }, Buffer.from(toyTga(1024)).toString('base64'));

  const openSu25 = async (page: Page) => {
    await page.addInitScript(() => document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']));
    /* The game has no UserSkins until its first template. */
    await chooserGives(page, without('UserSkins/'));
    await page.getByRole('button', { name: 'Find my War Thunder' }).click();
    await expect(page.getByRole('status')).toHaveText('5 aircraft');
    await page.getByRole('button', { name: /^Su-25/ }).click();
    await page.getByRole('link', { name: 'Start painting' }).click();
    await painted(page);
    await addLayers(page, ['Weathering']);
  };

  test('AC-020-5 one thing to do, and Look again says when it is still not there', async ({ page }) => {
    await openSu25(page);
    const panel = settings(page);
    await expect(panel).toContainText('Shows the joints and rivets of the aircraft over your paint.');
    await expect(panel.getByText('su_25_n.tga').first()).toBeHidden();
    await page.screenshot({ path: test.info().outputPath('lines.png') });
    await panel.getByRole('button', { name: 'Look again' }).click();
    await expect(panel.getByText('It is not there yet. Press the wand of the Su-25')).toBeVisible();
    await wand(page);
    await panel.getByRole('button', { name: 'Look again' }).click();
    await panel.getByRole('button', { name: 'Use that file' }).click();
    await expect(panel.getByRole('slider', { name: 'Strength' })).toHaveValue('70');
  });

  test('AC-020-5 coming back from the game is enough', async ({ page }) => {
    await openSu25(page);
    await wand(page);
    await expect(settings(page).getByRole('button', { name: 'Use that file' })).toHaveCount(0);
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    await expect(settings(page).getByRole('button', { name: 'Use that file' })).toBeVisible();
  });

  test('AC-020-6 without the game, the way to bring the file is open', async ({ page }) => {
    await openEditor(page);
    await layer(page, 'Weathering').click();
    await expect(settings(page).getByRole('button', { name: 'Look again' })).toHaveCount(0);
    await expect(settings(page).getByText('template_b_52h')).toBeVisible();
    await expect(settings(page).getByText('Drop b_52h_n.tga here')).toBeVisible();
  });
});
