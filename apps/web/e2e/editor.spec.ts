import { existsSync } from 'node:fs';
import type { Layer } from '@wingpainter/engine';
import { expect, keep, openEditor, painted, pixelsOf, projectOf, test } from './site';

const isRed = (r: number, g: number, b: number) => r > 120 && r > g * 2 && r > b * 2;
const isBlue = (r: number, _: number, b: number) => b > 120 && b > r * 2;
const marker = (x: number, y: number, z: number): Layer => ({
  kind: 'paint',
  id: 'paint',
  name: 'Paint 1',
  strokes: [{ tool: 'brush', color: '#ff0000', radius: 0.25, softness: 0, strength: 1, bothSides: false, path: [x, y, z, 0, Math.sign(z), 1] }],
});

test('AC-002-2 a marker on the right side of the nose shows there, and only there', async ({ page }) => {
  await keep(page, [projectOf('one', 'toy', 'Marker', [marker(4, 0, 0.6)])]);
  await openEditor(page);
  await page.getByRole('button', { name: 'Views' }).click();
  await page.waitForTimeout(300);
  const right = (await pixelsOf(page.getByRole('application', { name: /right view/ }))).where(isRed);
  const left = (await pixelsOf(page.getByRole('application', { name: /left view/ }))).where(isRed);
  /* From the right, the nose points right. */
  expect(right.count).toBeGreaterThan(20);
  expect(right.x).toBeGreaterThan(0.7);
  expect(left.count).toBe(0);
});

test('AC-002-2 the same on the real Su-25', async ({ page, context }) => {
  test.skip(!existsSync('public/platforms/su-25'), 'public/platforms is not in the public repository. See docs/legal.md.');
  await context.unrouteAll();
  await keep(page, [projectOf('one', 'su-25', 'Marker', [marker(5, -0.3, 0.45)])]);
  await openEditor(page, 'su-25');
  await page.getByRole('button', { name: 'Views' }).click();
  await page.waitForTimeout(500);
  expect((await pixelsOf(page.getByRole('application', { name: /right view/ }))).where(isRed).x).toBeGreaterThan(0.7);
  expect((await pixelsOf(page.getByRole('application', { name: /left view/ }))).where(isRed).count).toBe(0);
});

test('AC-002-3 nothing is drawn while nothing changes', async ({ page }) => {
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
  /* The full sheet arrives half a second after the preview. */
  await page.waitForTimeout(3000);
  const still = await draws();
  expect(still).toBeGreaterThan(0);
  await page.waitForTimeout(1500);
  expect(await draws()).toBe(still);
  await page.getByRole('application').press('ArrowLeft');
  await expect.poll(draws).toBeGreaterThan(still);
});

test('AC-002-4 leaving the editor frees the worker, the graphics and the memory', async ({ page }) => {
  test.setTimeout(180_000);
  await page.addInitScript(() => {
    const contexts: WeakRef<WebGL2RenderingContext>[] = [];
    const get = HTMLCanvasElement.prototype.getContext;
    Object.assign(window, { alive: () => contexts.filter((c) => c.deref()?.isContextLost() === false).length });
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof get>) {
      const context = get.apply(this, args);
      if (context instanceof WebGL2RenderingContext) contexts.push(new WeakRef(context));
      return context;
    } as typeof get;
  });
  const devtools = await page.context().newCDPSession(page);
  /* The one of the first screen. The others go a moment after the page has changed. */
  const settled = () => expect.poll(() => page.evaluate(() => (window as unknown as { alive: () => number }).alive()), { timeout: 10_000 }).toBe(1);
  const memory = async () => {
    await settled();
    await devtools.send('HeapProfiler.collectGarbage');
    const { usedSize, backingStorageSize } = (await devtools.send('Runtime.getHeapUsage')) as { usedSize: number; backingStorageSize: number };
    return usedSize + backingStorageSize;
  };
  const trip = async () => {
    await page.getByRole('link', { name: 'Start painting' }).click();
    await painted(page);
    await page.waitForTimeout(1200);
    await page.getByRole('link', { name: 'WingPainter' }).click();
    await page.getByRole('button', { name: /^B-52/ }).click();
    await page.waitForTimeout(500);
  };
  await page.goto('');
  await page.getByRole('button', { name: /^B-52/ }).click();
  /* The browser compiles the page's code during the first trips, and that also counts as memory. */
  for (let i = 0; i < 6; i++) await trip();
  const before = await memory();
  for (let i = 0; i < 10; i++) await trip();
  const after = await memory();
  console.log(`Memory: ${(before / 1e6).toFixed(1)} MB, after ten trips ${(after / 1e6).toFixed(1)} MB`);
  expect(after).toBeLessThan(before * 1.1);
  expect(page.workers()).toHaveLength(0);
});

test('AC-002-5 without WebGL 2, the page says so and names a browser', async ({ page, errors }) => {
  await page.addInitScript(() => {
    const get = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, ...args: Parameters<typeof get>) {
      return args[0].startsWith('webgl') ? null : get.apply(this, args);
    } as typeof get;
  });
  await page.goto('#/editor/toy');
  await expect(page.getByRole('alert')).toContainText('WebGL 2');
  await expect(page.getByRole('alert')).toContainText('Chrome');
  await expect(page.getByText(/^(Opening the aircraft|Painting)$/)).toHaveCount(0);
  /* Three.js reports it too. */
  expect(errors.splice(0).every((error) => error.includes('WebGL context'))).toBe(true);
});

test('AC-002-9 an aircraft with two textures shows both, and the flat sheet switches', async ({ page }) => {
  await keep(page, [projectOf('one', 'toy', 'Blue')]);
  await openEditor(page);
  await page.getByRole('button', { name: 'Views' }).click();
  await page.waitForTimeout(300);
  const top = await pixelsOf(page.getByRole('application', { name: /top view/ }));
  /* The tube runs along the middle; the wing sticks out of it. */
  expect(isBlue(...top.at(0.72, 0.48))).toBe(true);
  expect(isBlue(...top.at(0.5, 0.25))).toBe(true);

  await page.getByRole('button', { name: 'Texture', exact: true }).click();
  await page.waitForTimeout(300);
  const flat = page.getByLabel(/^Flat texture/);
  const first = (await pixelsOf(flat)).where(isBlue);
  await page.getByRole('button', { name: 'Texture 2' }).click();
  await page.waitForTimeout(300);
  const second = (await pixelsOf(flat)).where(isBlue);
  /* The first texture is the top of the sheet; the second, the rest. */
  expect(first.y).toBeLessThan(0.35);
  expect(second.y).toBeGreaterThan(0.5);
});

test('one view can be enlarged, and the view is reset', async ({ page }) => {
  await openEditor(page);
  await page.getByRole('button', { name: 'Views' }).click();
  await expect(page.getByRole('application')).toHaveCount(4);
  await page.getByRole('button', { name: 'Enlarge the top view' }).click();
  await expect(page.getByRole('application')).toHaveCount(1);
  await page.getByRole('button', { name: 'Show the four views' }).click();
  await expect(page.getByRole('application')).toHaveCount(4);
  await page.getByRole('button', { name: '3D' }).click();
  const view = page.getByRole('application');
  await page.waitForTimeout(3000);
  const start = await view.screenshot();
  await view.press('ArrowUp');
  await view.press('+');
  await page.waitForTimeout(200);
  expect(Buffer.compare(start, await view.screenshot())).not.toBe(0);
  await page.getByRole('button', { name: 'Reset view' }).click();
  await view.focus();
  await page.waitForTimeout(200);
  expect(Buffer.compare(start, await view.screenshot())).toBe(0);
});

test('an aircraft that does not exist says so', async ({ page }) => {
  await page.goto('#/editor/zeppelin');
  await expect(page.getByRole('alert')).toContainText('not in the list');
});

