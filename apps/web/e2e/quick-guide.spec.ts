import { AxeBuilder } from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { chooserGives, gameFiles } from './invented-game';
import { addLayers, expect, openNew, test } from './site';
import { TABLETS, wrongForFingers, wrongForMouse } from './walk';

const card = (page: Page) => page.getByRole('group', { name: /^(Quick guide|Guía rápida)$/ });
const press = (page: Page, name: string) => card(page).getByRole('button', { name, exact: true });

test('AC-026-1 where the game is, in Steam and with the launcher, up to the button that finds it', async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']));
  await chooserGives(page, gameFiles());
  await page.goto('');
  await page.getByRole('button', { name: 'Where is it?' }).click();
  const steps = page.locator('wp-where-guide').getByRole('listitem');
  await expect(steps).toHaveText(['In your library, right click War Thunder.', 'Press Manage, and then Browse local files.', 'The folder that opens is the one. Come back here and choose it.']);
  await page.getByRole('button', { name: 'Launcher of Gaijin' }).click();
  await expect(steps).toHaveText(['On the desktop, right click the icon of War Thunder.', 'Press Open file location.', 'The folder that opens is the one. Come back here and choose it.']);
  expect((await new AxeBuilder({ page }).include('wp-find-game').analyze()).violations).toEqual([]);
  await page.getByRole('button', { name: 'Choose that folder' }).click();
  await expect(page.getByText('These are the aircraft in your game.')).toBeVisible();
});

test.describe('the first time', () => {
  test.use({ guided: true });

  test('AC-026-2 the steps show once, can be skipped, and come back from the menu', async ({ page }) => {
    await openNew(page);
    await expect(card(page)).toContainText('1 of 4');
    await press(page, 'Skip').click();
    await expect(card(page)).toHaveCount(0);
    await page.reload();
    await openNew(page);
    await expect(card(page)).toHaveCount(0);
    await page.getByRole('button', { name: 'Hide panels', exact: true }).click();
    await page.getByRole('button', { name: 'File', exact: true }).click();
    await page.getByRole('button', { name: 'Quick guide', exact: true }).click();
    await expect(card(page)).toContainText('1 of 4');
    await expect(page.getByRole('region', { name: 'Layers' })).toBeVisible();
  });

  test('AC-026-3 doing what a step says goes on to the next', async ({ page }) => {
    await openNew(page);
    await expect(card(page)).toContainText('1 of 4');
    await addLayers(page, ['Weathering']);
    await expect(card(page)).toContainText('2 of 4');
    /* Another layer is not a change of this one. */
    await addLayers(page, ['Numbers']);
    await expect(page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Numbers/ })).toBeVisible();
    await expect(card(page)).toContainText('2 of 4');
    await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Weathering/ }).click();
    await page.getByRole('slider', { name: 'Dirt' }).fill('60');
    await expect(card(page)).toContainText('3 of 4');
    const { x, y, width, height } = (await page.getByRole('application').boundingBox())!;
    await page.mouse.move(x + width / 2, y + height / 3);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + 160, y + height / 3, { steps: 6 });
    await page.mouse.up();
    await expect(card(page)).toContainText('4 of 4');
    await page.keyboard.press('Control+e');
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });

  test('AC-026-4 with the keyboard, and it is read aloud', async ({ page }) => {
    await openNew(page);
    await expect(card(page).getByRole('status')).toContainText('Add a layer');
    await press(page, 'Next').focus();
    for (const [step, text] of [[2, 'Here you change the layer'], [3, 'Drag to turn the aircraft'], [4, 'press Download']] as const) {
      await page.keyboard.press('Enter');
      await expect(card(page).getByRole('status')).toContainText(`${step} of 4`);
      await expect(card(page).getByRole('status')).toContainText(text);
      expect((await new AxeBuilder({ page }).include('wp-quick-guide').analyze()).violations).toEqual([]);
    }
    await expect(press(page, 'Got it')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(card(page)).toHaveCount(0);
    await expect(page.getByRole('application')).toBeFocused();
  });

  /** In sight, whole, and out of the way of the cube. What was already so without the guide is not of the guide. */
  const fits = async (page: Page, wrong: (page: Page) => Promise<string[]>) => {
    const found: string[][] = [];
    for (let step = 1; step <= 4; step++) {
      await expect(card(page)).toContainText(`${step} de 4`);
      found.push(await wrong(page));
      const [box, stage, cube] = await Promise.all([page.locator('.card').boundingBox(), page.locator('.stage').boundingBox(), page.locator('wp-side-cube').boundingBox()]);
      const inside = box!.x >= stage!.x && box!.y >= stage!.y && box!.x + box!.width <= stage!.x + stage!.width && box!.y + box!.height <= stage!.y + stage!.height;
      expect.soft(inside, `step ${step} is inside`).toBe(true);
      const apart = box!.x + box!.width <= cube!.x || box!.y >= cube!.y + cube!.height;
      expect.soft(apart, `step ${step} leaves the cube free`).toBe(true);
      await page.locator('.card .button').click();
    }
    const without = await wrong(page);
    for (const [i, list] of found.entries()) expect.soft(list.filter((one) => !without.includes(one)), `step ${i + 1}`).toEqual([]);
  };
  const spanish = async (page: Page) => {
    await page.goto('#/editor/toy');
    await expect(page.locator('.card')).toBeVisible();
  };

  test.describe('in Spanish', () => {
    test.use({ locale: 'es-CO' });
    for (const viewport of [{ width: 1440, height: 900 }, { width: 1180, height: 760 }, { width: 900, height: 640 }, { width: 640, height: 900 }])
      test(`AC-026-4 the four steps fit at ${viewport.width} × ${viewport.height}`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await spanish(page);
        await fits(page, wrongForMouse);
      });
    for (const viewport of TABLETS)
      test.describe(`a tablet of ${viewport.width} × ${viewport.height}`, () => {
        test.use({ viewport, hasTouch: true, isMobile: true });
        test('AC-026-4 the four steps fit, and fingers can hit everything', async ({ page }) => {
          await spanish(page);
          await expect(page.locator('.card')).toContainText('Añade una capa');
          await fits(page, wrongForFingers);
        });
      });
  });
});
