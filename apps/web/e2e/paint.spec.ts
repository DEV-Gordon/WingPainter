import { readFile } from 'node:fs/promises';
import type { Locator, Page } from '@playwright/test';
import type { PaintLayer, PathStroke, Project } from '@wingpainter/engine';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { SIDE, texelAt } from '../../../packages/engine/test/support/toy';
import { enlarge, expect, manyStrokes, openEditor, painted, pixelsOf, PLAIN, test } from './site';

const MAGENTA = '#ff00ff';
const magenta = (r: number, g: number, b: number) => r > 110 && b > 110 && g < 90;
const layers = (page: Page) => page.getByRole('region', { name: 'Layers' });
const row = (page: Page, name: string) => layers(page).getByRole('button', { name: new RegExp(`^${name}`) }).first();
const mode = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();
const top = (page: Page) => page.getByRole('application', { name: /top view/ });
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const tool = (page: Page, name: string) => page.getByRole('group', { name: 'Tool' }).getByRole('button', { name }).click();
const color = (page: Page, hex: string) => page.getByRole('region', { name: 'Layer settings' }).getByLabel('Color', { exact: true }).fill(hex);

const addLayer = async (page: Page) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
};
/** A paint layer over a plain aircraft, seen from above. */
const start = async (page: Page) => {
  await openEditor(page);
  await addLayer(page);
  await page.getByRole('button', { name: 'Hide camouflage', exact: true }).click();
  await color(page, MAGENTA);
  await mode(page, 'Views');
  await enlarge(page, 'top');
  await page.waitForTimeout(300);
};
/** Drags along points given by fractions of an element. */
const drag = async (on: Locator, points: readonly (readonly [number, number])[], button: 'left' | 'right' = 'left') => {
  const box = (await on.boundingBox())!;
  const at = ([x, y]: readonly [number, number]) => [box.x + box.width * x, box.y + box.height * y] as const;
  const { mouse } = on.page();
  await mouse.move(...at(points[0]));
  await mouse.down({ button });
  for (const point of points.slice(1)) await mouse.move(...at(point), { steps: 6 });
  await mouse.up({ button });
  /* The ring would hide some paint. */
  await mouse.move(5, 400);
};
const ink = async (on: Locator) => (await pixelsOf(on)).where(magenta).count;
/** Waits until the picture stops changing: slow computers take longer to sharpen it. */
const settled = async (on: Locator) => {
  let last = '';
  await expect
    .poll(async () => {
      const now = (await on.screenshot(PLAIN)).toString('base64');
      const same = now === last;
      last = now;
      return same;
    }, { intervals: [700] })
    .toBe(true);
};
const inked = (on: Locator) => expect.poll(() => ink(on));

const fileOf = async (page: Page, keys: string) => {
  const saved = page.waitForEvent('download');
  await page.keyboard.press(keys);
  return unzipSync(await readFile(await (await saved).path()));
};
const projectIn = (files: Record<string, Uint8Array>) => JSON.parse(strFromU8(files['project.json'])) as Project;
const paintsIn = (project: Project) => project.layers.filter((l): l is PaintLayer => l.kind === 'paint');
/** Whether a texel of a downloaded sheet is magenta, by column and row. */
const sheetsOf = (files: Record<string, Uint8Array>) =>
  Object.entries(files)
    .filter(([name]) => name.endsWith('.tga'))
    .sort(([a], [b]) => a.length - b.length)
    .map(([, tga]) => (u: number, v: number) => {
      const i = 18 + ((SIDE - 1 - v) * SIDE + u) * 4;
      return magenta(tga[i + 2], tga[i + 1], tga[i]);
    });

test('AC-008-1 a stroke from the fuselage to the wing has no cut, in the three modes and in the download', async ({ page }) => {
  await start(page);
  await drag(top(page), [[0.5, 0.52], [0.5, 0.75]]);
  await inked(top(page)).toBeGreaterThan(300);
  const { at, where } = await pixelsOf(top(page));
  const { x } = where(magenta);
  for (let y = 0.525; y < 0.745; y += 0.005) expect(magenta(...at(x, y)), `at ${y}`).toBe(true);

  await page.getByRole('banner').getByLabel('Skin name').fill('Stroke');
  const [tube, wing] = sheetsOf(await fileOf(page, 'Control+e'));
  await page.keyboard.press('Escape');
  const columns = Array.from({ length: SIDE }, (_, u) => u).filter((u) => tube(u, 25));
  const middle = texelAt(columns[Math.floor(columns.length / 2)], 25) as { p: number[] };
  let [onTube, onWing] = [0, 0];
  for (let v = 0; v < SIDE; v++)
    for (let u = 0; u < SIDE; u++) {
      const texel = texelAt(u, v);
      if (!texel || texel === 'fixed' || Math.abs(texel.p[0] - middle.p[0]) > 0.02 || texel.ny < 0.1 || texel.p[1] < 0.14 || texel.p[2] < 0.4 || texel.p[2] > 2) continue;
      if (texel.part === 0) {
        onTube++;
        expect(tube(u, v), `tube, ${texel.p}`).toBe(true);
      } else if (texel.part === 1) {
        onWing++;
        expect(wing(u, v), `wing, ${texel.p}`).toBe(true);
      }
    }
  expect(Math.min(onTube, onWing)).toBeGreaterThan(30);

  await mode(page, '3D');
  await inked(page.getByRole('application', { name: /in 3D/ })).toBeGreaterThan(100);
  await mode(page, 'Texture');
  const sheet = page.getByRole('application', { name: /Flat texture/ });
  await inked(sheet).toBeGreaterThan(100);
  await page.getByRole('button', { name: 'Texture 2' }).click();
  await inked(sheet).toBeGreaterThan(100);
});

test('it paints on the flat sheet and in 3D too', async ({ page }) => {
  await start(page);
  await mode(page, 'Texture');
  const sheet = page.getByRole('application', { name: /Flat texture/ });
  await drag(sheet, [[0.5, 0.2], [0.6, 0.2]]);
  await inked(sheet).toBeGreaterThan(200);
  await undo(page).click();
  await inked(sheet).toBe(0);
  await mode(page, '3D');
  await expect(page.getByRole('application', { name: /in 3D/ })).toBeVisible();
  await drag(page.getByRole('application'), [[0.3, 0.5], [0.7, 0.5]]);
  await inked(page.getByRole('application')).toBeGreaterThan(200);
});

test('AC-008-2 painting the top of a wing does not stain the underside', async ({ page }) => {
  await start(page);
  await page.getByRole('slider', { name: 'Size' }).fill('90');
  await drag(top(page), [[0.45, 0.75], [0.55, 0.75]]);
  await inked(top(page)).toBeGreaterThan(1000);
  await page.getByRole('button', { name: 'Show the four views' }).click();
  expect(await ink(page.getByRole('application', { name: /bottom view/ }))).toBe(0);
});

test('AC-008-4 undo removes one stroke, and redo brings it back', async ({ page }) => {
  await start(page);
  await drag(top(page), [[0.45, 0.7], [0.55, 0.7]]);
  await inked(top(page)).toBeGreaterThan(100);
  await settled(top(page));
  const one = await ink(top(page));
  await drag(top(page), [[0.45, 0.8], [0.55, 0.8]]);
  await drag(top(page), [[0.45, 0.85], [0.55, 0.85]]);
  await inked(top(page)).toBeGreaterThan(one * 2);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await settled(top(page));
  await inked(top(page)).toBe(one);
  await undo(page).click();
  await inked(top(page)).toBe(0);
  await page.keyboard.press('Control+y');
  await settled(top(page));
  await inked(top(page)).toBe(one);
});

test('AC-008-5 merging two layers with opacity and erasers does not change the picture', async ({ page }) => {
  await start(page);
  await drag(top(page), [[0.4, 0.7], [0.6, 0.7]]);
  await page.getByRole('slider', { name: 'Opacity' }).fill('70');
  await addLayer(page);
  await expect(row(page, 'Paint 2')).toBeVisible();
  await color(page, '#f5c400');
  await page.getByRole('slider', { name: 'Size' }).fill('60');
  await drag(top(page), [[0.5, 0.65], [0.5, 0.8]]);
  await tool(page, 'Eraser');
  await page.getByRole('button', { name: 'Chips' }).click();
  await drag(top(page), [[0.45, 0.72], [0.55, 0.72]]);
  await page.getByRole('slider', { name: 'Opacity' }).fill('60');
  await settled(top(page));
  const before = await pixelsOf(top(page));
  await page.getByRole('button', { name: 'Merge with the paint layer below' }).click();
  await expect(row(page, 'Paint 2')).toHaveCount(0);
  await expect(page.getByLabel('Layer name')).toHaveValue('Paint 1');
  await settled(top(page));
  const after = await pixelsOf(top(page));
  let worst = 0;
  for (let x = 0.005; x < 1; x += 0.005) for (let y = 0.005; y < 1; y += 0.005) worst = Math.max(worst, ...before.at(x, y).map((v, c) => Math.abs(v - after.at(x, y)[c])));
  expect(worst).toBeLessThanOrEqual(2);
});

test('AC-008-6 three thousand strokes save, open and download', async ({ page }) => {
  await openEditor(page);
  const plain = projectIn(await fileOf(page, 'Control+s'));
  const strokes = manyStrokes(3000);
  const full: Project = { ...plain, name: 'Many', layers: [{ kind: 'paint', id: 'p1', name: 'Paint 1', strokes }, ...plain.layers] };
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const began = Date.now();
  await page.getByLabel('Open project file').setInputFiles({ name: 'many.wingpainter', mimeType: '', buffer: Buffer.from(zipSync({ 'project.json': strToU8(JSON.stringify(full)) })) });
  await expect(page.getByRole('banner').getByLabel('Skin name')).toHaveValue('Many');
  console.log(`3000 strokes open in ${Date.now() - began} ms`);
  await row(page, 'Paint 1').click();
  const saved = projectIn(await fileOf(page, 'Control+s'));
  expect(paintsIn(saved)[0].strokes).toEqual(strokes);
  const asked = Date.now();
  expect(Object.keys(await fileOf(page, 'Control+e')).filter((name) => name.endsWith('.tga'))).toHaveLength(2);
  console.log(`3000 strokes download in ${Date.now() - asked} ms`);

  await page.waitForTimeout(1500);
  await page.reload();
  await painted(page);
  await row(page, 'Paint 1').click();
  expect(paintsIn(projectIn(await fileOf(page, 'Control+s')))[0].strokes).toHaveLength(3000);
});

test('the layers: notice, up to eight, name, copy, clear and delete', async ({ page }) => {
  await openEditor(page);
  await addLayer(page);
  const settings = page.getByRole('region', { name: 'Layer settings' });
  const notice = settings.getByText(/camouflage is/i);
  await expect(notice).toContainText('still showing underneath');
  await settings.getByRole('button', { name: 'Keep both' }).click();
  await expect(notice).toHaveCount(0);
  await layers(page).getByRole('button', { name: 'Move Paint 1 down' }).click();
  await expect(notice).toContainText('above this layer and covers it');
  await settings.getByRole('button', { name: 'Hide camouflage', exact: true }).click();
  await expect(notice).toHaveCount(0);

  await tool(page, 'Fill');
  await page.getByRole('button', { name: 'Fill the area' }).click();
  await expect(row(page, 'Paint 1')).toContainText('Free painting');
  await page.getByLabel('Layer name').fill('Stripes');
  await page.getByRole('button', { name: 'Duplicate layer' }).click();
  await expect(row(page, 'Stripes copy')).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Clear' }).click();
  await expect(row(page, 'Stripes copy')).toContainText('Empty');
  await page.getByRole('button', { name: 'Delete layer' }).click();
  await expect(row(page, 'Stripes')).toHaveAttribute('aria-pressed', 'true');
  for (let i = 0; i < 7; i++) await addLayer(page);
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Paint layer 8 of 8' })).toBeDisabled();
});

test('the mouse and the keys: outside, right button, line, eraser, colour and Escape', async ({ page }) => {
  await start(page);
  const saved = async () => paintsIn(projectIn(await fileOf(page, 'Control+s')))[0].strokes;
  /* It begins outside the aircraft, on its left. */
  await drag(top(page), [[0.02, 0.05], [0.5, 0.5]]);
  await inked(top(page)).toBeGreaterThan(50);
  expect(await saved()).toHaveLength(1);

  await page.keyboard.press('l');
  await drag(top(page), [[0.4, 0.75], [0.6, 0.9], [0.6, 0.75]]);
  const line = (await saved())[1] as PathStroke;
  const across = line.path.filter((_, i) => i % 6 === 2);
  expect(line.path.length / 6).toBeGreaterThan(10);
  expect(Math.max(...across) - Math.min(...across)).toBeLessThan(0.05);

  const before = await ink(top(page));
  await page.keyboard.press('e');
  await page.keyboard.press(']');
  await page.keyboard.press(']');
  await drag(top(page), [[0.4, 0.75], [0.6, 0.75]]);
  await inked(top(page)).toBeLessThan(before / 1.5);

  await page.keyboard.press('f');
  await color(page, '#20c040');
  for (const part of ['Fuselage', 'Tail']) await page.getByRole('group', { name: 'Where' }).getByLabel(part).uncheck();
  await drag(top(page), [[0.5, 0.75], [0.5, 0.75]]);
  await color(page, MAGENTA);
  await page.keyboard.press('i');
  await drag(top(page), [[0.5, 0.8], [0.5, 0.8]]);
  await expect(page.getByRole('group', { name: 'Tool' }).getByRole('button', { name: 'Fill' })).toHaveAttribute('aria-pressed', 'true');
  const taken = await page.getByRole('region', { name: 'Layer settings' }).getByLabel('Color', { exact: true }).inputValue();
  [0x20, 0xc0, 0x40].forEach((v, c) => expect(Math.abs(parseInt(taken.slice(1 + c * 2, 3 + c * 2), 16) - v)).toBeLessThanOrEqual(2));

  const count = (await saved()).length;
  await page.keyboard.press('b');
  const box = (await top(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.45, box.y + box.height * 0.25);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.55, box.y + box.height * 0.25, { steps: 5 });
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await drag(top(page), [[0.5, 0.5], [0.3, 0.4]], 'right');
  expect(await saved()).toHaveLength(count);
});
