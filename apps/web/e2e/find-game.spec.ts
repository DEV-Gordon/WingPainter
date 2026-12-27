import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { chooserGives, gameFiles, onDisk, withLargeTextures, written } from './invented-game';
import { addLayers, expect, painted, test } from './site';

const files = gameFiles();
const FIND = { name: 'Find my War Thunder' };
const link = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const aircraft = (page: Page) => page.getByRole('region', { name: 'Choose an aircraft' }).getByRole('status');

/** Without the maps of this copy: like the published site. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']));
});

/** Drops something of the disk on the page, as the mouse does. */
const drop = async (page: Page, path: string, look?: () => Promise<void>) => {
  const browser = await page.context().newCDPSession(page);
  const send = (type: 'dragEnter' | 'dragOver' | 'drop') => browser.send('Input.dispatchDragEvent', { type, x: 300, y: 300, data: { items: [], files: [path], dragOperationsMask: 1 } });
  await send('dragEnter');
  /* As long as it is held, the browser says so again and again. */
  let held = true;
  const holding = (async () => {
    while (held) {
      await send('dragOver');
      await page.waitForTimeout(50);
    }
  })();
  try {
    await look?.();
    /* No hand is faster, and a drop in the same moment is lost by the browser. */
    await page.waitForTimeout(300);
  } finally {
    held = false;
  }
  await holding;
  await send('drop');
};

const paint = async (page: Page) => {
  await page.getByRole('button', { name: /^Su-25/ }).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
};

test('AC-024-1 AC-024-6 the first screen has one button, one line and three links, for the keyboard too', async ({ page }) => {
  await page.goto('');
  const ask = page.locator('wp-find-game');
  await expect(ask.getByRole('button')).toHaveText(['Find my War Thunder', 'Where is it?', 'Is it safe?', 'Other ways']);
  await expect(ask.locator('p')).toHaveText(['Only read. Nothing leaves your computer.']);
  await ask.getByRole('button', FIND).focus();
  for (const [name, text] of [['Where is it?', 'In Steam, right click War Thunder'], ['Is it safe?', 'The page can only read'], ['Other ways', 'Drag the folder here']]) {
    await page.keyboard.press('Tab');
    await expect(link(page, name)).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(ask.locator('.more')).toHaveCount(1);
    await expect(ask.locator('.more')).toContainText(text);
    await expect(link(page, name)).toHaveAttribute('aria-expanded', 'true');
  }
  await page.keyboard.press('Enter');
  await expect(ask.locator('.more')).toHaveCount(0);
  await page.getByRole('button', { name: 'ES, español' }).click();
  await expect(ask.getByRole('button')).toHaveText(['Buscar mi War Thunder', '¿Dónde está?', '¿Es seguro?', 'Otras formas']);
});

for (const [what, inside] of [['the game', ''], ['the folder above it', '..'], ['content', 'content']])
  for (const handles of [true, false])
    test(`AC-024-2 a dropped folder is read: ${what}${handles ? '' : ', in a browser that gives no handle'}`, async ({ page }) => {
      if (!handles) await page.addInitScript(() => delete (DataTransferItem.prototype as { getAsFileSystemHandle?: unknown }).getAsFileSystemHandle);
      await page.goto('');
      await expect(aircraft(page)).toHaveText('537 aircraft');
      await drop(page, join(onDisk(files), inside), () => expect(page.getByText('Drop the War Thunder folder')).toBeVisible());
      await expect(page.getByText('Drop the War Thunder folder')).toHaveCount(0);
      await expect(aircraft(page)).toHaveText('5 aircraft');
      if (!inside) await paint(page);
    });

test('AC-024-2 if the browser refuses the handle of a dropped folder, it is read without it', async ({ page }) => {
  await page.addInitScript(() => (DataTransferItem.prototype.getAsFileSystemHandle = () => Promise.reject(new DOMException('', 'NotAllowedError'))));
  await page.goto('');
  await drop(page, onDisk(files));
  await expect(aircraft(page)).toHaveText('5 aircraft');
});

test('AC-024-2 AC-024-4 a dropped file, or another folder, says what to do and opens the other ways', async ({ page }) => {
  const folder = onDisk({ 'Holiday/beach.txt': new Uint8Array(4) });
  await page.goto('');
  await expect(aircraft(page)).toHaveText('537 aircraft');
  await drop(page, join(folder, 'Holiday/beach.txt'));
  await expect(page.getByRole('alert')).toHaveText('That is not a folder. Drop the one called War Thunder.');
  await expect(link(page, 'Other ways')).toHaveAttribute('aria-expanded', 'true');
  await drop(page, join(folder, 'Holiday'));
  await expect(page.getByRole('alert')).toContainText('War Thunder is not in Holiday.');
  await expect(page.getByText('Drag the folder here')).toBeVisible();
});

test('AC-024-2 a folder that is taken away again leaves nothing on the page', async ({ page }) => {
  await page.goto('');
  await expect(aircraft(page)).toHaveText('537 aircraft');
  const browser = await page.context().newCDPSession(page);
  for (const type of ['dragEnter', 'dragOver'] as const) await browser.send('Input.dispatchDragEvent', { type, x: 300, y: 300, data: { items: [], files: [onDisk(files)], dragOperationsMask: 1 } });
  await expect(page.getByText('Drop the War Thunder folder')).toHaveCount(0);
  await expect(aircraft(page)).toHaveText('537 aircraft');
});

test('AC-024-4 closing the window of the browser only points to the other ways', async ({ page }) => {
  await page.addInitScript(() => (window.showDirectoryPicker = () => Promise.reject(new DOMException('', 'AbortError'))));
  await page.goto('');
  await page.getByRole('button', FIND).click();
  await expect(page.getByText('Did the browser refuse the folder? Look in Other ways.')).toBeVisible();
  await expect(link(page, 'Other ways')).toHaveAttribute('aria-expanded', 'false');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('AC-024-3 with only content an aircraft is painted and downloaded, and what is missing is said where it is needed', async ({ page }) => {
  await chooserGives(page, withLargeTextures(files), 'War Thunder/content');
  await link(page, 'Other ways').click();
  await link(page, 'Choose only content').click();
  await expect(aircraft(page)).toHaveText('5 aircraft');
  await paint(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Only content');
  const file = page.waitForEvent('download');
  await page.keyboard.press('Control+e');
  expect((await file).suggestedFilename()).toBe('Only_content.zip');
  await expect(page.getByRole('dialog')).toContainText('Some aircraft are larger in the game. To know, choose the whole War Thunder folder');
  await page.getByRole('button', { name: 'Keep painting' }).click();
  await addLayers(page, ['Skin from your game']);
  const picker = page.getByRole('dialog', { name: 'Skin from your game' });
  await picker.getByRole('button', { name: 'I understand' }).click();
  await expect(picker).toContainText('You chose only the aircraft of your game. To see your skins, choose the whole War Thunder folder.');
  await page.evaluate(() => ((window as unknown as { chosen: string }).chosen = 'War Thunder'));
  await picker.getByRole('button', { name: 'Change folder' }).click();
  await expect(picker).toContainText('There are no skins for the Su-25 in your UserSkins folder.');
  expect(await written(page)).toEqual([]);
});
