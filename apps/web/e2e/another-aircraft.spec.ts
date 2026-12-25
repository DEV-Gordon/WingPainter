import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { Layer, Project } from '@wingpainter/engine';
import { strFromU8, unzipSync } from 'fflate';
import sharp from 'sharp';
import { drawnShape } from '../src/app/projects/shape-edits';
import { chooserGives, gameFiles } from './invented-game';
import { expect, kept, manyStrokes, painted, test } from './site';

const files = gameFiles();
const row = (page: Page, name: string) => page.getByRole('button', { name: new RegExp(`^${name}`) });
const name = (page: Page) => page.getByRole('banner').getByLabel('Skin name');
const looks = (page: Page) => page.getByRole('note', { name: 'What to look at' });
const saved = (page: Page) => expect(page.getByText('Saved in this browser')).toBeVisible();
const take = async (page: Page) => {
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await page.getByRole('button', { name: 'Use on another aircraft' }).click();
};
const projects = (page: Page): Promise<Project[]> =>
  page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve) => {
      const request = indexedDB.open('wingpainter');
      request.onsuccess = () => resolve(request.result);
    });
    const rows = await new Promise<{ project: Project }[]>((resolve) => {
      const request = db.transaction('skins').objectStore('skins').getAll();
      request.onsuccess = () => resolve(request.result as { project: Project }[]);
    });
    db.close();
    return rows.map(({ project }) => project);
  });
const on = async (page: Page, platform: string) => (await projects(page)).find((project) => project.platform === platform);
const layerOf = <K extends Layer['kind']>(project: Project | undefined, kind: K) => project?.layers.find((l): l is Extract<Layer, { kind: K }> => l.kind === kind);

/** Opens an aircraft of the invented game and gives its skin a name. */
const open = async (page: Page, model: string, title: string) => {
  await row(page, model).click();
  await page.getByRole('link', { name: /^(Start painting|Continue)/ }).click();
  await painted(page);
  await name(page).fill(title);
  await saved(page);
};
const home = async (page: Page) => {
  await page.getByRole('link', { name: 'WingPainter' }).click();
  await expect(page.getByRole('heading', { name: 'Choose an aircraft' })).toBeVisible();
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => document.addEventListener('readystatechange', () => delete document.documentElement.dataset['aircraft']));
  await chooserGives(page, files);
  await page.getByRole('button', { name: 'Find my War Thunder' }).click();
  await expect(page.getByRole('status')).toHaveText('4 models, 5 aircraft');
});

test('AC-014-1 AC-014-2 three clicks to the same design on an aircraft that was read before, and the original stays', async ({ page }) => {
  /* It is read, and nothing is painted on it. */
  await row(page, 'F-15A').click();
  await page.getByRole('link', { name: 'Start painting' }).click();
  await painted(page);
  await home(page);
  await open(page, 'Su-25', 'Squadron');
  await page.getByRole('button', { name: /^Images/ }).click();
  await page.getByLabel('Add images').setInputFiles({ name: 'badge.png', mimeType: 'image/png', buffer: await sharp({ create: { width: 90, height: 30, channels: 4, background: '#d3222a' } }).png().toBuffer() });
  await expect(page.getByRole('list', { name: 'Images and texts' }).getByRole('listitem')).toHaveCount(1);
  await page.waitForTimeout(900);
  const before = await on(page, 'su-25');

  const start = Date.now();
  await take(page);
  await expect(page.getByText('Choose the aircraft for Squadron, the skin of the Su-25.')).toBeVisible();
  await expect(row(page, 'Su-25')).toBeDisabled();
  await row(page, 'F-15A').click();
  await painted(page);
  const took = Date.now() - start;
  console.log(`To another aircraft: ${took} ms`);
  expect(took).toBeLessThan(3000);
  await expect(name(page)).toHaveValue('Squadron');
  await expect(looks(page)).toHaveCount(0);
  await expect.poll(async () => (await on(page, 'f-15a'))?.name).toBe('Squadron');

  const copy = await on(page, 'f-15a');
  expect(copy!.id).not.toBe(before!.id);
  for (const kind of ['base', 'camouflage', 'weathering'] as const) expect(layerOf(copy, kind)).toEqual(layerOf(before, kind));
  expect(layerOf(copy, 'marks')!.items).toHaveLength(1);
  expect(await on(page, 'su-25')).toEqual(before);

  /* The original opens as it was, with its image. */
  await home(page);
  await expect(page.getByText('Choose the aircraft for')).toHaveCount(0);
  await row(page, 'Su-25').click();
  await page.getByRole('link', { name: 'Continue Squadron' }).click();
  await painted(page);
  expect(await on(page, 'su-25')).toEqual(before);
  expect((await kept(page)).images.length).toBeGreaterThan(0);
});

test('AC-014-5 strokes come hidden, shapes show, and one line says it', async ({ page }) => {
  await open(page, 'Su-25', 'Painted');
  const shape = drawnShape('Rectangle', { axis: 'top', x: 0, y: 0.05, z: 2.5, reach: 0.5, width: 1, height: 1 }, '#00ff00', true);
  /* As if it had been painted. */
  const project = (await on(page, 'su-25'))!;
  await home(page);
  await page.evaluate(
    async (project) => {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open('wingpainter');
        request.onsuccess = () => resolve(request.result);
      });
      const change = db.transaction('skins', 'readwrite');
      change.objectStore('skins').put({ id: project.id, platform: project.platform, updated: Date.now(), project });
      await new Promise((resolve) => (change.oncomplete = resolve));
      db.close();
    },
    { ...project, layers: [{ kind: 'paint' as const, id: 'mixed', name: 'Mixed', strokes: [...manyStrokes(5), shape] }, ...project.layers] },
  );
  await page.goto('#/editor/su-25');
  await painted(page);
  await take(page);
  await row(page, 'F-15A').click();
  await painted(page);
  await page.screenshot({ path: test.info().outputPath('looks.png') });
  await expect(looks(page)).toContainText('Your freehand paint is hidden, because it was made for another shape.');
  await expect.poll(async () => (await on(page, 'f-15a'))?.layers.filter(({ kind }) => kind === 'paint')).toMatchObject([{ name: 'Mixed freehand', hidden: true }, { name: 'Mixed', strokes: [{ shape: 'Rectangle' }] }]);
  await looks(page).getByRole('button', { name: 'Got it' }).click();
  await expect(looks(page)).toHaveCount(0);
});

test('AC-014-6 an aircraft with a skin asks first: cancel, save, replace and undo', async ({ page }) => {
  await open(page, 'F-15A', 'Old one');
  await home(page);
  await open(page, 'Su-25', 'New one');
  const [old, mine] = [await on(page, 'f-15a'), await on(page, 'su-25')];
  await take(page);
  await row(page, 'F-15A').click();
  const question = page.getByRole('alertdialog', { name: 'Replace Old one' });
  await expect(question).toContainText('It is the skin of the F-15A');
  await expect(question.getByRole('button', { name: 'Cancel' })).toBeFocused();
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(question).toHaveCount(0);
  await expect(row(page, 'F-15A')).toBeFocused();
  expect([await on(page, 'f-15a'), await on(page, 'su-25')]).toEqual([old, mine]);

  await row(page, 'F-15A').click();
  const download = page.waitForEvent('download');
  await question.getByRole('button', { name: 'Save it to a file first' }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe('Old_one.wingpainter');
  expect(JSON.parse(strFromU8(unzipSync(await readFile(await file.path()))['project.json']))).toEqual(old);
  await expect(question).toContainText('Old_one.wingpainter is with your downloads.');
  await question.getByRole('button', { name: 'Replace it' }).click();
  await painted(page);
  await expect(name(page)).toHaveValue('New one');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(name(page)).toHaveValue('Old one');
  await expect.poll(async () => await on(page, 'f-15a')).toEqual(old);
});

test('leaving the list without choosing goes back to the skin', async ({ page }) => {
  await open(page, 'Su-25', 'Mine');
  const before = await projects(page);
  await take(page);
  await page.getByRole('link', { name: 'Back to the skin' }).click();
  await painted(page);
  await expect(name(page)).toHaveValue('Mine');
  expect(await projects(page)).toEqual(before);
});

test('AC-014-8 an aircraft that cannot be read leaves the skin as it was, and says so', async ({ page, errors }) => {
  await open(page, 'Su-25', 'Mine');
  const before = await projects(page);
  await take(page);
  await row(page, 'F-4').click();
  await expect(page.getByRole('alert')).toContainText('F-4C');
  await expect(page.getByText('Choose the aircraft for Mine')).toBeVisible();
  expect(await projects(page)).toEqual(before);
  await page.getByRole('link', { name: 'Back to the skin' }).click();
  await painted(page);
  await expect(name(page)).toHaveValue('Mine');
  expect(errors).toEqual([]);
});

test('AC-014-9 with only the keyboard, to one of the shapes of a model', async ({ page }) => {
  await open(page, 'Su-25', 'Keys');
  await page.getByRole('button', { name: 'File', exact: true }).focus();
  await page.keyboard.press('Enter');
  for (let i = 0; i < 6 && !(await page.getByRole('button', { name: 'Use on another aircraft' }).evaluate((e) => e === document.activeElement)); i++) await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Choose the aircraft for Keys')).toBeVisible();
  const tabTo = async (label: string) => {
    for (let i = 0; i < 60; i++) {
      await page.keyboard.press('Tab');
      if (await page.evaluate((label) => document.activeElement?.textContent?.trim().startsWith(label), label)) return;
    }
    throw new Error(`The keyboard does not get to ${label}.`);
  };
  await tabTo('A-10');
  await page.keyboard.press('Enter');
  await tabTo('A-10C');
  await page.keyboard.press('Enter');
  await painted(page);
  await expect(name(page)).toHaveValue('Keys');
  expect(page.url()).toContain('a-10c');
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true, viewport: { width: 1024, height: 768 } });
  test('AC-014-9 every button is large enough', async ({ page }) => {
    await open(page, 'F-15A', 'Old one');
    await home(page);
    await open(page, 'Su-25', 'Tapped');
    await page.getByRole('button', { name: 'File', exact: true }).tap();
    await page.getByRole('button', { name: 'Use on another aircraft' }).tap();
    expect((await page.getByRole('link', { name: 'Back to the skin' }).boundingBox())!.height).toBeGreaterThanOrEqual(36);
    await row(page, 'F-15A').tap();
    const buttons = page.getByRole('alertdialog').getByRole('button');
    await expect(buttons).toHaveCount(3);
    for (const button of await buttons.all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(36);
    await page.screenshot({ path: test.info().outputPath('asked.png') });
    await page.getByRole('button', { name: 'Replace it' }).tap();
    await painted(page);
    await expect(name(page)).toHaveValue('Tapped');
  });
});
