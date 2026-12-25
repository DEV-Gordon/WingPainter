import { readFile } from 'node:fs/promises';
import { AxeBuilder } from '@axe-core/playwright';
import type { Locator, Page } from '@playwright/test';
import type { PaintLayer, PathStroke, Project } from '@wingpainter/engine';
import { strFromU8, unzipSync } from 'fflate';
import sharp from 'sharp';
import { expect, openEditor, painted, pixelsOf, showAircraft, skinMenu, test } from './site';

const MAGENTA = '#ff00ff';
const magenta = (r: number, g: number, b: number) => r > 110 && b > 110 && g < 90;
const ink = async (on: Locator) => (await pixelsOf(on)).where(magenta).count;
const inked = (on: Locator) => expect.poll(() => ink(on));
const row = (page: Page, name: string) => page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: new RegExp(`^${name}`) }).first();
const settings = (page: Page) => page.getByRole('region', { name: 'Layer settings' });
const addPaint = async (page: Page) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
};
const saved = async (page: Page): Promise<Project> => {
  const file = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  return JSON.parse(strFromU8(unzipSync(await readFile(await (await file).path()))['project.json'])) as Project;
};
const strokes = async (page: Page) => (await saved(page)).layers.find((l): l is PaintLayer => l.kind === 'paint')!.strokes as readonly PathStroke[];

/** A paint layer over a plain aircraft, seen from above. Gives the view, and a point of the page by fractions of it. */
const startPainting = async (page: Page) => {
  await openEditor(page);
  await addPaint(page);
  await page.getByRole('button', { name: 'Hide camouflage', exact: true }).click();
  await settings(page).getByLabel('Color', { exact: true }).fill(MAGENTA);
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await page.getByRole('button', { name: 'Enlarge the top view' }).click();
  const top = page.getByRole('application', { name: /top view/ });
  return { top, at: await pointsOf(top) };
};
const pointsOf = async (on: Locator) => {
  const box = (await on.boundingBox())!;
  return (x: number, y: number) => ({ x: box.x + box.width * x, y: box.y + box.height * y });
};
type Point = { readonly x: number; readonly y: number };

/** Fingers and pens, as the browser hears them. */
const handsOf = async (page: Page) => {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: Point[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((point, id) => ({ ...point, id })) });
  const pen = (type: 'mousePressed' | 'mouseMoved' | 'mouseReleased', point: Point, force = 0) =>
    cdp.send('Input.dispatchMouseEvent', { type, ...point, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'pen', force });
  return { touch, pen };
};

const TABLETS = [
  { width: 1024, height: 768 },
  { width: 820, height: 1180 },
];

/** Every screen that has something of its own, one after another. */
const walk = async (page: Page, see: (name: string) => Promise<void>) => {
  await page.goto('');
  await expect(page.getByRole('status')).toContainText(/aircraft|skin/);
  await see('choosing an aircraft');
  await openEditor(page);
  await see('camouflage');
  for (const name of ['Base', 'Numbers', 'Weathering', 'Images']) {
    await row(page, name).click();
    if (name === 'Images') {
      await see('no images');
      await page.getByRole('button', { name: 'Add Star' }).click();
      await see('an image');
      await page.getByRole('button', { name: 'Add text' }).click();
    }
    await see(name.toLowerCase());
  }
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await see('the menu to add');
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  await see('painting');
  const drawing = await sharp({ create: { width: 40, height: 40, channels: 3, background: '#ffffff' } }).composite([{ input: { create: { width: 9, height: 30, channels: 3, background: '#000000' } } }]).png().toBuffer();
  await settings(page).getByLabel('Add tip').setInputFiles({ name: 'A tip with a very long name.png', mimeType: 'image/png', buffer: drawing });
  await expect(settings(page).getByLabel('Turn')).toBeVisible();
  await see('an own tip');
  await page.getByRole('button', { name: 'Take a picture' }).click();
  await expect(page.getByRole('dialog').getByRole('status')).toHaveText('');
  await page.getByRole('dialog').getByRole('button', { name: 'Color', exact: true }).click();
  await see('taking a picture');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await settings(page).getByRole('button', { name: 'Fill', exact: true }).click();
  await see('filling');
  await settings(page).getByRole('button', { name: 'Shapes', exact: true }).click();
  await settings(page).getByRole('button', { name: 'Stripes', exact: true }).click();
  await see('shapes on the aircraft');
  await settings(page).getByRole('button', { name: 'Signs', exact: true }).click();
  await settings(page).getByRole('button', { name: 'Own text', exact: true }).press('Enter');
  await see('signs');
  await settings(page).getByRole('button', { name: 'Draw', exact: true }).click();
  await settings(page).getByRole('button', { name: 'Ring', exact: true }).press('Enter');
  await see('drawn shapes');
  await page.getByRole('button', { name: 'Texture', exact: true }).click();
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await see('the file menu');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'How to install' }).click();
  await see('how to install');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Control+e');
  await expect(page.getByRole('button', { name: 'Download again' })).toBeVisible();
  await see('downloaded');
  await page.keyboard.press('Escape');
  await page.getByRole('banner').getByLabel('Skin name').fill('A name as long as they can be, of 40 ones');
  await page.getByRole('link', { name: 'WingPainter' }).click();
  await expect(page.getByRole('heading', { name: 'My skins' })).toBeVisible();
  await see('my skins');
  const name = 'A name as long as they can be, of 40 one';
  await page.getByRole('button', { name: `More for ${name}` }).click();
  await see('what a skin can do');
  await page.keyboard.press('Escape');
  await skinMenu(page, name, 'Delete');
  await see('deleting a skin');
  await skinMenu(page, name, 'Rename');
  await see('renaming a skin');
  await showAircraft(page);
  await see('aircraft with skins');
};

for (const viewport of TABLETS) {
  const size = `${viewport.width} × ${viewport.height}`;

  test.describe(`a tablet of ${size}`, () => {
    test.use({ viewport, hasTouch: true, isMobile: true });

    test('AC-009-1 AC-009-3 nothing is cut, the page does not scroll and fingers can hit everything', async ({ page }) => {
      await walk(page, async (name) => {
        const wrong = await page.evaluate(() => {
          const nameOf = (e: Element) => `${e.tagName.toLowerCase()} "${(e.getAttribute('aria-label') ?? e.textContent ?? '').trim().slice(0, 30)}"`;
          const found: string[] = [];
          const top = document.querySelector('dialog[open]') ?? document.body;
          for (const e of top.querySelectorAll<HTMLElement>('*')) {
            if (!e.checkVisibility({ visibilityProperty: true }) || getComputedStyle(e).clipPath !== 'none') continue;
            const { left, right } = e.getBoundingClientRect();
            if (right > innerWidth + 1 || left < -1) found.push(`${nameOf(e)} is outside`);
            const { display } = getComputedStyle(e);
            /* The name of a file of the user ends in dots, and is whole in its title. */
            const shortened = getComputedStyle(e).textOverflow === 'ellipsis' && !!e.closest('[title]');
            if (e.clientWidth && display !== 'inline' && !shortened && !e.matches('input, select') && e.scrollWidth > e.clientWidth + 1) found.push(`${nameOf(e)} is cut: ${e.scrollWidth} in ${e.clientWidth} px`);
            if (!e.matches('a, button, input, select, textarea')) continue;
            /* An input is hit anywhere on its label. */
            const target = (e.closest('label') ?? e).getBoundingClientRect();
            if (target.width < 36 || target.height < 36) found.push(`${nameOf(e)} is small: ${target.width.toFixed()} × ${target.height.toFixed()}`);
          }
          const { scrollHeight, scrollWidth } = document.documentElement;
          if (scrollHeight > innerHeight || scrollWidth > innerWidth) found.push('the page scrolls');
          return [...new Set(found)];
        });
        expect.soft(wrong, name).toEqual([]);
      });
    });
  });

  test(`AC-009-1 with a mouse nothing is cut at ${size} either`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await walk(page, async (name) => {
      const wrong = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('body *')]
          .filter((e) => e.checkVisibility({ visibilityProperty: true }) && getComputedStyle(e).clipPath === 'none' && getComputedStyle(e).display !== 'inline' && !e.matches('input, select'))
          .filter((e) => getComputedStyle(e).textOverflow !== 'ellipsis' || !e.closest('[title]'))
          .filter((e) => (e.clientWidth && e.scrollWidth > e.clientWidth + 1) || e.getBoundingClientRect().right > innerWidth + 1)
          .map((e) => `${e.tagName} ${e.className} ${e.textContent.trim().slice(0, 30)}`),
      );
      expect.soft(wrong, name).toEqual([]);
      expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight && document.documentElement.scrollWidth <= innerWidth), name).toBe(true);
    });
  });
}

for (const look of ['dark', 'light'])
  test(`AC-009-4 axe finds nothing serious, in ${look}`, async ({ page }) => {
    test.setTimeout(180_000);
    await page.addInitScript((value) => localStorage.setItem('wingpainter-look', value), look);
    await walk(page, async (name) => {
      /* The letters of the fonts are a picture of what the user is painting, in the colours they chose. */
      const { violations } = await new AxeBuilder({ page }).exclude('.letters').analyze();
      const serious = violations.filter(({ impact }) => impact === 'serious' || impact === 'critical');
      expect.soft(serious.map(({ id, nodes }) => `${id}: ${nodes.map(({ target }) => target.join(' ')).join(', ')}`), name).toEqual([]);
    });
  });

test('AC-009-5 with only the keyboard: an aircraft, a scheme, a name and the download', async ({ page }) => {
  await page.goto('');
  await expect(page.getByRole('status')).toContainText(/aircraft|skin/);
  /** Goes forward until what has the focus is what we look for, as anyone would. */
  const tabTo = async (target: Locator) => {
    for (let i = 0; i < 80; i++) {
      await page.keyboard.press('Tab');
      if (!(await target.count()) || !(await target.evaluate((e) => e === document.activeElement))) continue;
      const ring = await target.evaluate((e) => getComputedStyle(e).outlineStyle);
      expect(ring).toBe('solid');
      return;
    }
    throw new Error(`The keyboard does not get to ${target}.`);
  };
  await tabTo(page.getByLabel('Search aircraft'));
  await page.keyboard.type('B-52');
  await tabTo(page.getByRole('button', { name: /^B-52/ }));
  await page.keyboard.press('Enter');
  await tabTo(page.getByRole('link', { name: 'Start painting' }));
  await page.keyboard.press('Enter');
  await painted(page);
  const scheme = settings(page).getByRole('group', { name: 'Schemes', exact: true }).getByRole('button').nth(1);
  await tabTo(scheme);
  await page.keyboard.press('Space');
  await expect(scheme).toHaveAttribute('aria-pressed', 'true');
  await tabTo(page.getByRole('button', { name: 'Download' }));
  const file = page.waitForEvent('download');
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog');
  expect((await file).suggestedFilename()).toMatch(/^Toy_[A-Z].+\.zip$/);
  await expect(dialog.getByRole('status')).toContainText('Your skin is ready');
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Download' })).toBeFocused();
});

test('the keyboard keeps its place when a button goes away, and letters do nothing while writing', async ({ page }) => {
  await openEditor(page);
  await addPaint(page);
  await settings(page).getByRole('button', { name: 'Delete layer' }).focus();
  await page.keyboard.press('Enter');
  await expect(row(page, 'Paint 1')).toHaveCount(0);
  await expect(settings(page)).toBeFocused();

  await addPaint(page);
  await settings(page).getByLabel('Layer name').fill('');
  await page.keyboard.type('Bale f[]');
  await expect(settings(page).getByRole('button', { name: 'Brush', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('slider', { name: 'Size' })).toHaveValue('34');
  await expect(settings(page).getByLabel('Layer name')).toHaveValue('Bale f[]');
});

test('the viewer says what it shows', async ({ page }) => {
  await openEditor(page);
  const view = page.getByRole('application', { name: /Toy in 3D/ });
  await expect(view).toHaveAttribute('aria-description', /^Painted, from top to bottom: .*Camouflage, .*Base, /);
  await page.getByRole('button', { name: 'Hide Camouflage' }).click();
  await expect(view).not.toHaveAttribute('aria-description', /Camouflage/);
});

test('the view stops with the hand that moves it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await openEditor(page);
  await page.waitForTimeout(1500);
  const view = page.getByRole('application');
  const at = await pointsOf(view);
  const first = await view.screenshot();
  await page.mouse.move(at(0.5, 0.5).x, at(0.5, 0.5).y);
  await page.mouse.down();
  await page.mouse.move(at(0.7, 0.5).x, at(0.7, 0.5).y, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(150);
  const after = await view.screenshot();
  expect(after.equals(first)).toBe(false);
  await page.waitForTimeout(500);
  expect((await view.screenshot()).equals(after)).toBe(true);
});

test.describe('fingers and pens', () => {
  test.use({ viewport: TABLETS[0], hasTouch: true, isMobile: true });

  test('AC-009-2 one finger paints; a second one takes the stroke back and zooms', async ({ page }) => {
    const { top, at } = await startPainting(page);
    const { touch } = await handsOf(page);
    await expect(page.getByRole('main')).toContainText('One finger paints');
    await touch('touchStart', at(0.45, 0.75));
    for (let i = 1; i <= 8; i++) await touch('touchMove', at(0.45 + i * 0.01, 0.75));
    await inked(top).toBeGreaterThan(50);
    const plain = await pixelsOf(top);
    const wide = plain.where((r, g, b) => r > b + 20 && g > b).count;
    await touch('touchStart', at(0.53, 0.75), at(0.6, 0.6));
    for (let i = 1; i <= 8; i++) await touch('touchMove', at(0.53 - i * 0.01, 0.75 + i * 0.01), at(0.6 + i * 0.01, 0.6 - i * 0.01));
    await touch('touchEnd', at(0.45, 0.83));
    for (let i = 1; i <= 4; i++) await touch('touchMove', at(0.45 + i * 0.02, 0.8));
    await touch('touchEnd');
    await inked(top).toBe(0);
    expect((await pixelsOf(top)).where((r, g, b) => r > b + 20 && g > b).count).not.toBe(wide);
    expect(await strokes(page)).toHaveLength(0);
    await expect(page.getByRole('button', { name: 'Redo' })).toBeDisabled();

    await touch('touchStart', at(0.45, 0.75));
    await touch('touchMove', at(0.5, 0.75));
    await touch('touchEnd');
    expect(await strokes(page)).toHaveLength(1);
  });

  test('AC-009-2 a pinch with the fill tool fills nothing, and a tap does', async ({ page }) => {
    const { at } = await startPainting(page);
    const { touch } = await handsOf(page);
    await settings(page).getByRole('button', { name: 'Fill', exact: true }).click();
    await touch('touchStart', at(0.5, 0.75));
    await touch('touchStart', at(0.5, 0.75), at(0.6, 0.6));
    await touch('touchMove', at(0.45, 0.75), at(0.7, 0.6));
    await touch('touchEnd');
    expect(await strokes(page)).toHaveLength(0);
    await touch('touchStart', at(0.5, 0.75));
    await touch('touchEnd');
    expect(await strokes(page)).toHaveLength(1);
  });

  test('a pinch that begins on a mark leaves it where it was, and one finger moves it', async ({ page }) => {
    await openEditor(page);
    await row(page, 'Numbers').click();
    await page.getByRole('button', { name: 'Views', exact: true }).click();
    await page.getByRole('button', { name: 'Enlarge the left view' }).click();
    const left = page.getByRole('application', { name: /left view/ });
    await page.waitForTimeout(500);
    const placesOf = async () => (await saved(page)).layers.find((l) => l.kind === 'numbers')!.places;
    const before = await placesOf();
    const { x, y } = (await pixelsOf(left)).where((r, g, b) => r > 235 && g > 235 && b > 232);
    const at = await pointsOf(left);
    const { touch } = await handsOf(page);
    await touch('touchStart', at(x, y));
    await touch('touchMove', at(x + 0.05, y));
    await touch('touchStart', at(x + 0.05, y), at(x + 0.05, y + 0.2));
    await touch('touchMove', at(x + 0.05, y), at(x + 0.05, y + 0.25));
    await touch('touchEnd');
    expect(await placesOf()).toEqual(before);
    await page.getByRole('button', { name: 'Reset view' }).click();
    await touch('touchStart', at(x, y));
    await touch('touchMove', at(x + 0.05, y));
    await touch('touchEnd');
    expect(await placesOf()).not.toEqual(before);
  });

  test('a pen paints as hard as it is pressed, and then fingers only move the view', async ({ page }) => {
    const { top, at } = await startPainting(page);
    const { touch, pen } = await handsOf(page);
    /* The palm lands first. */
    await touch('touchStart', at(0.7, 0.75));
    await pen('mousePressed', at(0.42, 0.75), 0.05);
    for (let i = 1; i <= 16; i++) await pen('mouseMoved', at(0.42 + i * 0.01, 0.75), 0.05 + i * 0.05);
    await touch('touchMove', at(0.72, 0.8));
    await pen('mouseReleased', at(0.58, 0.75));
    await touch('touchEnd');
    const [stroke, ...more] = await strokes(page);
    expect(more).toHaveLength(0);
    const { path, pressure = [] } = stroke;
    expect(pressure).toHaveLength(path.length / 6);
    expect(pressure[0]).toBeLessThan(0.2);
    expect(pressure.at(-1)).toBeGreaterThan(0.9);
    await inked(top).toBeGreaterThan(20);
    /* The view did not move with the palm, and the light end shows less. */
    const { at: colour } = await pixelsOf(top);
    const green = (x: number) => colour(x, 0.75)[1];
    expect(green(0.57)).toBeLessThan(green(0.44) - 40);

    const before = await top.screenshot();
    await touch('touchStart', at(0.5, 0.6));
    for (let i = 1; i <= 5; i++) await touch('touchMove', at(0.5 + i * 0.02, 0.6));
    await touch('touchEnd');
    await page.waitForTimeout(300);
    expect((await top.screenshot()).equals(before)).toBe(false);
    expect(await strokes(page)).toHaveLength(1);
  });

  test('three fingers turn the aircraft while there is a brush', async ({ page }) => {
    await openEditor(page);
    await addPaint(page);
    const view = page.getByRole('application', { name: /in 3D/ });
    await page.waitForTimeout(1500);
    const at = await pointsOf(view);
    const { touch } = await handsOf(page);
    const before = await view.screenshot();
    await touch('touchStart', at(0.4, 0.5));
    await touch('touchStart', at(0.4, 0.5), at(0.6, 0.5));
    await touch('touchStart', at(0.4, 0.5), at(0.6, 0.5), at(0.5, 0.4));
    for (let i = 1; i <= 6; i++) await touch('touchMove', at(0.4 + i * 0.03, 0.5), at(0.6 + i * 0.03, 0.5), at(0.5 + i * 0.03, 0.4));
    await touch('touchEnd');
    await page.waitForTimeout(300);
    expect((await view.screenshot()).equals(before)).toBe(false);
    expect(await strokes(page)).toHaveLength(0);
  });
});
