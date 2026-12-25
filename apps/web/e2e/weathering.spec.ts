import { readFile, writeFile } from 'node:fs/promises';
import type { Page, TestInfo } from '@playwright/test';
import { strFromU8, unzipSync } from 'fflate';
import { toyTga } from '../../../packages/engine/test/support/toy';
import { addLayers, expect, openEditor, openNew, pixelsOf, test, within } from './site';

const weathering = (page: Page) => page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Weathering/ });
const slider = (page: Page, name: string) => page.getByRole('slider', { name, exact: true });
const top = (page: Page) => page.getByRole('application', { name: /top view/ });
const input = (page: Page) => page.getByLabel('Panel lines file');
const alert = (page: Page) => page.getByRole('region', { name: 'Layer settings' }).getByRole('alert');
const remove = (page: Page) => page.getByRole('button', { name: 'Remove the panel lines file' });
/** From the disk, as a person would: a buffer of this size stops the page by itself. */
const file = async (info: TestInfo, name: string, tga: ArrayBuffer) => {
  const path = info.outputPath(name);
  await writeFile(path, new Uint8Array(tga));
  return path;
};
/** Mean light of the aircraft from above, with a base of one colour. Every pixel counts: a joint can be one pixel wide. */
const light = async (page: Page) => {
  const { at } = await pixelsOf(top(page));
  let sum = 0;
  let count = 0;
  for (let x = 0.02; x < 1; x += 0.002)
    for (let y = 0.02; y < 1; y += 0.002) {
      const [r, g, b] = at(x, y);
      sum += r + g + b;
      count++;
    }
  return sum / count;
};
const open = async (page: Page) => {
  await openEditor(page);
  await weathering(page).click();
  await page.getByRole('button', { name: 'Views' }).click();
  await page.waitForTimeout(800);
};

test('AC-007-1 all but the panel lines works without the file', async ({ page }) => {
  await open(page);
  await expect(weathering(page)).toContainText('Off');
  await expect(slider(page, 'Strength')).toHaveCount(0);
  await expect(page.getByText('template_b_52h')).toBeVisible();
  const clean = await light(page);
  for (const name of ['Soot', 'Fading', 'Dirt']) {
    await slider(page, name).fill('100');
    await expect.poll(async () => Math.abs((await light(page)) - clean), { message: name }).toBeGreaterThan(0.5);
    await slider(page, name).fill('0');
    await expect.poll(async () => Math.abs((await light(page)) - clean), { message: name }).toBeLessThan(0.1);
  }
  await slider(page, 'Soot').fill('60');
  await slider(page, 'Dirt').fill('40');
  await expect(weathering(page)).toContainText('Soot, dirt');

  /* R shuffles the layer that is open, not the pattern. */
  const variation = page.getByLabel('Variation');
  await expect(variation).toHaveValue('310');
  await page.locator('body').press('r');
  await expect(variation).not.toHaveValue('310');
  await page.getByRole('region', { name: 'Layers' }).getByRole('button', { name: /^Camouflage/ }).click();
  await expect(page.getByLabel('Variation')).toHaveValue('1482');
});

test('the file marks the joints, stays for the next day and can be removed', async ({ page, context }, info) => {
  await open(page);
  const clean = await light(page);
  await input(page).setInputFiles(await file(info, 'b_52h_n.tga', toyTga(1024)));
  await expect(slider(page, 'Strength')).toHaveValue('70');
  await expect(weathering(page)).toContainText('Lines');
  await expect.poll(async () => clean - (await light(page))).toBeGreaterThan(0.2);
  await slider(page, 'Strength').fill('150');
  await expect.poll(async () => clean - (await light(page))).toBeGreaterThan(0.6);
  const marked = await light(page);
  await page.waitForTimeout(1200);
  await page.close();

  const again = await context.newPage();
  await open(again);
  await expect(slider(again, 'Strength')).toHaveValue('150');
  await expect(again.getByText('b_52h_n.tga')).toBeVisible();
  await expect.poll(async () => Math.abs((await light(again)) - marked)).toBeLessThan(0.3);
  await remove(again).click();
  await expect.poll(async () => Math.abs((await light(again)) - clean)).toBeLessThan(0.1);
  await again.waitForTimeout(300);
  await again.reload();
  await weathering(again).click();
  await expect(input(again)).toBeAttached();
});

for (const side of [2048, 4096])
  test(`AC-007-3 a file of ${side} px is read in under 3 s and does not freeze the page`, async ({ page }, info) => {
    await open(page);
    const path = await file(info, 'b_52h_n.tga', toyTga(side));
    await page.evaluate(() => {
      let last = performance.now();
      const seen = { longest: 0 };
      Object.assign(window, { seen });
      setInterval(() => {
        seen.longest = Math.max(seen.longest, performance.now() - last);
        last = performance.now();
      }, 10);
    });
    const start = Date.now();
    await input(page).setInputFiles(path);
    await expect(slider(page, 'Strength')).toBeVisible();
    const took = Date.now() - start;
    const longest = await page.evaluate(() => (window as unknown as { seen: { longest: number } }).seen.longest);
    console.log(`Relief of ${side} px: ${took} ms, longest pause of the page ${longest.toFixed(0)} ms`);
    expect(took).toBeLessThan(within(3000));
    expect(longest).toBeLessThan(within(400));
  });

test('AC-007-4 a wrong file says which one to look for, and changes nothing', async ({ page }, info) => {
  await open(page);
  const good = toyTga(1024);
  const cases: [string, ArrayBuffer, string][] = [
    ['b_52h_c.tga', toyTga(1024, { flat: true }), 'is the colour file'],
    ['su_25_n.tga', good, 'is for another aircraft'],
    ['b_52h_n (1).tga', toyTga(1024, { flat: true }), 'That is the colour file'],
    ['b_52h_n (2).tga', good.slice(0, 5000), 'not complete'],
    ['b_52h_n (3).tga', new Uint8Array(500).buffer, 'not an uncompressed TGA'],
  ];
  for (const [name, tga, why] of cases) {
    await input(page).setInputFiles(await file(info, name, tga));
    await expect(alert(page)).toContainText(why);
    await expect(alert(page)).toContainText('Look for b_52h_n.tga.');
    await expect(slider(page, 'Strength')).toHaveCount(0);
  }
  await input(page).setInputFiles(await file(info, 'b_52h_n.tga', good));
  await expect(slider(page, 'Strength')).toBeVisible();
  await expect(alert(page)).toHaveCount(0);
});

test('AC-007-5 the file is in no project file and in no download, and no request carries it', async ({ page }, info) => {
  await open(page);
  const sent: string[] = [];
  page.on('request', (request) => void (request.method() !== 'GET' && sent.push(request.url())));
  await input(page).setInputFiles(await file(info, 'b_52h_n.tga', toyTga(1024)));
  await expect(slider(page, 'Strength')).toBeVisible();
  await page.getByRole('banner').getByLabel('Skin name').fill('Worn');
  const saved = async (act: () => Promise<void>) => {
    const waiting = page.waitForEvent('download');
    await act();
    return unzipSync(await readFile(await (await waiting).path()));
  };
  const project = await saved(() => page.keyboard.press('Control+s'));
  expect(Object.keys(project)).toEqual(['project.json']);
  expect(strFromU8(project['project.json'])).not.toContain('b_52h_n');
  const skin = await saved(() => page.keyboard.press('Control+e'));
  expect(Object.keys(skin).filter((name) => !/\/(b_52h\.blk|toy(_2)?_c\.tga|b_52h(_c)?\.tga)$/.test(name))).toEqual([]);
  expect(Object.keys(skin).some((name) => name.includes('_n'))).toBe(false);
  expect(strFromU8(Object.entries(skin).find(([name]) => name.endsWith('.blk'))![1])).not.toContain('_n');
  expect(sent).toEqual([]);
});

test('without storage the lines still work, and it says that they were not kept', async ({ page }, info) => {
  await page.addInitScript(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException('Full.', 'QuotaExceededError');
    };
  });
  await openNew(page);
  await addLayers(page, ['Weathering']);
  await input(page).setInputFiles(await file(info, 'b_52h_n.tga', toyTga(1024)));
  await expect(slider(page, 'Strength')).toBeVisible();
  await expect(alert(page)).toContainText('could not keep the file');
});
