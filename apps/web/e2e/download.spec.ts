import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { expect, openEditor, test } from './site';
import { toy } from './toy-files';

const main = (page: Page) => page.getByRole('banner').getByRole('button', { name: 'Download' });
const dialog = (page: Page) => page.getByRole('dialog');
const go = (page: Page) => dialog(page).getByRole('button', { name: 'Download', exact: true });
const open = async (download: Download) => unzipSync(await readFile(await download.path()));

/** The same aircraft with three variants. The last one has nobody's word for it yet. */
const withVariants = async (page: Page) => {
  const [first] = toy.variants;
  const variants = [first, { ...first, id: 'b', name: 'Toy B/2', file: 'toy_b' }, { ...first, id: 'c', name: 'Toy C', file: 'toy_c', status: 'to test' as const }];
  await page.route('**/toy/platform.json', (route) => route.fulfill({ json: { ...toy, variants } }));
};

test('a download right after typing the name, or after closing the last one, is not lost', async ({ page }) => {
  await openEditor(page);
  /* All in one go, faster than any hand: the page gets no time in between. */
  const first = page.waitForEvent('download');
  await page.getByRole('banner').getByLabel('Skin name').evaluate((field: HTMLInputElement) => {
    field.value = 'Fast';
    field.dispatchEvent(new Event('input', { bubbles: true }));
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', ctrlKey: true, bubbles: true }));
  });
  expect((await first).suggestedFilename()).toBe('Fast.zip');
  await expect(page.getByRole('dialog')).toContainText('Your skin is ready');
  const second = page.waitForEvent('download');
  await page.getByRole('dialog').evaluate((dialog: HTMLDialogElement) => {
    dialog.close();
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', ctrlKey: true, bubbles: true }));
  });
  expect((await second).suggestedFilename()).toBe('Fast.zip');
});

test('AC-004-1 a named skin downloads at once, with both textures', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Tiburón del Desierto #1');
  const saved = page.waitForEvent('download');
  await page.keyboard.press('Control+e');
  const download = await saved;
  expect(download.suggestedFilename()).toBe('Tiburon_del_Desierto_1.zip');
  const zip = await open(download);
  const folder = 'Tiburon_del_Desierto_1/';
  expect(Object.keys(zip)).toEqual([`${folder}b_52h.blk`, `${folder}b_52h.tga`, `${folder}toy_2_c.tga`]);
  expect(new TextDecoder().decode(zip[`${folder}b_52h.blk`])).toContain('from:t="toy_2_c*"\r\n  to:t="toy_2_c.tga"');
  for (const name of ['b_52h.tga', 'toy_2_c.tga']) expect(zip[folder + name]).toHaveLength(18 + 512 * 512 * 4);
  await expect(dialog(page)).toContainText('Your skin is ready');
  await expect(dialog(page)).toContainText('put the Tiburon_del_Desierto_1 folder in UserSkins, inside War Thunder.');
  await dialog(page).getByRole('button', { name: 'Keep painting' }).click();
  await expect(dialog(page)).toHaveCount(0);
});

test('with variants to choose it asks, also for a name the game can list', async ({ page }) => {
  await withVariants(page);
  await openEditor(page);
  await main(page).click();
  const name = dialog(page).getByLabel('Skin name');
  await expect(name).toBeFocused();
  await expect(name).toHaveValue('Toy Tactical');
  await expect(dialog(page)).toContainText('The game will list it as Toy_Tactical.');
  /* Writing takes the place of the automatic one. */
  await page.keyboard.type('Fox');
  await expect(name).toHaveValue('Fox');
  await name.fill('');
  await expect(go(page)).toBeDisabled();
  await name.fill('★★★');
  await expect(dialog(page)).toContainText('Use at least one letter');
  await expect(go(page)).toBeDisabled();
  await name.fill('Red Devil');
  await expect(dialog(page)).toContainText('The game will list it as Red_Devil.');
  const saved = page.waitForEvent('download');
  await name.press('Enter');
  expect((await saved).suggestedFilename()).toBe('Red_Devil.zip');
  await expect(page.getByRole('banner').getByLabel('Skin name')).toHaveValue('Red Devil');
});

test('several variants: one always stays, and the choice is remembered', async ({ page }) => {
  await withVariants(page);
  await openEditor(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Red Devil');
  await main(page).click();
  const box = (name: string) => dialog(page).getByRole('checkbox', { name, exact: true });
  await expect(box('Toy')).toBeChecked();
  await box('Toy').click();
  await expect(box('Toy')).toBeChecked();
  await expect(dialog(page)).not.toContainText('nobody has checked');
  await dialog(page).getByRole('button', { name: 'Select all' }).click();
  await expect(box('Toy C (to test)')).toBeChecked();
  await expect(dialog(page)).toContainText('nobody has checked');
  await expect(dialog(page)).toContainText('Red_Devil_Toy, Red_Devil_Toy_B2 and 1 more');
  await box('Toy C (to test)').uncheck();
  const saved = page.waitForEvent('download');
  await go(page).click();
  expect(Object.keys(await open(await saved)).map((path) => path.split('/')[0])).toEqual([...Array(3).fill('Red_Devil_Toy'), ...Array(3).fill('Red_Devil_Toy_B2')]);
  await page.waitForTimeout(500);
  await openEditor(page);
  await page.reload();
  await main(page).click();
  await expect(box('Toy B/2')).toBeChecked();
  await expect(box('Toy C (to test)')).not.toBeChecked();
});

test('AC-004-4 a failure or a cancellation keeps the project and lets try again', async ({ page, errors }) => {
  let answer: 'fail' | 'wait' | 'work' = 'fail';
  const waiting: (() => void)[] = [];
  await page.context().route('**/maps/sheet*.webp', async (route) => {
    if (answer === 'fail') return route.abort();
    if (answer === 'wait') await new Promise<void>((resolve) => waiting.push(resolve));
    return route.fallback();
  });
  await openEditor(page);
  await page.getByRole('banner').getByLabel('Skin name').fill('Red Devil');
  await main(page).click();
  await expect(dialog(page).getByRole('alert')).toContainText('try again');
  answer = 'wait';
  await go(page).click();
  await expect(dialog(page).getByRole('progressbar')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog(page).getByRole('alert')).toContainText('Stopped');
  await expect(dialog(page).getByLabel('Skin name')).toHaveValue('Red Devil');
  answer = 'work';
  waiting.forEach((resolve) => resolve());
  const saved = page.waitForEvent('download');
  await go(page).click();
  expect(Object.keys(await open(await saved))).toHaveLength(3);
  /* The browser itself reports the requests that were cut. */
  expect(errors.splice(0).every((error) => error.includes('Failed to load resource'))).toBe(true);
});

test('How to install is there at any time', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'How to install' }).click();
  await expect(dialog(page).getByRole('listitem')).toHaveCount(3);
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
});

const REAL = 'public/platforms is not in the public repository. See docs/legal.md.';

test('AC-004-3 one variant in under 5 s, and the page keeps answering', async ({ page, context }) => {
  test.skip(!existsSync('public/platforms/su-25'), REAL);
  test.skip(!!process.env['CI'], 'A shared machine says nothing about speed.');
  await context.unrouteAll();
  await openEditor(page, 'su-25');
  await page.getByRole('banner').getByLabel('Skin name').fill('Red Devil');
  await main(page).click();
  await page.evaluate(() => {
    let last = performance.now();
    const seen = { longest: 0 };
    Object.assign(window, { seen });
    setInterval(() => {
      seen.longest = Math.max(seen.longest, performance.now() - last);
      last = performance.now();
    }, 10);
  });
  const saved = page.waitForEvent('download');
  const start = Date.now();
  await go(page).click();
  const zip = await open(await saved);
  const seconds = (Date.now() - start) / 1000;
  const longest = await page.evaluate(() => (window as unknown as { seen: { longest: number } }).seen.longest);
  console.log(`Su-25: ${seconds.toFixed(1)} s, longest pause of the page ${longest.toFixed(0)} ms`);
  expect(Object.keys(zip)).toEqual(['Red_Devil/su_25.blk', 'Red_Devil/su_25.tga']);
  expect(zip['Red_Devil/su_25.tga']).toHaveLength(18 + 2048 * 2048 * 4);
  expect(seconds).toBeLessThan(5);
  expect(longest).toBeLessThan(300);
});

test('AC-004-6 the eight F-35A in under 12 s', async ({ page, context }) => {
  test.skip(!existsSync('public/platforms/f-35a'), REAL);
  test.skip(!!process.env['CI'], 'A shared machine says nothing about speed.');
  await context.unrouteAll();
  await openEditor(page, 'f-35a');
  await page.getByRole('banner').getByLabel('Skin name').fill('Red Devil');
  await main(page).click();
  await dialog(page).getByRole('button', { name: 'Select all' }).click();
  const saved = page.waitForEvent('download');
  const start = Date.now();
  await go(page).click();
  const zip = await open(await saved);
  const seconds = (Date.now() - start) / 1000;
  console.log(`Eight F-35A: ${seconds.toFixed(1)} s`);
  expect(Object.keys(zip)).toHaveLength(16);
  expect(seconds).toBeLessThan(12);
});

test('AC-004-1 on a slow computer, Enter right after writing the name is not lost', async ({ page }) => {
  await withVariants(page);
  await openEditor(page);
  await main(page).click();
  await dialog(page).getByLabel('Skin name').fill('');
  await expect(go(page)).toBeDisabled();
  /* A name without letters still downloads nothing. */
  await page.keyboard.press('Enter');
  const file = page.waitForEvent('download', { timeout: 20_000 });
  /* The page is busy, so the letter and Enter arrive together. */
  const busy = page.evaluate(() => {
    const end = performance.now() + 1000;
    while (performance.now() < end);
  });
  await Promise.all([busy, page.keyboard.press('F'), page.keyboard.press('Enter')]);
  expect((await file).suggestedFilename()).toBe('F.zip');
});
