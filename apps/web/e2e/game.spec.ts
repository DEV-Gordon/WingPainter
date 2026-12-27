import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { chooserGives, gameFiles, onDisk, written } from './invented-game';
import { addLayers, expect, home, keep, painted, PLAIN, projectOf, showAircraft, test, within } from './site';

const FIND = { name: 'Find my War Thunder' };
const row = (name: string) => ({ name: new RegExp(`^${name}`) });
const files = gameFiles();

/** Without the maps of this copy: like the published site. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']));
});

test('AC-012-1 AC-012-2 AC-012-8 from the folder to a skin, without writing or sending anything', async ({ page }) => {
  await chooserGives(page, files);
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' || request.postData() || request.url().length > 300) sent.push(`${request.method()} ${request.url()}`);
  });
  await page.getByRole('button', FIND).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await expect(page.getByRole('button', row('Spitfire'))).toHaveCount(0);
  await page.getByRole('button', row('Su-25')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await expect(page.getByRole('note')).toHaveCount(0);
  await page.getByRole('banner').getByLabel('Skin name').fill('From my game');
  const file = page.waitForEvent('download');
  await page.keyboard.press('Control+e');
  const skin = unzipSync(await readFile(await (await file).path()));
  const blk = Object.entries(skin).find(([name]) => name.endsWith('.blk'))!;
  expect(new TextDecoder().decode(blk[1])).toContain('from:t="su_25_c*"');
  expect(sent).toEqual([]);
  expect(await written(page)).toEqual([]);
});

test('AC-012-3 while an aircraft is read, the page is not frozen, and it says how much is left', async ({ page }) => {
  await chooserGives(page, files);
  await page.getByRole('button', FIND).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await page.evaluate(() => {
    const page = window as unknown as { longest: number };
    page.longest = 0;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      page.longest = Math.max(page.longest, now - last);
      last = now;
      if (!document.querySelector('wp-editor-page input[aria-label="Skin name"]')) setTimeout(tick, 10);
    };
    tick();
  });
  await page.getByRole('button', row('Su-25')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await expect(page.getByText(/^Reading the Su-25 from your game, \d+ %$/)).toBeVisible();
  await painted(page);
  expect(await page.evaluate(() => (window as unknown as { longest: number }).longest)).toBeLessThan(within(1000));
});

test('AC-012-7 an aircraft that was opened opens without the folder, with its skin', async ({ page }) => {
  await chooserGives(page, files);
  await page.getByRole('button', FIND).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await page.getByRole('button', row('A-10C')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Warthog');
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  /* The next visit: the folder is remembered, and the browser wants to be asked again. */
  await page.addInitScript(() => {
    let answer: PermissionState = 'prompt';
    FileSystemHandle.prototype.queryPermission = async () => answer;
    FileSystemHandle.prototype.requestPermission = async () => (answer = 'granted');
  });
  await page.goto('');
  await page.reload();
  await showAircraft(page);
  await expect(page.getByRole('status')).toHaveText('537 aircraft');
  await page.getByRole('button', { name: 'My skins' }).click();
  await page.getByRole('link', { name: 'Continue Warthog' }).click();
  await painted(page);
  await expect(page.getByRole('banner').getByLabel('Skin name')).toHaveValue('Warthog');
  await home(page);
  await page.getByRole('button', { name: 'Open my War Thunder' }).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
});

test('AC-012-7 a skin of before opens the same on the shape of the game', async ({ page }) => {
  await keep(page, [projectOf('old', 'su-25', 'Red seven')]);
  await chooserGives(page, files);
  await expect(page.getByText('The Su-25 is read from your game. Find your War Thunder to go on.')).toBeVisible();
  await page.getByRole('button', FIND).click();
  await page.getByRole('link', { name: 'Continue Red seven' }).click();
  await painted(page);
  await expect(page.getByRole('banner').getByLabel('Skin name')).toHaveValue('Red seven');
});

test('AC-012-13 what was assumed is said in one line, once', async ({ page }) => {
  await chooserGives(page, files);
  await page.getByRole('button', FIND).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await page.getByRole('button', row('F-15A')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await expect(page.getByRole('note')).toContainText('The air intake could not be found');
  await expect(page.getByRole('note')).not.toContainText('Left and right');
  await page.getByRole('button', { name: 'Got it' }).click();
  await expect(page.getByRole('note')).toHaveCount(0);
  /* It goes from the screen at once, and from what is kept a moment later. */
  const kept = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('wingpainter-game');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      const all = await new Promise<{ doubts: string[] }[]>((resolve, reject) => {
        const request = db.transaction('aircraft').objectStore('aircraft').getAll();
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
      });
      db.close();
      return all.flatMap(({ doubts }) => doubts);
    });
  await expect.poll(kept).toEqual([]);
  await page.reload();
  await painted(page);
  await expect(page.getByRole('note')).toHaveCount(0);
});

test('AC-012-6 AC-019-7 a damaged aircraft says so with its name, and the others still work', async ({ page }) => {
  await chooserGives(page, files);
  await page.getByRole('button', FIND).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await page.getByRole('button', row('F-4')).first().click();
  /* Its shape cannot be shown, and the list still works. */
  await expect(page.getByRole('alert')).toContainText('The F-4C Phantom II could not be read from your game.');
  await page.getByRole('link', { name: 'Start painting' }).click();
  await expect(page.getByRole('link', { name: 'Choose an aircraft' })).toBeVisible();
  await expect(page.getByRole('alert')).toContainText('could not be read from your game. Let Steam or its launcher check the files');
  await expect(page.getByRole('alert')).toContainText('F-4C');
  await page.getByRole('link', { name: 'Choose an aircraft' }).click();
  await page.getByRole('button', row('Su-25')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
});

test('AC-012-6 a folder that is not the game, or one inside it, says which one to choose', async ({ page }) => {
  await chooserGives(page, files, 'War Thunder/UserSkins');
  const choose = async (folder: string) => {
    await page.evaluate((folder) => ((window as unknown as { chosen: string }).chosen = folder), folder);
    await page.getByRole('button', FIND).click();
  };
  await choose('War Thunder/UserSkins');
  await expect(page.getByRole('alert')).toContainText('UserSkins is a folder inside the game. Go up and choose the one called War Thunder.');
  await choose('War Thunder/UserSkins/template_su_25');
  await expect(page.getByRole('alert')).toContainText('inside the game');
  await page.evaluate(async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Holiday', { create: true }));
  await choose('Holiday');
  await expect(page.getByRole('alert')).toContainText('War Thunder is not in Holiday. Choose the folder called War Thunder');
  /* The one above, and one with the shapes. */
  await choose('');
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await expect(page.getByRole('alert')).toHaveCount(0);
});

test('AC-012-6 choosing a damaged game after a good one leaves the good one', async ({ page }) => {
  const other = Object.fromEntries(Object.entries(files).map(([path, bytes]) => [`Old/War Thunder/${path}`, path.endsWith('dynModelDesc.bin') ? new Uint8Array(40).fill(9) : bytes]));
  await chooserGives(page, { ...files, ...other });
  await page.getByRole('button', FIND).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await page.evaluate(() => ((window as unknown as { chosen: string }).chosen = 'War Thunder/Old'));
  await page.getByRole('button', { name: 'Change folder' }).click();
  await expect(page.getByRole('alert')).toContainText('The folder could not be read.');
  await page.getByRole('button', row('Su-25')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
});

test('AC-012-6 in Program Files, where the browser refuses the folder, there is another way', async ({ page }) => {
  const folder = onDisk(files);
  await page.addInitScript(() => (window.showDirectoryPicker = () => Promise.reject(new DOMException('', 'AbortError'))));
  await page.goto('');
  await page.getByRole('button', FIND).click();
  await expect(page.getByText('Did the browser refuse the folder? Look in Other ways.')).toBeVisible();
  await page.getByRole('button', { name: 'Other ways' }).click();
  await page.getByLabel('Choose it as files').setInputFiles(join(folder, 'content'));
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await page.getByLabel('Choose it as files').waitFor({ state: 'detached' });
});

test('AC-012-1 a browser without a folder button uses the plain chooser', async ({ page }) => {
  const folder = onDisk(files);
  await page.addInitScript(() => delete (window as { showDirectoryPicker?: unknown }).showDirectoryPicker);
  await page.goto('');
  await page.getByLabel('Find my War Thunder').setInputFiles(folder);
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await page.getByRole('button', row('Su-25')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  /* The game made this file for the template: there is nothing to look for. */
  await addLayers(page, ['Weathering']);
  await expect(page.getByRole('button', { name: 'Use that file' })).toBeVisible();
});

test('without the game, an aircraft that was never read says what to do', async ({ page }) => {
  await page.goto('#/editor/su-25');
  await expect(page.getByRole('alert')).toContainText('The Su-25 is read from your game. Go to the list of aircraft, find your War Thunder');
});

test('AC-012-13 a number on a place that both sides share says that it reads backwards', async ({ page }) => {
  await chooserGives(page, files);
  await page.getByRole('button', FIND).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await page.getByRole('button', row('F-15A')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await page.getByRole('button', { name: 'Got it' }).click();
  await addLayers(page, ['Numbers']);
  await expect(page.getByRole('note')).toHaveCount(0);
  await page.getByRole('button', { name: 'Wing tops' }).click();
  await expect(page.getByRole('note')).toHaveText('Left and right wear the same paint here, so the number reads backwards on one side.');
  await page.getByRole('button', { name: 'Nose' }).click();
  await expect(page.getByRole('note')).toHaveCount(0);
});

test('AC-012-7 the aircraft that were kept can be deleted, and the skins stay', async ({ page }) => {
  await chooserGives(page, files);
  await page.getByRole('button', FIND).click();
  await expect(page.getByRole('status')).toHaveText('5 aircraft');
  await expect(page.getByText('kept in this browser')).toHaveCount(0);
  await page.getByRole('button', row('Su-25')).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Stays here');
  await expect(page.getByText('Saved in this browser')).toBeVisible();
  await page.getByRole('link', { name: 'WingPainter' }).click();
  await expect(page.getByText(/1 aircraft from your game is kept in this browser: \d+ MB\./)).toBeVisible();
  const remove = page.getByRole('button', { name: 'Delete the aircraft kept in this browser' });
  await remove.click();
  await expect(page.getByRole('button', { name: 'Keep them' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(remove).toBeFocused();
  await remove.click();
  await page.getByRole('button', { name: 'Delete aircraft' }).click();
  await expect(page.getByText('kept in this browser')).toHaveCount(0);
  /* The game is still there: it is read again, with its skin. */
  await page.getByRole('link', { name: 'Continue Stays here' }).click();
  await painted(page);
});

test('the first screen shows an aircraft of ours, which turns until it is touched', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('');
  const view = page.getByRole('application', { name: /^Our own Su-25/ });
  await expect(view).toBeVisible();
  const isMoving = async () => {
    const before = await view.screenshot(PLAIN);
    await page.waitForTimeout(400);
    return Buffer.compare(before, await view.screenshot(PLAIN)) !== 0;
  };
  await expect.poll(isMoving).toBe(true);
  await view.click();
  await expect.poll(isMoving).toBe(false);
});

test('for those who ask for less motion, it stays still', async ({ page }) => {
  await page.goto('');
  const view = page.getByRole('application', { name: /^Our own Su-25/ });
  await expect(view).toBeVisible();
  await page.waitForTimeout(1500);
  const before = await view.screenshot(PLAIN);
  await page.waitForTimeout(500);
  expect(Buffer.compare(before, await view.screenshot(PLAIN))).toBe(0);
});

for (const [device, agent] of [
  ['a phone', 'Mozilla/5.0 (Linux; Android 16; Pixel 10) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36'],
  ['an iPad', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15'],
])
  test.describe(device, () => {
    test.use({ userAgent: agent, hasTouch: true, viewport: device === 'a phone' ? { width: 390, height: 844 } : { width: 820, height: 1180 } });
    test('AC-024-5 it says to open the page where the game is, next to the aircraft, and nothing is cut', async ({ page }) => {
      await page.addInitScript(() => Object.defineProperty(navigator, 'maxTouchPoints', { get: () => 5 }));
      await page.goto('');
      await expect(page.getByText('Open this page on the computer where you play.')).toBeVisible();
      await expect(page.getByText('Find my War Thunder', { exact: true })).toHaveCount(0);
      await expect(page.getByLabel('Choose the copy of the folder')).toBeInViewport();
      await expect(page.getByRole('application', { name: /^Our own Su-25/ })).toBeInViewport({ ratio: 1 });
      expect(await page.locator('.planned').evaluate((e) => e.scrollHeight <= e.clientHeight)).toBe(true);
    });
  });
