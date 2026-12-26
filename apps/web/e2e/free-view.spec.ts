import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import type { PaintLayer, Project } from '@wingpainter/engine';
import { strFromU8, unzipSync } from 'fflate';
import sharp from 'sharp';
import { enlarge, expect, openEditor, pixelsOf, PLAIN, test } from './site';

const MAGENTA = '#ff00ff';
const magenta = (r: number, g: number, b: number) => r > 90 && b > 90 && g < 70;
const bone = (r: number, g: number, b: number) => r > 195 && Math.abs(r - g - 9) < 6 && Math.abs(g - b - 22) < 9;
const settings = (page: Page) => page.getByRole('region', { name: 'Layer settings' });
const view3d = (page: Page) => page.getByRole('application', { name: /in 3D/ });
const cube = (page: Page) => page.getByRole('button', { name: 'Look from a side' });
const settle = (page: Page) => page.waitForTimeout(400);

const pointsOf = async (on: Locator) => {
  const box = (await on.boundingBox())!;
  return (x: number, y: number) => [box.x + box.width * x, box.y + box.height * y] as const;
};
const paintLayer = async (page: Page) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  await settings(page).getByRole('button', { name: 'Hide camouflage', exact: true }).click();
  await settings(page).getByLabel('Color', { exact: true }).fill(MAGENTA);
};
const drag = async (page: Page, from: readonly [number, number], to: readonly [number, number], button: 'left' | 'right' | 'middle' = 'left') => {
  await page.mouse.move(...from);
  await page.mouse.down({ button });
  await page.mouse.move(...to, { steps: 10 });
  await page.mouse.up({ button });
};
/** The aircraft, without the cube and the name of the view. */
const shot = async (page: Page) => {
  await settle(page);
  const box = (await view3d(page).boundingBox())!;
  return page.screenshot({ ...PLAIN, clip: { ...box, y: box.y + 90, height: box.height - 90 } });
};
/** How much two pictures differ, from 0 to 255. */
const differ = async (a: Buffer, b: Buffer) => {
  const [x, y] = await Promise.all([a, b].map((png) => sharp(png).removeAlpha().raw().toBuffer()));
  return x.reduce((sum, value, i) => sum + Math.abs(value - y[i]), 0) / x.length;
};
const strokes = async (page: Page) => {
  const file = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const project = JSON.parse(strFromU8(unzipSync(await readFile(await (await file).path()))['project.json'])) as Project;
  return project.layers.find((l): l is PaintLayer => l.kind === 'paint')!.strokes;
};

test('AC-018-1 dragging down goes all the way around and comes back', async ({ page }) => {
  await openEditor(page);
  const { height } = (await view3d(page).boundingBox())!;
  const at = await pointsOf(view3d(page));
  const [x] = at(0.05, 0);
  const [, top] = at(0, 0.2);
  const first = await shot(page);
  const seen = [first];
  for (let i = 0; i < 4; i++) {
    await drag(page, [x, top], [x, top + height / 4]);
    const now = await shot(page);
    expect(await differ(now, seen.at(-1)!)).toBeGreaterThan(3);
    seen.push(now);
  }
  expect(await differ(seen.at(-1)!, first)).toBeLessThan(1);
});

test('AC-018-2 with a brush, the mouse and the keyboard turn, move, zoom and roll', async ({ page }) => {
  await openEditor(page);
  await paintLayer(page);
  const at = await pointsOf(view3d(page));
  const [from, to] = [at(0.45, 0.5), at(0.55, 0.45)];
  let last = await shot(page);
  const changes = async (what: string, act: () => Promise<void>) => {
    await act();
    const now = await shot(page);
    expect(await differ(now, last), what).toBeGreaterThan(1);
    last = now;
  };
  const holding = async (key: string, act: () => Promise<void>) => {
    await page.keyboard.down(key);
    await act();
    await page.keyboard.up(key);
  };
  await changes('turn', () => drag(page, from, to, 'right'));
  await changes('roll', () => holding('Alt', () => drag(page, at(0.7, 0.4), at(0.7, 0.6), 'right')));
  await changes('move, middle button', () => drag(page, from, to, 'middle'));
  /* The focus is on the button of the tool, and the space bar does not press it. */
  await settings(page).getByRole('button', { name: 'Brush', exact: true }).click();
  await page.mouse.move(...from);
  await changes('move, space bar', () => holding('Space', () => drag(page, to, from)));
  await changes('zoom', () => page.mouse.wheel(0, -600));
  await view3d(page).focus();
  for (const key of ['ArrowRight', 'ArrowUp', 'Shift+ArrowLeft', 'Shift+ArrowDown', ',', '+']) await changes(key, async () => {
    for (let i = 0; i < 3; i++) await page.keyboard.press(key);
  });
  await expect(settings(page).getByRole('button', { name: 'Brush', exact: true })).toHaveAttribute('aria-pressed', 'true');
  expect(await strokes(page)).toHaveLength(0);
  /* And the brush is still there. */
  await page.getByRole('button', { name: 'Reset view' }).click();
  await drag(page, at(0.45, 0.5), at(0.55, 0.5));
  expect(await strokes(page)).toHaveLength(1);
});

test('the space bar moves the flat views too, and with the keyboard it presses buttons', async ({ page }) => {
  await openEditor(page);
  await paintLayer(page);
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await enlarge(page, 'top');
  const top = page.getByRole('application', { name: /top view/ });
  await settle(page);
  const before = await top.screenshot(PLAIN);
  const at = await pointsOf(top);
  await page.mouse.move(...at(0.5, 0.4));
  await page.keyboard.down('Space');
  await drag(page, at(0.5, 0.4), at(0.6, 0.5));
  await page.keyboard.up('Space');
  await settle(page);
  expect(await differ(await top.screenshot(PLAIN), before)).toBeGreaterThan(1);
  await expect(page.getByRole('button', { name: 'Show the four views' })).toBeVisible();
  expect(await strokes(page)).toHaveLength(0);
  /* The pointer is still over the aircraft, but the hand is on the keyboard. */
  await settings(page).getByRole('button', { name: 'Brush', exact: true }).focus();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await expect(settings(page).getByRole('button', { name: 'Airbrush', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('AC-018-3 AC-018-5 what is held stays under the pointer, and upside down it paints there', async ({ page }) => {
  await openEditor(page);
  await paintLayer(page);
  /* Enough pixels to find its middle, and small enough to look the same from another side. */
  await settings(page).getByLabel('Size', { exact: true }).fill('50');
  await settings(page).getByLabel('Paint both sides at once').uncheck();
  const at = await pointsOf(view3d(page));
  const { width, height } = (await view3d(page).boundingBox())!;
  const dot = async () => (await pixelsOf(view3d(page))).where(magenta);
  await page.mouse.click(...at(0.4, 0.5));
  await expect.poll(async () => (await dot()).count).toBeGreaterThan(8);
  const before = await dot();
  const held = at(before.x, before.y);
  for (const [dx, dy] of [[40, 10], [-60, 30], [10, -50]]) {
    await drag(page, held, [held[0] + dx, held[1] + dy], 'right');
    await settle(page);
    const now = await dot();
    expect(Math.hypot((now.x - before.x) * width, (now.y - before.y) * height)).toBeLessThan(2);
  }
  await page.keyboard.press('Control+z');
  await expect.poll(async () => (await dot()).count).toBe(0);

  /* Half way around, over the top. */
  await page.getByRole('button', { name: 'Reset view' }).click();
  await drag(page, at(0.05, 0.2), [at(0.05, 0)[0], at(0, 0.2)[1] + height / 2], 'right');
  await settle(page);
  await page.mouse.click(...at(0.65, 0.48));
  await expect.poll(async () => (await dot()).count).toBeGreaterThan(8);
  const there = await dot();
  expect(Math.hypot((there.x - 0.65) * width, (there.y - 0.48) * height)).toBeLessThan(6);
  await page.keyboard.press('Control+z');

  await settings(page).getByRole('button', { name: 'Shapes', exact: true }).click();
  await settings(page).getByRole('button', { name: 'Signs', exact: true }).click();
  await settings(page).getByLabel('Paint both sides at once').uncheck();
  await settings(page).getByRole('button', { name: 'Arrow', exact: true }).click();
  await page.mouse.click(...at(0.65, 0.48));
  await expect(settings(page).getByRole('group', { name: 'Selected shape' })).toBeVisible();
  await settle(page);
  const frame = (await pixelsOf(view3d(page))).where(bone);
  expect(frame.count).toBeGreaterThan(10);
  expect(Math.hypot((frame.x - 0.65) * width, (frame.y - 0.48) * height)).toBeLessThan(12);
});

test('AC-018-4 AC-018-6 the cube goes to each side, with the mouse and with the keyboard, and then nothing is drawn', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.addInitScript(() => {
    const draw = WebGL2RenderingContext.prototype.drawElements;
    Object.assign(window, { draws: 0 });
    WebGL2RenderingContext.prototype.drawElements = function (...args) {
      (window as unknown as { draws: number }).draws++;
      return draw.apply(this, args);
    };
  });
  const draws = () => page.evaluate(() => (window as unknown as { draws: number }).draws);
  await openEditor(page);
  await page.waitForTimeout(3000);
  const face = (name: string) => cube(page).locator(`span[data-name=${name}]`);
  /* It begins at the front right. */
  await expect(face('Nose')).toBeVisible();
  await expect(face('Right')).toBeVisible();
  await expect(face('Left')).toBeHidden();
  await face('Right').click();
  await page.waitForTimeout(700);
  const still = await draws();
  const right = await shot(page);
  expect(await draws()).toBe(still);
  await expect(face('Nose')).toBeHidden();
  const { width, height } = (await face('Right').boundingBox())!;
  expect([Math.round(width), Math.round(height)]).toEqual([44, 44]);

  await cube(page).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('group', { name: 'Look from' }).getByRole('button', { name: 'Belly' }).press('Enter');
  await expect(face('Belly')).toBeVisible();
  await expect(face('Right')).toBeHidden();
  expect(await differ(await shot(page), right)).toBeGreaterThan(3);

  /* Rolled, and level again. */
  await face('Belly').click();
  await cube(page).focus();
  await page.keyboard.press('Enter');
  await page.getByRole('group', { name: 'Look from' }).getByRole('button', { name: 'Right' }).press('Enter');
  await page.waitForTimeout(400);
  await view3d(page).focus();
  for (let i = 0; i < 4; i++) await page.keyboard.press(',');
  expect(await differ(await shot(page), right)).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Level', exact: true }).click();
  expect(await differ(await shot(page), right)).toBeLessThan(0.5);
});

test('AC-018-7 the aircraft does not leave the screen, and Reset view brings it back', async ({ page }) => {
  await openEditor(page);
  const at = await pointsOf(view3d(page));
  const first = await shot(page);
  const background = (await pixelsOf(view3d(page))).at(0.02, 0.95);
  const cubeShows = (visibility: string) => page.locator('.cube').evaluate((element, value) => (element.style.visibility = value), visibility);
  const seen = async () => {
    await settle(page);
    return (await pixelsOf(view3d(page))).where((r, g, b) => Math.abs(r - background[0]) + Math.abs(g - background[1]) + Math.abs(b - background[2]) > 60).count;
  };
  await cubeShows('hidden');
  for (const [x, y] of [[0.95, 0.5], [0.05, 0.5], [0.5, 0.05], [0.5, 0.95]] as const) {
    for (let i = 0; i < 4; i++) await drag(page, at(1 - x, 1 - y), at(x, y), 'right');
    expect(await seen(), `towards ${x}, ${y}`).toBeGreaterThan(300);
  }
  await page.mouse.move(...at(0.9, 0.9));
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 2000);
  expect(await seen()).toBeGreaterThan(100);
  await cubeShows('visible');
  await page.getByRole('button', { name: 'Reset view' }).click();
  expect(await differ(await shot(page), first)).toBe(0);
});

test.describe('with fingers', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });
  test('AC-018-2 two move, zoom and roll, three turn, and none of them paints', async ({ page }) => {
    await openEditor(page);
    await paintLayer(page);
    const at = await pointsOf(view3d(page));
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', ...points: (readonly [number, number])[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const gesture = async (points: (part: number) => (readonly [number, number])[]) => {
      const all = points(0);
      for (let n = 1; n <= all.length; n++) await touch('touchStart', ...all.slice(0, n));
      for (let i = 1; i <= 8; i++) await touch('touchMove', ...points(i / 8));
      await touch('touchEnd');
    };
    let last = await shot(page);
    const face = async () => (await cube(page).locator('span[data-name=Nose]').getAttribute('style'))!;
    const held = await face();
    const changes = async (what: string, points: (part: number) => (readonly [number, number])[]) => {
      await gesture(points);
      const now = await shot(page);
      expect(await differ(now, last), what).toBeGreaterThan(1);
      last = now;
    };
    await changes('move', (t) => [at(0.4 + t * 0.1, 0.5), at(0.6 + t * 0.1, 0.5)]);
    await changes('zoom', (t) => [at(0.4 - t * 0.1, 0.5), at(0.6 + t * 0.1, 0.5)]);
    /* Neither of them turned it. */
    expect(await face()).toBe(held);
    await changes('roll', (t) => [at(0.5 - 0.1 * Math.cos(t), 0.5 - 0.1 * Math.sin(t)), at(0.5 + 0.1 * Math.cos(t), 0.5 + 0.1 * Math.sin(t))]);
    const rolled = await face();
    expect(rolled).not.toBe(held);
    await changes('turn', (t) => [at(0.4 + t * 0.1, 0.5), at(0.6 + t * 0.1, 0.5), at(0.5 + t * 0.1, 0.4)]);
    expect(await face()).not.toBe(rolled);
    expect(await strokes(page)).toHaveLength(0);
  });
});
