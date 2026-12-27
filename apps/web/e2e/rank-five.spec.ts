import { readFile } from 'node:fs/promises';
import { unzipSync } from 'fflate';
import { chooserGives, gameFiles, withPropellers } from './invented-game';
import { addLayers, expect, painted, test } from './site';

/** Without the maps of this copy: like the published site. */
test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']));
});

test('AC-033-1 AC-033-3 an aircraft of rank V with propellers is painted, weathered and downloaded', async ({ page }) => {
  await chooserGives(page, withPropellers(gameFiles()));
  await page.getByRole('button', { name: 'Find my War Thunder' }).click();
  /* Two countries have it. */
  await expect(page.getByRole('status')).toHaveText('7 aircraft');
  await page.getByLabel('Rank').selectOption('Rank V');
  await expect(page.getByRole('status')).toHaveText('2 aircraft');
  await page.getByRole('button', { name: /^Tu-4.*USSR/ }).click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await addLayers(page);
  const settings = page.getByRole('region', { name: 'Layer settings' });
  await expect(settings.getByRole('slider', { name: 'Fading' })).toBeVisible();
  await expect(settings.getByRole('slider', { name: 'Soot' })).toHaveCount(0);
  await settings.getByRole('slider', { name: 'Fading' }).fill('80');
  await settings.getByRole('slider', { name: 'Dirt' }).fill('60');
  await page.getByRole('banner').getByLabel('Skin name').fill('Propellers');
  const file = page.waitForEvent('download');
  await page.keyboard.press('Control+e');
  await page.getByRole('dialog').getByRole('button', { name: 'Download', exact: true }).click();
  const skin = unzipSync(await readFile(await (await file).path()));
  expect(Object.keys(skin)).toEqual(expect.arrayContaining([expect.stringMatching(/tu_4\.blk$/), expect.stringMatching(/\.tga$/)]));
});
