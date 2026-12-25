import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { PaintLayer, PathStroke, Project } from '@wingpainter/engine';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import sharp from 'sharp';
import { expect, openEditor, painted, pixelsOf, test } from './site';

const settings = (page: Page) => page.getByRole('region', { name: 'Layer settings' });
const tips = (page: Page) => settings(page).getByRole('group', { name: 'Brush tip' });
const top = (page: Page) => page.getByRole('application', { name: /top view/ });
const magenta = (r: number, g: number, b: number) => r > 110 && b > 110 && g < 90;
const ink = async (page: Page) => (await pixelsOf(top(page))).where(magenta).count;

/** Two bars, black on white, or on nothing. */
const bars = (background = '#ffffff') =>
  sharp({ create: { width: 90, height: 90, channels: 4, background } })
    .composite([10, 60].map((left) => ({ input: { create: { width: 20, height: 70, channels: 4 as const, background: '#000000' } }, left, top: 10 })))
    .png()
    .toBuffer();
const choose = async (page: Page, name: string, buffer: Buffer) => settings(page).getByLabel('Add tip').setInputFiles({ name, mimeType: 'image/png', buffer });

/** A paint layer over a plain aircraft, seen from above. */
const start = async (page: Page) => {
  await openEditor(page);
  await addLayer(page);
};
const addLayer = async (page: Page) => {
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await page.getByRole('button', { name: 'Paint layer', exact: true }).click();
  await page.getByRole('button', { name: 'Hide camouflage', exact: true }).click();
  await settings(page).getByLabel('Color', { exact: true }).fill('#ff00ff');
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await page.getByRole('button', { name: 'Enlarge the top view' }).click();
  await page.waitForTimeout(300);
};
const drag = async (page: Page, y = 0.35) => {
  const box = (await top(page).boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.35, box.y + box.height * y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.65, box.y + box.height * y, { steps: 12 });
  await page.mouse.up();
  await page.mouse.move(5, 400);
};
const projectFile = async (page: Page) => {
  const saved = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const bytes = await readFile(await (await saved).path());
  return { bytes, project: JSON.parse(strFromU8(unzipSync(bytes)['project.json'])) as Project };
};
const strokesOf = ({ layers }: Project) => (layers.find(({ kind }) => kind === 'paint') as PaintLayer).strokes as readonly PathStroke[];

test('AC-021-1 AC-021-3 from an image to a stroke, with its spacing and its turn', async ({ page }) => {
  await start(page);
  await choose(page, 'two bars.png', await bars());
  const mine = tips(page).getByRole('button', { name: 'two bars' });
  await expect(mine).toHaveAttribute('aria-pressed', 'true');
  await expect(tips(page).getByRole('button', { name: 'Round' })).toHaveAttribute('aria-pressed', 'false');
  await drag(page);
  await expect.poll(() => ink(page)).toBeGreaterThan(100);
  await page.screenshot({ path: test.info().outputPath('tip.png') });
  const dense = await ink(page);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => ink(page)).toBe(0);

  await settings(page).getByRole('slider', { name: 'Spacing' }).fill('200');
  await settings(page).getByLabel('Turn').selectOption('Always upright');
  await drag(page);
  await expect.poll(() => ink(page)).toBeGreaterThan(20);
  expect(await ink(page)).toBeLessThan(dense * 0.7);
  const { project } = await projectFile(page);
  expect(project.version).toBe(4);
  expect(project.brushes).toHaveLength(1);
  expect(strokesOf(project)[0].own).toEqual({ brush: project.brushes![0].id, spacing: 2, turn: 'Upright' });

  /* The eraser uses it too, and the round one is one click away. */
  await page.keyboard.press('e');
  await expect(mine).toHaveAttribute('aria-pressed', 'true');
  await tips(page).getByRole('button', { name: 'Round' }).click();
  await expect(settings(page).getByRole('slider', { name: 'Spacing' })).toHaveCount(0);
  await expect(settings(page).getByRole('slider', { name: 'Soft edge' })).toBeVisible();
});

test('AC-021-2 what cannot be a tip says why, and the same drawing is one tip', async ({ page }) => {
  await start(page);
  await choose(page, 'blank.png', await sharp({ create: { width: 40, height: 40, channels: 3, background: '#ffffff' } }).png().toBuffer());
  await expect(settings(page).getByRole('alert')).toContainText('blank.png has a single tone');
  await choose(page, 'letter.png', Buffer.from('Dear player'));
  await expect(settings(page).getByRole('alert')).toContainText('letter.png is not an image');
  /* The eight, and the one that adds. */
  await expect(tips(page).getByRole('button')).toHaveCount(9);
  await choose(page, 'on white.png', await bars());
  await expect(tips(page).getByRole('button')).toHaveCount(10);
  await expect(settings(page).getByRole('alert')).toHaveCount(0);
  await choose(page, 'on nothing.png', await bars('#00000000'));
  await page.waitForTimeout(500);
  await expect(tips(page).getByRole('button')).toHaveCount(10);
});

test('AC-021-7 the tips are there another day and in another skin, and deleting one changes no skin', async ({ page }) => {
  await start(page);
  await choose(page, 'bars.png', await bars());
  await expect(tips(page).getByRole('button', { name: 'bars' })).toHaveAttribute('aria-pressed', 'true');
  await drag(page);
  await page.waitForTimeout(1500);
  const before = await ink(page);
  await page.reload();
  await painted(page);
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'New skin' }).click();
  await addLayer(page);
  await tips(page).getByRole('button', { name: 'bars' }).click();
  await settings(page).getByRole('button', { name: 'Delete tip' }).click();
  /* This skin does not use it. */
  await expect(tips(page).getByRole('button', { name: 'bars' })).toHaveCount(0);
  await expect(tips(page).getByRole('button', { name: 'Round' })).toHaveAttribute('aria-pressed', 'true');

  await page.getByRole('link', { name: 'WingPainter' }).click();
  await page.getByRole('link', { name: 'Start painting' }).or(page.getByRole('link', { name: /^Continue/ })).first().waitFor();
  await page.getByRole('listitem').getByRole('button', { name: /^Toy plain/ }).last().dblclick();
  await painted(page);
  await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Paint 1/ }).click();
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await page.getByRole('button', { name: 'Enlarge the top view' }).click();
  await expect.poll(async () => Math.abs((await ink(page)) - before)).toBeLessThan(before * 0.05);
  await expect(tips(page).getByRole('button', { name: 'bars' })).toBeVisible();
  await tips(page).getByRole('button', { name: 'bars' }).click();
  await expect(settings(page).getByRole('button', { name: 'Delete tip' })).toHaveCount(0);
});

test('AC-021-6 in a project file, they go to a browser without them', async ({ page }) => {
  await start(page);
  await choose(page, 'bars.png', await bars());
  await expect(tips(page).getByRole('button', { name: 'bars' })).toHaveAttribute('aria-pressed', 'true');
  await drag(page);
  await expect.poll(() => ink(page)).toBeGreaterThan(100);
  await page.waitForTimeout(1200);
  const there = await ink(page);
  const { bytes, project } = await projectFile(page);

  await page.goto('');
  await page.evaluate(() => new Promise((resolve) => (indexedDB.deleteDatabase('wingpainter').onsuccess = resolve)));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Choose an aircraft' })).toBeVisible();
  await page.getByLabel('Open project file').setInputFiles({ name: 'mine.wingpainter', mimeType: 'application/zip', buffer: bytes });
  await painted(page);
  await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Paint 1/ }).click();
  await expect(tips(page).getByRole('button', { name: 'bars' })).toBeVisible();
  await page.getByRole('button', { name: 'Views', exact: true }).click();
  await page.getByRole('button', { name: 'Enlarge the top view' }).click();
  await expect.poll(async () => Math.abs((await ink(page)) - there)).toBeLessThan(there * 0.05);

  const damaged = { ...project, brushes: project.brushes!.map((brush) => ({ ...brush, cover: brush.cover.replace(/^.{8}/, 'AAAABBBB') })) };
  await page.getByRole('button', { name: 'File', exact: true }).click();
  const chooser = page.waitForEvent('filechooser');
  await page.getByText('Open project file').click();
  await (await chooser).setFiles({ name: 'broken.wingpainter', mimeType: 'application/zip', buffer: Buffer.from(zipSync({ 'project.json': strToU8(JSON.stringify(damaged)) })) });
  await expect(page.getByRole('alert')).toContainText('damaged');
});
