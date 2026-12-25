import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import type { Project } from '@wingpainter/engine';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import sharp from 'sharp';
import { expect, kept, openEditor, painted, test } from './site';
import { toy } from './toy-files';

const name = (page: Page) => page.getByRole('banner').getByLabel('Skin name');
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' });
const redo = (page: Page) => page.getByRole('button', { name: 'Redo' });
const problem = (page: Page) => page.getByRole('banner').getByRole('alert');
const size = (page: Page) => page.getByRole('slider', { name: 'Size' });
const file = (page: Page) => page.getByRole('button', { name: 'File', exact: true }).click();
const choose = async (page: Page, title: string, buffer: Buffer | Uint8Array) => {
  await file(page);
  await page.getByLabel('Open project file').setInputFiles({ name: title, mimeType: '', buffer: Buffer.from(buffer) });
};
const save = async (page: Page) => {
  const saved = page.waitForEvent('download');
  await page.keyboard.press('Control+s');
  const download = await saved;
  return { name: download.suggestedFilename(), bytes: await readFile(await download.path()) };
};
const projectIn = (bytes: Uint8Array) => JSON.parse(strFromU8(unzipSync(bytes)['project.json'])) as Project;
const camouflageOf = (project: Project) => project.layers.find((l) => l.kind === 'camouflage')!;

test('AC-006-2 save, new skin, open: the project is identical', async ({ page }) => {
  await openEditor(page);
  await name(page).fill('Tiburón #1');
  await size(page).fill('77');
  await page.getByRole('button', { name: /^Images/ }).click();
  await page.getByLabel('Add images').setInputFiles({ name: 'badge.png', mimeType: 'image/png', buffer: await sharp({ create: { width: 90, height: 30, channels: 4, background: { r: 200, g: 0, b: 90, alpha: 0.4 } } }).png().toBuffer() });
  await expect(page.getByRole('list', { name: 'Images and texts' }).getByRole('listitem')).toHaveCount(1);
  const first = await save(page);
  expect(first.name).toBe('Tiburon_1.wingpainter');
  const inside = unzipSync(first.bytes);
  expect(Object.keys(inside)).toEqual(['project.json', expect.stringMatching(/^images\/[a-z0-9-]+\.png$/)]);

  await file(page);
  await page.getByRole('button', { name: 'New skin' }).click();
  await expect(name(page)).toHaveValue('Toy Tactical');
  await expect(page.getByText('Empty', { exact: true })).toBeVisible();

  await choose(page, first.name, first.bytes);
  await expect(name(page)).toHaveValue('Tiburón #1');
  const second = await save(page);
  /* It is another skin with the same in it. */
  const { id, ...same } = projectIn(second.bytes);
  expect(id).not.toBe(projectIn(first.bytes).id);
  expect({ ...same, id: projectIn(first.bytes).id }).toEqual(projectIn(first.bytes));
  const image = Object.keys(inside)[1];
  expect(Buffer.from(unzipSync(second.bytes)[image]).equals(Buffer.from(inside[image]))).toBe(true);

  /* Nothing is lost by accident: the first one is still there, and nobody changed the one in between. */
  await expect(undo(page)).toBeDisabled();
  await expect.poll(async () => (await kept(page)).skins.length).toBe(2);
});

test('AC-019-2 from the first screen, a project opens its aircraft, and the skin that was there stays', async ({ page }) => {
  await openEditor(page);
  await name(page).fill('Mine');
  const { bytes } = await save(page);
  const project = { ...projectIn(bytes), id: crypto.randomUUID(), name: 'Theirs' };
  await page.waitForTimeout(600);
  await page.goto('');
  await page.getByLabel('Open project file').setInputFiles({ name: 'theirs.wingpainter', mimeType: '', buffer: Buffer.from(zipSync({ 'project.json': strToU8(JSON.stringify(project)) })) });
  await painted(page);
  await expect(name(page)).toHaveValue('Theirs');
  await expect(undo(page)).toBeDisabled();
  await page.getByRole('link', { name: 'WingPainter' }).click();
  await expect(page.getByRole('button', { name: /^Theirs/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /^Mine/ })).toBeVisible();
});

test('AC-006-4 a bad file gives a message and leaves the skin alone', async ({ page }) => {
  await openEditor(page);
  await name(page).fill('Mine');
  const { bytes } = await save(page);
  const huge = projectIn(bytes);
  const change = (project: object) => zipSync({ 'project.json': strToU8(JSON.stringify(project)) });
  const picture = await sharp({ create: { width: 30, height: 30, channels: 3, background: '#ff0000' } }).png().toBuffer();
  const cases: [string, Uint8Array, string][] = [
    ['picture.wingpainter', picture, 'This is not a WingPainter project.'],
    ['half.wingpainter', bytes.subarray(0, bytes.length / 2), 'This project file is damaged'],
    ['huge.wingpainter', change({ ...huge, layers: huge.layers.map((l) => (l.kind === 'camouflage' ? { ...l, size: 1e200 } : l)) }), 'This project file is damaged'],
    ['later.wingpainter', change({ ...huge, version: 9 }), 'newer version of WingPainter'],
    ['far.wingpainter', change({ ...huge, platform: 'x-wing' }), 'an aircraft that cannot be painted here: x-wing'],
    ['image.wingpainter', zipSync({ 'project.json': strToU8(JSON.stringify(withImage(huge))), 'images/bad.png': Uint8Array.from([...picture.subarray(0, 40), ...new Uint8Array(40)]) }), 'An image of this project is damaged'],
  ];
  for (const [title, buffer, message] of cases) {
    await choose(page, title, buffer);
    await expect(problem(page)).toContainText(message);
    await expect(name(page)).toHaveValue('Mine');
  }
  expect(projectIn((await save(page)).bytes)).toEqual(huge);
  await expect(problem(page)).toHaveCount(0);

  await page.goto('');
  await page.getByLabel('Open project file').setInputFiles({ name: 'picture.wingpainter', mimeType: '', buffer: picture });
  await expect(page.getByRole('alert')).toContainText('This is not a WingPainter project.');
});

const withImage = (project: Project): Project => ({ ...project, layers: project.layers.map((l) => (l.kind === 'marks' ? { ...l, items: [{ id: 'bad', name: 'bad', image: { source: 'file:bad', shape: 'Original' }, places: [] }] } : l)) });

test('an image of a file never replaces the one of another skin', async ({ page }) => {
  await openEditor(page);
  const { bytes } = await save(page);
  const project = withImage(projectIn(bytes));
  const png = (background: string) => sharp({ create: { width: 30, height: 30, channels: 3, background } }).png().toBuffer();
  const [red, blue] = [await png('#ff0000'), await png('#0000ff')];
  const packed = (image: Buffer, title: string) => zipSync({ 'project.json': strToU8(JSON.stringify({ ...project, name: title })), 'images/bad.png': new Uint8Array(image) });
  await choose(page, 'red.wingpainter', packed(red, 'Red'));
  await expect.poll(async () => (await kept(page)).images).toEqual(['bad']);
  await choose(page, 'blue.wingpainter', packed(blue, 'Blue'));
  await expect(name(page)).toHaveValue('Blue');
  await expect.poll(async () => (await kept(page)).images.length).toBe(2);
  const now = Object.entries(unzipSync((await save(page)).bytes)).find(([path]) => path.startsWith('images/'))!;
  expect(now[0]).not.toBe('images/bad.png');
  expect(Buffer.from(now[1]).equals(blue)).toBe(true);
});

test('one gesture is one step', async ({ page }) => {
  await openEditor(page);
  const before = await size(page).inputValue();
  const box = (await size(page).boundingBox())!;
  await page.mouse.move(box.x + 20, box.y + box.height / 2);
  await page.mouse.down();
  for (let x = 20; x < 90; x += 10) await page.mouse.move(box.x + x, box.y + box.height / 2);
  /* However slow the hand is. */
  await page.waitForTimeout(1100);
  await page.mouse.move(box.x + 95, box.y + box.height / 2);
  await page.mouse.up();
  const after = await size(page).inputValue();
  expect(after).not.toBe(before);
  for (const pattern of ['Tiger', 'Waves']) await page.getByRole('group', { name: 'Pattern' }).getByRole('button', { name: pattern }).click();
  const chosen = page.getByRole('group', { name: 'Pattern' }).locator('[aria-pressed=true]');
  await page.keyboard.press('Control+z');
  await expect(chosen).toContainText('Tiger');
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(size(page)).toHaveValue(before);
  await expect(undo(page)).toBeDisabled();
  await page.keyboard.press('Control+y');
  await expect(size(page)).toHaveValue(after);
  await page.keyboard.press('Control+Shift+z');
  await page.keyboard.press('Control+Shift+z');
  await expect(chosen).toContainText('Waves');
  await expect(redo(page)).toBeDisabled();
});

test('two quick drags are two steps, and a word or a row of arrows is one', async ({ page }) => {
  await openEditor(page);
  const before = await size(page).inputValue();
  const box = (await size(page).boundingBox())!;
  const drag = async (to: number) => {
    await page.mouse.move(box.x + 20, box.y + box.height / 2);
    await page.mouse.down();
    await page.mouse.move(box.x + to, box.y + box.height / 2, { steps: 3 });
    await page.mouse.up();
    return size(page).inputValue();
  };
  const first = await drag(60);
  const second = await drag(100);
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowRight');
  expect(await size(page).inputValue()).not.toBe(second);
  await name(page).click();
  await page.keyboard.type('Shark');
  await undo(page).click();
  await expect(name(page)).toHaveValue('Toy Tactical');
  await undo(page).click();
  await expect(size(page)).toHaveValue(second);
  await undo(page).click();
  await expect(size(page)).toHaveValue(first);
  await undo(page).click();
  await expect(size(page)).toHaveValue(before);
  await expect(undo(page)).toBeDisabled();
});

test('AC-006-6 sixty changes undone and redone end in the same project', async ({ page }) => {
  await openEditor(page);
  const start = projectIn((await save(page)).bytes);
  /* One is of another kind, so that it is not only the size that comes back. */
  await page.getByRole('group', { name: 'Pattern' }).getByRole('button', { name: 'Tiger' }).click();
  for (let i = 1; i < 60; i++) await size(page).fill(String(100 + i));
  const end = projectIn((await save(page)).bytes);
  expect(end).not.toEqual(start);
  for (let i = 0; i < 60; i++) await undo(page).click();
  await expect(undo(page)).toBeDisabled();
  expect(projectIn((await save(page)).bytes)).toEqual(start);
  for (let i = 0; i < 60; i++) await redo(page).click();
  await expect(redo(page)).toBeDisabled();
  expect(projectIn((await save(page)).bytes)).toEqual(end);
});

test('AC-006-1 closing the tab in the middle of a change loses at most one second', async ({ page, context }) => {
  await openEditor(page);
  /* It never rests for as long as the 400 ms that saving waits for. */
  await page.evaluate(() => {
    const slider = [...document.querySelectorAll<HTMLInputElement>('input[type=range]')].find((s) => s.max === '250')!;
    const start = Date.now();
    setInterval(() => {
      slider.value = String(40 + Math.floor((Date.now() - start) / 50));
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      Object.assign(window, { seen: Number(slider.value) });
    }, 50);
  });
  await page.waitForTimeout(4000);
  const last = await page.evaluate(() => (window as unknown as { seen: number }).seen);
  await page.close({ runBeforeUnload: false });
  const again = await context.newPage();
  await openEditor(again);
  const lost = (last - Number(await size(again).inputValue())) * 50;
  console.log(`Lost on closing: ${Math.max(0, lost)} ms`);
  expect(lost).toBeLessThanOrEqual(1000);
});

for (const [what, break_] of [
  ['blocked', () => void (IDBFactory.prototype.open = () => { throw new DOMException('Blocked.', 'SecurityError'); })],
  ['full', () => void (IDBObjectStore.prototype.put = () => { throw new DOMException('Full.', 'QuotaExceededError'); })],
] as const)
  test(`AC-006-5 with storage ${what}, the editor works and says that it cannot save`, async ({ page }) => {
    await page.addInitScript(break_);
    await openEditor(page);
    await name(page).fill('Mine');
    await expect(page.getByRole('banner').getByRole('status').first()).toContainText('Not saved');
    await page.getByRole('button', { name: /^Images/ }).click();
    await page.getByLabel('Add images').setInputFiles({ name: 'badge.png', mimeType: 'image/png', buffer: await sharp({ create: { width: 30, height: 30, channels: 3, background: '#ff0000' } }).png().toBuffer() });
    await expect(page.getByRole('list', { name: 'Images and texts' }).getByRole('listitem')).toHaveCount(1);
    /* The project file still takes everything out. */
    const { bytes } = await save(page);
    expect(Object.keys(unzipSync(bytes))).toHaveLength(2);
    expect(projectIn(bytes).name).toBe('Mine');
    await undo(page).click();
    await expect(page.getByText('Nothing here yet')).toBeVisible();
    /* A new skin would lose this one, so it only takes its place. */
    await file(page);
    await page.getByRole('button', { name: 'New skin' }).click();
    await expect(name(page)).toHaveValue('Toy Tactical');
    await undo(page).click();
    await expect(name(page)).toHaveValue('Mine');
  });

test('AC-006-3 a golden project of version 1 opens from the first screen', async ({ page, context }) => {
  test.skip(!existsSync('public/platforms/su-25'), 'public/platforms is not in the public repository. See docs/legal.md.');
  await context.unrouteAll();
  const text = await readFile('tests/golden/su-25.project.json');
  await page.goto('');
  await page.getByLabel('Open project file').setInputFiles({ name: 'Golden.wingpainter.zip', mimeType: 'application/zip', buffer: Buffer.from(zipSync({ 'project.json': new Uint8Array(text) })) });
  await painted(page);
  await expect(name(page)).toHaveValue('Golden');
  await expect(page).toHaveURL(/su-25\?skin=[0-9a-f-]+$/);
  await expect(page.getByRole('button', { name: /^Paint 1/ })).toBeVisible();
  const { pattern } = JSON.parse(text.toString()).doc as { pattern: string };
  expect(camouflageOf(projectIn((await save(page)).bytes)).pattern).toBe(pattern);
});

test('a project of another aircraft takes the editor there', async ({ page }) => {
  const other = { ...toy, id: 'toy-2', name: 'Other', entry: 'Su-25' };
  await page.context().route('**/platforms/index.json', (route) => route.fulfill({ json: ['toy', 'toy-2'] }));
  await page.context().route('**/platforms/toy-2/**', (route) => (route.request().url().endsWith('platform.json') ? route.fulfill({ json: other }) : route.fallback({ url: route.request().url().replace('toy-2', 'toy') })));
  await openEditor(page);
  const { bytes } = await save(page);
  await choose(page, 'other.wingpainter', zipSync({ 'project.json': strToU8(JSON.stringify({ ...projectIn(bytes), platform: 'toy-2', name: 'Far away' })) }));
  await expect(page).toHaveURL(/toy-2\?skin=[0-9a-f-]+$/);
  await expect(name(page)).toHaveValue('Far away');
  await painted(page);
});
